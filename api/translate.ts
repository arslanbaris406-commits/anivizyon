import crypto from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { readJsonBody, sendJson } from './_lib/http.ts'
import { applySecurityHeaders, checkRateLimit, getClientIp } from './_lib/security.ts'

const translateCache = new Map<string, string>()

async function translateGtxServer(text: string): Promise<string | null> {
  try {
    const trimmed = text.slice(0, 1200)
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=tr&dt=t&q=${encodeURIComponent(trimmed)}`
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; AniVizyon/1.0)',
      },
      signal: AbortSignal.timeout(4500),
    })
    if (!res.ok) return null
    const data = (await res.json()) as unknown[]
    const segments = Array.isArray(data?.[0]) ? (data[0] as unknown[][]) : null
    if (!segments) return null
    const out = segments
      .map((seg) => (typeof seg?.[0] === 'string' ? seg[0] : ''))
      .join('')
      .trim()
    return out || null
  } catch {
    return null
  }
}

async function translateMyMemoryServer(text: string): Promise<string | null> {
  try {
    const trimmed = text.slice(0, 480)
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed)}&langpair=en|tr`
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4500),
    })
    if (!res.ok) return null
    const json = (await res.json()) as {
      responseData?: { translatedText?: string }
    }
    const out = json.responseData?.translatedText?.trim()
    return out && !/MYMEMORY WARNING/i.test(out) ? out : null
  } catch {
    return null
  }
}

export async function translateEnToTrServer(text: string): Promise<string | null> {
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, 1200)
  if (clean.length < 8) return null

  const key = crypto.createHash('sha1').update(clean).digest('hex')
  const cached = translateCache.get(key)
  if (cached) return cached

  let translated = await translateGtxServer(clean)
  if (!translated) {
    translated = await translateMyMemoryServer(clean)
  }

  if (translated) {
    if (translateCache.size >= 1500) {
      const oldest = translateCache.keys().next().value
      if (oldest !== undefined) translateCache.delete(oldest)
    }
    translateCache.set(key, translated)
  }

  return translated
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  applySecurityHeaders(res)
  if (req.method !== 'POST') {
    sendJson(res, 405, { translated: null })
    return
  }

  const ip = getClientIp(req)
  const rl = await checkRateLimit(`tr:${ip}`, 60, 60)
  if (!rl.allowed) {
    sendJson(res, 429, { translated: null })
    return
  }

  try {
    const body = await readJsonBody(req)
    const rawText = typeof body.text === 'string' ? body.text : ''
    if (!rawText.trim()) {
      sendJson(res, 400, { translated: null })
      return
    }
    const translated = await translateEnToTrServer(rawText)
    res.setHeader('Cache-Control', 'private, max-age=3600')
    sendJson(res, 200, { translated })
  } catch {
    sendJson(res, 200, { translated: null })
  }
}
