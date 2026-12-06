const themesServerCache = new Map<string, { openings: string[]; endings: string[] }>()

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/\s+/g, ' ')
    .trim()
}

function dedupeTracks(tracks: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of tracks) {
    const cleaned = raw.replace(/\s+/g, ' ').trim()
    if (!cleaned) continue
    const key = cleaned.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      out.push(cleaned)
    }
  }
  return out
}

function extractMalThemeSection(htmlSlice: string): string[] {
  const results: string[] = []
  const rowRegex = /<tr[\s\S]*?<\/tr>/gi
  let rowMatch: RegExpExecArray | null

  while ((rowMatch = rowRegex.exec(htmlSlice)) !== null) {
    const row = rowMatch[0]
    // Skip popup/social rows that aren't theme song rows
    if (
      !row.includes('theme-song-title') &&
      !row.includes('theme-song-artist') &&
      !row.includes('theme-song-index') &&
      !row.includes('spotify_url_')
    ) {
      continue
    }

    const artistMatch = row.match(
      /<span[^>]*class="[^"]*theme-song-artist[^"]*"[^>]*>([\s\S]*?)<\/span>/i,
    )
    const rawArtist = artistMatch
      ? decodeHtmlEntities(artistMatch[1].replace(/<[^>]+>/g, ''))
      : ''

    let rawTitle = ''
    const titleSpanMatch = row.match(
      /<(?:span|td)[^>]*class="[^"]*theme-song-title[^"]*"[^>]*>([\s\S]*?)<\/(?:span|td)>/i,
    )
    if (titleSpanMatch) {
      rawTitle = decodeHtmlEntities(titleSpanMatch[1].replace(/<[^>]+>/g, ''))
    } else {
      // Modern MAL renders many OP/ED song titles as direct text inside <td width="84%"> without .theme-song-title
      const tdMatch =
        row.match(/<td[^>]*width="84%"[^>]*>([\s\S]*?)<\/td>/i) ??
        row.match(/<td[^>]*>([\s\S]*?theme-song-(?:index|artist)[\s\S]*?)<\/td>/i)
      if (tdMatch) {
        const cleanedCell = tdMatch[1]
          .replace(/<span[^>]*class="[^"]*theme-song-index[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
          .replace(/<span[^>]*class="[^"]*theme-song-artist[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
          .replace(/<span[^>]*class="[^"]*theme-song-episode[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
          .replace(/<input[^>]*>/gi, '')
          .replace(/<[^>]+>/g, ' ')
        rawTitle = decodeHtmlEntities(cleanedCell)
      }
    }

    const cleanedTitle = rawTitle
      .replace(/^\d+\s*:\s*/, '')
      .replace(/^["“”]+|["“”]+$/g, '')
      .replace(/\s*\(eps?[^)]*\)\s*$/i, '')
      .trim()
    if (!cleanedTitle) continue

    const cleanedArtist = rawArtist.replace(/^by\s+/i, '').trim()
    const formatted = cleanedArtist
      ? `"${cleanedTitle}" by ${cleanedArtist}`
      : `"${cleanedTitle}"`
    if (!results.includes(formatted)) {
      results.push(formatted)
    }
  }
  return results
}

async function fetchFromMalHtml(
  malId: number,
): Promise<{ openings: string[]; endings: string[] }> {
  try {
    const res = await fetch(`https://myanimelist.net/anime/${malId}`, {
      headers: {
        Accept: 'text/html',
        'User-Agent': 'Mozilla/5.0 (compatible; AniVizyon/1.0)',
      },
      signal: AbortSignal.timeout(6500),
    })
    if (!res.ok) return { openings: [], endings: [] }
    const html = await res.text()
    const opIdx = html.indexOf('js-theme-songs opnening')
    const edIdx = html.indexOf('js-theme-songs ending')
    const opSlice =
      opIdx >= 0 ? html.slice(opIdx, edIdx > opIdx ? edIdx : opIdx + 60_000) : ''
    const edEndMarker = edIdx >= 0 ? html.indexOf('</section>', edIdx) : -1
    const edSlice =
      edIdx >= 0
        ? html.slice(edIdx, edEndMarker > edIdx ? Math.min(edEndMarker, edIdx + 50_000) : edIdx + 50_000)
        : ''

    return {
      openings: dedupeTracks(extractMalThemeSection(opSlice)),
      endings: dedupeTracks(extractMalThemeSection(edSlice)),
    }
  } catch {
    return { openings: [], endings: [] }
  }
}

async function fetchFromJikan(
  malId: number,
): Promise<{ openings: string[]; endings: string[] }> {
  try {
    const res = await fetch(`https://api.jikan.moe/v4/anime/${malId}/themes`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AniVizyon/1.0',
      },
      signal: AbortSignal.timeout(4000),
    })
    if (!res.ok) return { openings: [], endings: [] }
    const json = (await res.json()) as {
      data?: { openings?: string[]; endings?: string[] }
    }
    return {
      openings: dedupeTracks(Array.isArray(json.data?.openings) ? json.data.openings : []),
      endings: dedupeTracks(Array.isArray(json.data?.endings) ? json.data.endings : []),
    }
  } catch {
    return { openings: [], endings: [] }
  }
}

