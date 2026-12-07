import type { IncomingMessage, ServerResponse } from 'node:http'
import { sendJson } from './_lib/http.ts'
import { fetchMalStatsServerSide } from './_lib/malStats.ts'
import { applySecurityHeaders, checkRateLimit, getClientIp } from './_lib/security.ts'

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  applySecurityHeaders(res)
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  const ip = getClientIp(req)
  const rl = await checkRateLimit(`malstats:${ip}`, 80, 60)
  if (!rl.allowed) {
    sendJson(res, 429, { error: 'Rate limit exceeded' })
    return
  }

  try {
    const parsed = new URL(req.url ?? '', 'http://localhost')
    const rawMal = parsed.searchParams.get('malId')
    const malId = rawMal ? Number(rawMal) : null
    if (
      malId === null ||
      !Number.isInteger(malId) ||
      malId <= 0 ||
      malId > 10_000_000
    ) {
      sendJson(res, 400, { error: 'Invalid malId' })
      return
    }

    const stats = await fetchMalStatsServerSide(malId)
    res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400')
    sendJson(res, 200, stats ?? { malId, members: null, favorites: null, score: null, scoredBy: null })
  } catch {
    sendJson(res, 200, { malId: null, members: null, favorites: null, score: null, scoredBy: null })
  }
}
