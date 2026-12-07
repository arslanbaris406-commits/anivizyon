import { buildTurkishRichSynopsis } from '../data/turkishTaxonomy'
import type { AnimeItem } from '../types/anime'

const TR_CACHE_PREFIX = 'anivizyon_tr_desc_v2_'
const memoryTrCache = new Map<number, string>()

function htmlToPlainText(rawHtml: string): string {
  const withoutBreaks = rawHtml
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')

  let decoded = withoutBreaks
  if (typeof document !== 'undefined') {
    const decoder = document.createElement('textarea')
    decoder.innerHTML = withoutBreaks
    decoded = decoder.value
  }

  return decoded
    .replace(/\(Source:[\s\S]*?\)/gi, '')
    .replace(/\[Written by[\s\S]*?\]/gi, '')
    .replace(/Note:[\s\S]*$/i, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Keeps the anime's real plot synopsis concise (max ~2 crisp paragraphs / ~520 chars)
 * so the detail modal reads fast and cleanly without walls of text.
 */
function condenseSynopsis(plain: string): string {
  const paragraphs = plain
    .split(/\n+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 20)

  if (paragraphs.length === 0) return plain.slice(0, 520).trim()

  const picked: string[] = []
  let totalLen = 0
  for (const p of paragraphs) {
    if (picked.length >= 2) break
    if (picked.length > 0 && totalLen + p.length > 560) break
    picked.push(p)
    totalLen += p.length
  }

  let joined = picked.join('\n\n')
  if (joined.length > 620) {
    const cutoff = joined.lastIndexOf('.', 600)
    joined = cutoff > 240 ? joined.slice(0, cutoff + 1) : `${joined.slice(0, 590).trim()}...`
  }
  return joined
}

function looksTurkish(text: string): boolean {
  return /[çğıöşüÇĞİÖŞÜ]/.test(text) && !/\b(the|and|with|from|after|world|school|when)\b/i.test(text)
}

function readTrCache(id: number): string | null {
  const mem = memoryTrCache.get(id)
  if (mem) return mem
  try {
    const val = localStorage.getItem(TR_CACHE_PREFIX + id)
    if (val) {
      memoryTrCache.set(id, val)
      return val
    }
  } catch {
    // Ignore storage issues
  }
  return null
}

function writeTrCache(id: number, text: string): void {
  memoryTrCache.set(id, text)
  try {
    localStorage.setItem(TR_CACHE_PREFIX + id, text)
  } catch {
    // Ignore quota issues
  }
}

async function translateViaSelfApi(text: string): Promise<string | null> {
  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(6500),
    })
    if (!res.ok) return null
    const json = (await res.json()) as { translated?: string | null }
    return typeof json.translated === 'string' && json.translated.trim().length > 0
      ? json.translated.trim()
      : null
  } catch {
    return null
  }
}

export function getCachedTurkishSynopsis(id: number): string | null {
  return readTrCache(id)
}

export async function getTurkishSynopsis(anime: AnimeItem): Promise<string> {
  const cached = readTrCache(anime.id)
  if (cached) return cached

  const rawPlain = htmlToPlainText(anime.description)
  if (!rawPlain) {
    return buildTurkishRichSynopsis(anime)
  }

  const concise = condenseSynopsis(rawPlain)
  if (looksTurkish(concise)) {
    writeTrCache(anime.id, concise)
    return concise
  }

  const translated = await translateViaSelfApi(concise)
  if (translated) {
    writeTrCache(anime.id, translated)
    return translated
  }

  return buildTurkishRichSynopsis(anime)
}
