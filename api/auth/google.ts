import crypto from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { getGoogleOAuthConfig, setOAuthStateCookie } from '../_lib/googleAuth.ts'
import { getRequestOrigin } from '../_lib/http.ts'
import { applySecurityHeaders } from '../_lib/security.ts'

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  applySecurityHeaders(res)
  if (req.method !== 'GET') {
    res.statusCode = 405
    res.end('Method not allowed')
    return
  }

  const origin = getRequestOrigin(req)
  const { clientId, configured } = getGoogleOAuthConfig()
  if (!configured) {
    res.statusCode = 302
    res.setHeader('Location', `${origin}/?auth=unconfigured`)
    res.end()
    return
  }

  const state = crypto.randomBytes(24).toString('base64url')
  setOAuthStateCookie(req, res, state)

  const redirectUri = `${origin}/api/auth/google/callback`
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  })

  res.statusCode = 302
  res.setHeader('Location', `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`)
  res.end()
}
