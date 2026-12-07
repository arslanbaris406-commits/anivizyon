import type { IncomingMessage, ServerResponse } from 'node:http'
import { clearAuthSessionCookie } from '../_lib/googleAuth.ts'
import { sendJson } from '../_lib/http.ts'
import { applySecurityHeaders, assertSameOrigin } from '../_lib/security.ts'

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  applySecurityHeaders(res)
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false })
    return
  }
  if (!assertSameOrigin(req)) {
    sendJson(res, 403, { ok: false })
    return
  }

  clearAuthSessionCookie(req, res)
  sendJson(res, 200, { ok: true })
}
