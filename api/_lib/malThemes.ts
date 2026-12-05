const themesServerCache = new Map<number, { openings: string[]; endings: string[] }>()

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

function extractMalThemeSection(htmlSlice: string): string[] {
  const results: string[] = []
  const rowRegex = /<tr[\s\S]*?<\/tr>/gi
  let rowMatch: RegExpExecArray | null
  while ((rowMatch = rowRegex.exec(htmlSlice)) !== null) {
    const row = rowMatch[0]
    const titleMatch = row.match(/<span class="theme-song-title">([\s\S]*?)<\/span>/i)
    if (!titleMatch) continue
    const rawTitle = decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, ''))
    if (!rawTitle) continue
    const artistMatch = row.match(/<span class="theme-song-artist">([\s\S]*?)<\/span>/i)
    const rawArtist = artistMatch
      ? decodeHtmlEntities(artistMatch[1].replace(/<[^>]+>/g, ''))
      : ''
    const cleanedTitle = rawTitle.replace(/^"|"$/g, '').trim()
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

export async function fetchThemesServerSide(
  malId: number,
): Promise<{ openings: string[]; endings: string[] }> {
  const cached = themesServerCache.get(malId)
  if (cached) return cached

  try {
    const res = await fetch(`https://myanimelist.net/anime/${malId}`, {
      headers: {
        Accept: 'text/html',
        'User-Agent': 'AniVizyon/1.0',
      },
      signal: AbortSignal.timeout(7000),
    })
    if (res.ok) {
      const html = await res.text()
      const opIdx = html.indexOf('js-theme-songs opnening')
      const edIdx = html.indexOf('js-theme-songs ending')
      const opSlice =
        opIdx >= 0 ? html.slice(opIdx, edIdx > opIdx ? edIdx : opIdx + 40_000) : ''
      const edEndMarker = edIdx >= 0 ? html.indexOf('</table>', edIdx) : -1
      const edSlice =
        edIdx >= 0
          ? html.slice(edIdx, edEndMarker > edIdx ? edEndMarker + 8 : edIdx + 30_000)
          : ''

      const openings = extractMalThemeSection(opSlice)
      const endings = extractMalThemeSection(edSlice)
      const result = { openings, endings }
      if (themesServerCache.size >= 500) {
        const oldestKey = themesServerCache.keys().next().value
        if (oldestKey !== undefined) themesServerCache.delete(oldestKey)
      }
      themesServerCache.set(malId, result)
      return result
    }
  } catch {
    // Return empty cleanly
  }

  return { openings: [], endings: [] }
}
