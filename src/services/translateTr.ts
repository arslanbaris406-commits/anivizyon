import { buildTurkishRichSynopsis } from '../data/turkishTaxonomy'
import type { AnimeItem } from '../types/anime'

const TR_CACHE_PREFIX = 'anivizyon_tr_desc_v1_'
const memoryTrCache = new Map<number, string>()

function htmlToPlainText(rawHtml: string): string {
  const withoutBreaks = rawHtml
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')

  if (typeof document !== 'undefined') {
    const decoder = document.createElement('textarea')
    decoder.innerHTML = withoutBreaks
    return decoder.value
      .replace(/\(Source:.*?\)/gi, '')
      .replace(/\[Written by.*?\]/gi, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  }

  return withoutBreaks.replace(/\(Source:.*?\)/gi, '').trim()
}

function looksTurkish(text: string): boolean {
  return /[çğıöşüÇĞİÖŞÜ]/.test(text) || /\b(ve|bir|için|olan|bu|ile)\b/i.test(text)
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

async function translateViaGtx(text: string): Promise<string | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5000)

  try {
    const trimmed = text.slice(0, 1400)
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=tr&dt=t&q=${encodeURIComponent(trimmed)}`
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) return null
    const data = (await res.json()) as unknown[]
    const segments = Array.isArray(data?.[0]) ? (data[0] as unknown[][]) : null
    if (!segments) return null
    const translated = segments
      .map((seg) => (typeof seg?.[0] === 'string' ? seg[0] : ''))
      .join('')
      .trim()
    return translated || null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

async function translateViaMyMemory(text: string): Promise<string | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5000)

  try {
    const trimmed = text.slice(0, 500)
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed)}&langpair=en|tr`
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) return null
    const json = (await res.json()) as {
      responseData?: { translatedText?: string }
    }
    const translated = json.responseData?.translatedText?.trim()
    return translated && !/MYMEMORY WARNING/i.test(translated) ? translated : null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

export function getCachedTurkishSynopsis(id: number): string | null {
  return readTrCache(id)
}

export async function getTurkishSynopsis(anime: AnimeItem): Promise<string> {
  const cached = readTrCache(anime.id)
  if (cached) return cached

  const plain = htmlToPlainText(anime.description)
  if (!plain) {
    return buildTurkishRichSynopsis(anime)
  }

  if (looksTurkish(plain) && !/\b(the|and|with|from|after|world|school|when)\b/i.test(plain)) {
    writeTrCache(anime.id, plain)
    return plain
  }

  const gtx = await translateViaGtx(plain)
  if (gtx) {
    writeTrCache(anime.id, gtx)
    return gtx
  }

  const myMemory = await translateViaMyMemory(plain)
  if (myMemory) {
    writeTrCache(anime.id, myMemory)
    return myMemory
  }

  return buildTurkishRichSynopsis(anime)
}