interface AnimeThemesTheme {
  type?: string
  sequence?: number | null
  song?: { title?: string; artists?: Array<{ name?: string }> } | null
}

async function fetchFromAnimeThemes(
  site: 'AniList' | 'MyAnimeList',
  externalId: number,
): Promise<{ openings: string[]; endings: string[] }> {
  try {
    const url =
      `https://api.animethemes.moe/anime?filter[has]=resources` +
      `&filter[site]=${encodeURIComponent(site)}` +
      `&filter[external_id]=${encodeURIComponent(String(externalId))}` +
      `&include=animethemes.song.artists`
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AniVizyon/1.0',
      },
      signal: AbortSignal.timeout(4000),
    })
    if (!res.ok) return { openings: [], endings: [] }
    const json = (await res.json()) as {
      anime?: Array<{ animethemes?: AnimeThemesTheme[] }>
    }
    const rawThemes = json.anime?.[0]?.animethemes ?? []
    const ops: Array<{ seq: number; label: string }> = []
    const eds: Array<{ seq: number; label: string }> = []

    for (const theme of rawThemes) {
      const title = theme.song?.title?.trim()
      if (!title) continue
      const artists = (theme.song?.artists ?? [])
        .map((a) => a.name?.trim())
        .filter((n): n is string => Boolean(n))
        .join(', ')
      const label = artists ? `"${title}" by ${artists}` : `"${title}"`
      const seq = typeof theme.sequence === 'number' ? theme.sequence : 99
      if (theme.type === 'OP') ops.push({ seq, label })
      else if (theme.type === 'ED') eds.push({ seq, label })
    }

    ops.sort((a, b) => a.seq - b.seq)
    eds.sort((a, b) => a.seq - b.seq)

    return {
      openings: dedupeTracks(ops.map((x) => x.label)),
      endings: dedupeTracks(eds.map((x) => x.label)),
    }
  } catch {
    return { openings: [], endings: [] }
  }
}

function cacheThemes(key: string, result: { openings: string[]; endings: string[] }) {
  if (result.openings.length === 0 && result.endings.length === 0) return
  if (themesServerCache.size >= 600) {
    const oldestKey = themesServerCache.keys().next().value
    if (oldestKey !== undefined) themesServerCache.delete(oldestKey)
  }
  themesServerCache.set(key, result)
}

/**
 * Resilient multi-source OP/ED theme resolver:
 * 1) MAL HTML parser (handles BOTH .theme-song-title spans AND raw <td width="84%"> text nodes!)
 * 2) Jikan v4 JSON API + AnimeThemes.moe API fallback if MAL returns empty or malId is missing
 */
export async function fetchThemesServerSide(
  malId?: number | null,
  anilistId?: number | null,
): Promise<{ openings: string[]; endings: string[] }> {
  const validMal = typeof malId === 'number' && Number.isInteger(malId) && malId > 0 ? malId : null
  const validAni =
    typeof anilistId === 'number' && Number.isInteger(anilistId) && anilistId > 0
      ? anilistId
      : null

  const cacheKey = `${validMal ?? 0}_${validAni ?? 0}`
  const cached = themesServerCache.get(cacheKey)
  if (cached) return cached

  let openings: string[] = []
  let endings: string[] = []

  // Fast primary: MAL HTML (supports both span-wrapped and raw-text tracks like Frieren/Solo Leveling)
  if (validMal) {
    const malRes = await fetchFromMalHtml(validMal)
    openings = malRes.openings
    endings = malRes.endings
  }

  // Fallback to Jikan + AnimeThemes in parallel ONLY if either OP or ED is still missing
  if (openings.length === 0 || endings.length === 0) {
    const fallbacks: Array<Promise<{ openings: string[]; endings: string[] }>> = []
    if (validMal) fallbacks.push(fetchFromJikan(validMal))
    if (validAni) fallbacks.push(fetchFromAnimeThemes('AniList', validAni))
    else if (validMal) fallbacks.push(fetchFromAnimeThemes('MyAnimeList', validMal))

    const settled = await Promise.all(fallbacks)
    for (const res of settled) {
      if (openings.length === 0 && res.openings.length > 0) openings = res.openings
      if (endings.length === 0 && res.endings.length > 0) endings = res.endings
    }
  }

  const finalResult = {
    openings: dedupeTracks(openings),
    endings: dedupeTracks(endings),
  }
  cacheThemes(cacheKey, finalResult)
  return finalResult
}
