import crypto from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { HAS_UPSTASH, UPSTASH_TOKEN, UPSTASH_URL } from './communityStore.ts'

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex')

function getSessionSecret(): string {
  const configured = process.env.ANIVIZYON_SESSION_SECRET || process.env.SESSION_SECRET
  if (configured && configured.length >= 16) return configured
  if (UPSTASH_TOKEN) {
    return crypto.createHash('sha256').update(`anivizyon-hmac:${UPSTASH_TOKEN}`).digest('hex')
  }
  return EPHEMERAL_FALLBACK_SECRET
}

const COOKIE_NAME = 'av_sid'
const OWNER_COOKIE_NAME = 'av_owner'
export const ALLOWED_VIBE_TAGS = new Set([
  'cerezlik',
  'hikaye',
  'gorsel',
  'adrenalin',
  'duygusal',
  'klasik',
])
export const ALLOWED_IMAGE_HOSTS = new Set([
  's4.anilist.co',
  's1.anilist.co',
  's2.anilist.co',
  's3.anilist.co',
])

function signSessionId(sessionId: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(sessionId)
    .digest('base64url')
}

export function hashVoterIdentity(rawIdentity: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`voter:${rawIdentity}`)
    .digest('hex')
    .slice(0, 32)
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {}
  if (!cookieHeader) return result
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=')
    if (eq <= 0) continue
    const key = part.slice(0, eq).trim()
    const val = part.slice(eq + 1).trim()
    if (key) result[key] = val
  }
  return result
}

function verifySignedCookie(cookieValue: string | undefined): string | null {
  if (!cookieValue) return null
  const dot = cookieValue.indexOf('.')
  if (dot <= 8) return null
  const sid = cookieValue.slice(0, dot)
  const sig = cookieValue.slice(dot + 1)
  if (!/^[a-zA-Z0-9_-]{12,64}$/.test(sid) || !/^[a-zA-Z0-9_-]{20,80}$/.test(sig)) {
    return null
  }
  const expected = signSessionId(sid)
  const sigBuf = Buffer.from(sig)
  const expBuf = Buffer.from(expected)
  if (sigBuf.length !== expBuf.length) return null
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null
  return sid
}

/**
 * Resolves a tamper-proof server-verified session hash via HMAC-signed HttpOnly cookie.
 * Never allows one user to impersonate another user's cookie or delete their comments.
 */
export function resolveOrIssueVoterSession(
  req: IncomingMessage,
  res: ServerResponse,
): string {
  const cookies = parseCookies(req.headers.cookie)
  let sid = verifySignedCookie(cookies[COOKIE_NAME])

  if (!sid) {
    sid = crypto.randomBytes(18).toString('base64url')
    const signed = `${sid}.${signSessionId(sid)}`
    const isHttps =
      req.headers['x-forwarded-proto'] === 'https' ||
      Boolean((req.socket as { encrypted?: boolean }).encrypted)
    const attrs = [
      `${COOKIE_NAME}=${signed}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      'Max-Age=31536000',
      ...(isHttps ? ['Secure'] : []),
    ]
    res.setHeader('Set-Cookie', attrs.join('; '))
  }

  return hashVoterIdentity(sid)
}

/**
 * Rejects cross-site state-changing requests (CSRF protection on POST/DELETE).
 */
export function assertSameOrigin(req: IncomingMessage): boolean {
  const fetchSite = req.headers['sec-fetch-site']
  if (fetchSite === 'cross-site') return false

  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().toLowerCase()
  const origin = req.headers.origin
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase()
      return originHost === host
    } catch {
      return false
    }
  }

  const referer = req.headers.referer
  if (referer) {
    try {
      const refHost = new URL(referer).host.toLowerCase()
      return refHost === host
    } catch {
      return false
    }
  }

  // Non-browser curl without Origin/Referer is allowed only if not marked cross-site,
  // while signed HttpOnly cookie + rate limit still prevent forgery & abuse.
  return true
}

export function getClientIp(req: IncomingMessage): string {
  const xff = req.headers['x-forwarded-for']
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim().slice(0, 64)
  }
  const realIp = req.headers['x-real-ip']
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim().slice(0, 64)
  }
  return req.socket.remoteAddress || 'unknown'
}

const localRateBuckets = new Map<string, { count: number; resetAt: number }>()

/**
 * Distributed rate limiter (Upstash Redis INCR+EXPIRE when configured, with local sliding fallback).
 */
export async function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; remaining: number }> {
  const now = Date.now()

  if (HAS_UPSTASH) {
    try {
      const redisKey = `anivizyon:rl:${bucketKey}:${Math.floor(now / (windowSeconds * 1000))}`
      const res = await fetch(`${UPSTASH_URL}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${UPSTASH_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', redisKey],
          ['EXPIRE', redisKey, windowSeconds + 5],
        ]),
        signal: AbortSignal.timeout(2500),
      })
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: number }>
        const count = Number(data?.[0]?.result ?? 1)
        return {
          allowed: count <= maxRequests,
          remaining: Math.max(0, maxRequests - count),
        }
      }
    } catch {
      // Fall back to in-memory limiter if Upstash temporarily unreachable
    }
  }

  if (localRateBuckets.size > 4000) {
    for (const [k, v] of localRateBuckets.entries()) {
      if (v.resetAt <= now) localRateBuckets.delete(k)
    }
  }

  const windowMs = windowSeconds * 1000
  const existing = localRateBuckets.get(bucketKey)
  if (!existing || existing.resetAt <= now) {
    localRateBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs })
    return { allowed: true, remaining: maxRequests - 1 }
  }

  existing.count += 1
  return {
    allowed: existing.count <= maxRequests,
    remaining: Math.max(0, maxRequests - existing.count),
  }
}

