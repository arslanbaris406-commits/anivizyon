export interface MalAnimeStats {
  malId: number
  members: number | null
  favorites: number | null
  score: number | null
  scoredBy: number | null
}

const statsCache = new Map<number, { expiresAt: number; data: MalAnimeStats }>()
const STATS_TTL_MS = 6 * 60 * 60 * 1000

async function fetchFromJikanStats(malId: number): Promise<MalAnimeStats | null> {
  try {
    const res = await fetch(`https://api.jikan.moe/v4/anime/${malId}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AniVizyon/1.0',
      },
      signal: AbortSignal.timeout(4500),
    })
    if (!res.ok) return null
    const json = (await res.json()) as {
      data?: {
        members?: number | null
        favorites?: number | null
        score?: number | null
        scored_by?: number | null
      }
    }
    const d = json.data
    if (!d) return null
    return {
      malId,
      members: typeof d.members === 'number' && d.members > 0 ? d.members : null,
      favorites: typeof d.favorites === 'number' && d.favorites >= 0 ? d.favorites : null,
      score: typeof d.score === 'number' && d.score > 0 ? d.score : null,
      scoredBy: typeof d.scored_by === 'number' && d.scored_by > 0 ? d.scored_by : null,
    }
  } catch {
    return null
  }
}

async function fetchFromMalHtmlStats(malId: number): Promise<MalAnimeStats | null> {
  try {
    const res = await fetch(`https://myanimelist.net/anime/${malId}`, {
      headers: {
        Accept: 'text/html',
        'User-Agent': 'Mozilla/5.0 (compatible; AniVizyon/1.0)',
      },
      signal: AbortSignal.timeout(5500),
    })
    if (!res.ok) return null
    const html = await res.text()

    const membersMatch = html.match(/Members:<\/span>\s*([0-9,]+)/i)
    const favMatch = html.match(/Favorites:<\/span>\s*([0-9,]+)/i)
    const scoreMatch = html.match(/itemprop="ratingValue"[^>]*>\s*([0-9.]+)\s*</i)
    const scoredByMatch = html.match(/itemprop="ratingCount"[^>]*>\s*([0-9,]+)\s*</i)

    const parseIntSafe = (raw?: string) => {
      if (!raw) return null
      const num = Number.parseInt(raw.replace(/,/g, ''), 10)
      return Number.isFinite(num) && num > 0 ? num : null
    }
    const parseFloatSafe = (raw?: string) => {
      if (!raw) return null
      const num = Number.parseFloat(raw)
      return Number.isFinite(num) && num > 0 ? num : null
    }

    const members = parseIntSafe(membersMatch?.[1])
    const favorites = parseIntSafe(favMatch?.[1])
    const score = parseFloatSafe(scoreMatch?.[1])
    const scoredBy = parseIntSafe(scoredByMatch?.[1])

    if (!members && !score) return null
    return { malId, members, favorites, score, scoredBy }
  } catch {
    return null
  }
}

export async function fetchMalStatsServerSide(malId: number): Promise<MalAnimeStats | null> {
  const cached = statsCache.get(malId)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data
  }

  let data = await fetchFromJikanStats(malId)
  if (!data || !data.members) {
    const htmlFallback = await fetchFromMalHtmlStats(malId)
    if (htmlFallback) {
      data = {
        malId,
        members: data?.members ?? htmlFallback.members,
        favorites: data?.favorites ?? htmlFallback.favorites,
        score: data?.score ?? htmlFallback.score,
        scoredBy: data?.scoredBy ?? htmlFallback.scoredBy,
      }
    }
  }

  if (data && (data.members || data.score)) {
    if (statsCache.size >= 800) {
      const oldest = statsCache.keys().next().value
      if (oldest !== undefined) statsCache.delete(oldest)
    }
    statsCache.set(malId, { expiresAt: Date.now() + STATS_TTL_MS, data })
  }

  return data
}
