import type { IncomingMessage, ServerResponse } from 'node:http'
import { getAuthSessionUser, getGoogleOAuthConfig } from '../_lib/googleAuth.ts'
import { sendJson } from '../_lib/http.ts'
import { applySecurityHeaders } from '../_lib/security.ts'

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  applySecurityHeaders(res)
  if (req.method !== 'GET') {
    sendJson(res, 405, { configured: false, user: null })
    return
  }

  const { configured } = getGoogleOAuthConfig()
  const user = getAuthSessionUser(req)
  sendJson(res, 200, { configured, user })
}