export function sanitizePlainText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return ''
  let cleaned = ''
  for (const ch of input) {
    const code = ch.charCodeAt(0)
    if (code < 0x20 || code === 0x7f || (code >= 0x200b && code <= 0x200f) || (code >= 0x202a && code <= 0x202e)) {
      continue
    }
    if (ch === '<' || ch === '>') continue
    cleaned += ch
  }
  return cleaned.replace(/\s+/g, ' ').trim().slice(0, maxLen)
}

export function sanitizeAniListImageUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null
  try {
    const parsed = new URL(url.trim())
    if (parsed.protocol !== 'https:' || !ALLOWED_IMAGE_HOSTS.has(parsed.hostname)) {
      return null
    }
    return parsed.toString().slice(0, 320)
  } catch {
    return null
  }
}

export function applySecurityHeaders(res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  )
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
}

export function getOwnerRecoveryKey(): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update('anivizyon-owner-recovery-v1')
    .digest('hex')
    .slice(0, 24)
}

export function isFounderSession(req: IncomingMessage): boolean {
  const cookies = parseCookies(req.headers.cookie)
  const val = cookies[OWNER_COOKIE_NAME]
  if (!val) return false
  const expected = signSessionId('founder-owner')
  const valBuf = Buffer.from(val)
  const expBuf = Buffer.from(expected)
  if (valBuf.length !== expBuf.length) return false
  return crypto.timingSafeEqual(valBuf, expBuf)
}

export function setFounderCookie(req: IncomingMessage, res: ServerResponse): void {
  const sig = signSessionId('founder-owner')
  const isHttps =
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean((req.socket as { encrypted?: boolean }).encrypted)
  const attrs = [
    `${OWNER_COOKIE_NAME}=${sig}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=315360000',
    ...(isHttps ? ['Secure'] : []),
  ]
  const existing = res.getHeader('Set-Cookie')
  if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, attrs.join('; ')])
  } else if (typeof existing === 'string' && existing) {
    res.setHeader('Set-Cookie', [existing, attrs.join('; ')])
  } else {
    res.setHeader('Set-Cookie', attrs.join('; '))
  }
}

export function isLikelyBot(userAgent: string | undefined): boolean {
  if (!userAgent) return true
  return /bot|crawl|spider|slurp|mediapartners|headless|curl|wget|python|node-fetch|axios|uptime|pingdom|lighthouse|gtmetrix|preview|facebookexternalhit|whatsapp|telegrambot|discordbot/i.test(
    userAgent,
  )
}

export function getIstanbulDateKey(daysAgo = 0): string {
  const target = new Date(Date.now() - daysAgo * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(target)
}
