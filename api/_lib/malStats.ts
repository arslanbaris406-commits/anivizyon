export interface MalAnimeStats {
  malId: number
  members: number | null
  favorites: number | null
  score: number | null
  scoredBy: number | null
}

const statsCache = new Map<number, { expiresAt: number; data: MalAnimeStats }>()
const STATS_TTL_MS = 12 * 60 * 60 * 1000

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
    const members = typeof d.members === 'number' && d.members > 0 ? d.members : null
    if (!members) return null
    return {
      malId,
      members,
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
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return null
    const html = await res.text()

    const membersMatch = html.match(/Members:<\/span>\s*([0-9,]+)/i)
    const favMatch = html.match(/Favorites:<\/span>\s*([0-9,]+)/i)
    const scoreMatch =
      html.match(/class="score-label[^"]*">\s*([0-9.]+)\s*</i) ??
      html.match(/itemprop="ratingValue"[^>]*>\s*([0-9.]+)\s*</i)
    const scoredByMatch =
      html.match(/data-user="([0-9,]+)\s+users"/i) ??
      html.match(/itemprop="ratingCount"[^>]*>\s*([0-9,]+)\s*</i)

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

    if (!members) return null
    return { malId, members, favorites, score, scoredBy }
  } catch {
    return null
  }
}

/**
 * Fetches verified MAL members/favorites/score by racing MAL HTML and Jikan v4 in parallel
 * so the fastest valid response (~500-700ms) returns immediately without waiting for slow/rate-limited Jikan.
 */
export async function fetchMalStatsServerSide(malId: number): Promise<MalAnimeStats | null> {
  const cached = statsCache.get(malId)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data
  }

  const requireMembers = async (
    promise: Promise<MalAnimeStats | null>,
  ): Promise<MalAnimeStats> => {
    const res = await promise
    if (res && res.members && res.members > 0) return res
    throw new Error('empty')
  }

  let winner: MalAnimeStats | null = null
  try {
    winner = await Promise.any([
      requireMembers(fetchFromMalHtmlStats(malId)),
      requireMembers(fetchFromJikanStats(malId)),
    ])
  } catch {
    winner = null
  }

  if (!winner) return null

  if (statsCache.size >= 1000) {
    const oldest = statsCache.keys().next().value
    if (oldest !== undefined) statsCache.delete(oldest)
  }
  statsCache.set(malId, { expiresAt: Date.now() + STATS_TTL_MS, data: winner })
  return winner
}
