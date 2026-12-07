import crypto from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  clearAuthSessionCookie,
  clearOAuthStateCookie,
  getAuthSessionUser,
  getGoogleOAuthConfig,
  readCloudUserData,
  sanitizeCloudUserData,
  sanitizeGooglePictureUrl,
  setAuthSessionCookie,
  setOAuthStateCookie,
  verifyOAuthState,
  writeCloudUserData,
} from './_lib/googleAuth.ts'
import { getRequestOrigin, readJsonBody, sendJson } from './_lib/http.ts'
import {
  applySecurityHeaders,
  assertSameOrigin,
  checkRateLimit,
  getClientIp,
  sanitizePlainText,
} from './_lib/security.ts'

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  applySecurityHeaders(res)
  const origin = getRequestOrigin(req)
  const parsed = new URL(req.url ?? '', origin)
  const action = parsed.searchParams.get('action') || ''
  const pathname = parsed.pathname

  // ── 1. GET /api/auth/me ─────────────────────────────────────────────────────
  if (action === 'me' || pathname === '/api/auth/me') {
    if (req.method !== 'GET') {
      sendJson(res, 405, { configured: false, user: null })
      return
    }
    const { configured } = getGoogleOAuthConfig()
    const user = getAuthSessionUser(req)
    sendJson(res, 200, { configured, user })
    return
  }

  // ── 2. POST /api/auth/logout ────────────────────────────────────────────────
  if (action === 'logout' || pathname === '/api/auth/logout') {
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
    return
  }

  // ── 3. GET|POST /api/user/sync ──────────────────────────────────────────────
  if (action === 'sync' || pathname === '/api/user/sync') {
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
    return
  }

  // ── 4. GET /api/auth/google/callback ────────────────────────────────────────
  if (action === 'callback' || pathname === '/api/auth/google/callback') {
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
      return
    } catch {
      res.statusCode = 302
      res.setHeader('Location', `${origin}/?auth=error`)
      res.end()
      return
    }
  }

  // ── 5. GET /api/auth/google ─────────────────────────────────────────────────
  if (action === 'google' || pathname === '/api/auth/google') {
    if (req.method !== 'GET') {
      res.statusCode = 405
      res.end('Method not allowed')
      return
    }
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
    return
  }

  sendJson(res, 404, { error: 'Not found' })
}
