import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  clearOAuthStateCookie,
  getGoogleOAuthConfig,
  sanitizeGooglePictureUrl,
  setAuthSessionCookie,
  verifyOAuthState,
} from '../../_lib/googleAuth.ts'
import { getRequestOrigin } from '../../_lib/http.ts'
import { applySecurityHeaders, sanitizePlainText } from '../../_lib/security.ts'

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  applySecurityHeaders(res)
  const origin = getRequestOrigin(req)

  if (req.method !== 'GET') {
    res.statusCode = 405
    res.end('Method not allowed')
    return
  }

  const { clientId, clientSecret, configured } = getGoogleOAuthConfig()
  if (!configured) {
    res.statusCode = 302
    res.setHeader('Location', `${origin}/?auth=unconfigured`)
    res.end()
    return
  }

  try {
    const parsed = new URL(req.url ?? '', origin)
    const error = parsed.searchParams.get('error')
    const code = parsed.searchParams.get('code')
    const state = parsed.searchParams.get('state')

    clearOAuthStateCookie(req, res)

    if (error || !code || !verifyOAuthState(req, state)) {
      res.statusCode = 302
      res.setHeader('Location', `${origin}/?auth=cancelled`)
      res.end()
      return
    }

    const redirectUri = `${origin}/api/auth/google/callback`
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
      signal: AbortSignal.timeout(7000),
    })

    if (!tokenRes.ok) {
      res.statusCode = 302
      res.setHeader('Location', `${origin}/?auth=error`)
      res.end()
      return
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string }
    if (!tokenJson.access_token) {
      res.statusCode = 302
      res.setHeader('Location', `${origin}/?auth=error`)
      res.end()
      return
    }

    const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(6000),
    })

    if (!userRes.ok) {
      res.statusCode = 302
      res.setHeader('Location', `${origin}/?auth=error`)
      res.end()
      return
    }

    const profile = (await userRes.json()) as {
      sub?: string
      name?: string
      email?: string
      picture?: string
    }

    if (!profile.sub) {
      res.statusCode = 302
      res.setHeader('Location', `${origin}/?auth=error`)
      res.end()
      return
    }

    setAuthSessionCookie(req, res, {
      sub: sanitizePlainText(profile.sub, 64),
      name: sanitizePlainText(profile.name, 48) || 'AniVizyon Üyesi',
      email: sanitizePlainText(profile.email, 96),
      picture: sanitizeGooglePictureUrl(profile.picture),
    })

    res.statusCode = 302
    res.setHeader('Location', `${origin}/?auth=ok`)
    res.end()
  } catch {
    res.statusCode = 302
    res.setHeader('Location', `${origin}/?auth=error`)
    res.end()
  }
}
