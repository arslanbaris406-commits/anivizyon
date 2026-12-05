import type { IncomingMessage, ServerResponse } from 'node:http'
import { sendJson } from './_lib/http.ts'
import { fetchThemesServerSide } from './_lib/malThemes.ts'
import { applySecurityHeaders, checkRateLimit, getClientIp } from './_lib/security.ts'

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  applySecurityHeaders(res)
  if (req.method !== 'GET') {
    sendJson(res, 405, { openings: [], endings: [] })
    return
  }

  const ip = getClientIp(req)
  const rl = await checkRateLimit(`themes:${ip}`, 60, 60)
  if (!rl.allowed) {
    sendJson(res, 429, { openings: [], endings: [] })
    return
  }

  try {
    const parsed = new URL(req.url ?? '', 'http://localhost')
    const malId = Number(parsed.searchParams.get('malId'))
    if (!Number.isInteger(malId) || malId <= 0 || malId > 10_000_000) {
      sendJson(res, 400, { openings: [], endings: [] })
      return
    }
    const themes = await fetchThemesServerSide(malId)
    sendJson(res, 200, themes)
  } catch {
    sendJson(res, 200, { openings: [], endings: [] })
  }
}
