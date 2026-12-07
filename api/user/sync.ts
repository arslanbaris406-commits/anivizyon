import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  getAuthSessionUser,
  readCloudUserData,
  sanitizeCloudUserData,
  writeCloudUserData,
} from '../_lib/googleAuth.ts'
import { readJsonBody, sendJson } from '../_lib/http.ts'
import {
  applySecurityHeaders,
  assertSameOrigin,
  checkRateLimit,
  getClientIp,
} from '../_lib/security.ts'

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  applySecurityHeaders(res)

  const user = getAuthSessionUser(req)
  if (!user) {
    sendJson(res, 401, { error: 'Not authenticated' })
    return
  }

  if (req.method === 'GET') {
    const data = await readCloudUserData(user.sub)
    sendJson(res, 200, { ok: true, data })
    return
  }

  if (req.method === 'POST') {
    if (!assertSameOrigin(req)) {
      sendJson(res, 403, { error: 'Cross-origin request blocked' })
      return
    }
    const rl = await checkRateLimit(`sync:${getClientIp(req)}:${user.sub.slice(0, 12)}`, 40, 60)
    if (!rl.allowed) {
      sendJson(res, 429, { error: 'Çok sık senkronizasyon isteği.' })
      return
    }
    try {
      const body = await readJsonBody(req)
      const sanitized = sanitizeCloudUserData(body)
      const saved = await writeCloudUserData(user.sub, sanitized)
      sendJson(res, 200, { ok: saved, updatedAt: sanitized.updatedAt })
      return
    } catch {
      sendJson(res, 400, { error: 'Invalid sync payload' })
      return
    }
  }

  sendJson(res, 405, { error: 'Method not allowed' })
}
