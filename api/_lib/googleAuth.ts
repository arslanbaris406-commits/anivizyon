import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { HAS_UPSTASH, UPSTASH_TOKEN, UPSTASH_URL, type StoredPollAnime } from './communityStore.ts'
import { sanitizeAniListImageUrl, sanitizePlainText } from './security.ts'

export interface AuthSessionUser {
  sub: string
  name: string
  email: string
  picture: string | null
}

interface SignedUserPayload extends AuthSessionUser {
  iat: number
  exp: number
}

export interface StoredWatchProgress {
  status: 'watching' | 'plan' | 'completed'
  watchedEpisodes: number
  updatedAt: number
}

export interface CloudUserData {
  myList: StoredPollAnime[]
  watchProgress: Record<string, StoredWatchProgress>
  updatedAt: number
}

const USER_COOKIE_NAME = 'av_user'
const OAUTH_STATE_COOKIE_NAME = 'av_oauth_state'
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30 // 30 days
const TMP_USERS_DIR = path.join(os.tmpdir(), 'anivizyon-users')
const EPHEMERAL_AUTH_SECRET = crypto.randomBytes(32).toString('hex')

function getAuthSecret(): string {
  const configured =
    process.env.ANIVIZYON_SESSION_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.AUTH_SECRET
  if (configured && configured.length >= 16) return configured
  if (process.env.GOOGLE_CLIENT_SECRET) {
    return crypto
      .createHash('sha256')
      .update(`anivizyon-google-auth:${process.env.GOOGLE_CLIENT_SECRET}`)
      .digest('hex')
  }
  if (UPSTASH_TOKEN) {
    return crypto
      .createHash('sha256')
      .update(`anivizyon-auth:${UPSTASH_TOKEN}`)
      .digest('hex')
  }
  return EPHEMERAL_AUTH_SECRET
}

export function getGoogleOAuthConfig(): {
  clientId: string
  clientSecret: string
  configured: boolean
} {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim()
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim()
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!cookieHeader) return out
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=')
    if (eq <= 0) continue
    const k = part.slice(0, eq).trim()
    const v = part.slice(eq + 1).trim()
    if (k) out[k] = v
  }
  return out
}

function appendSetCookie(res: ServerResponse, cookieString: string): void {
  const existing = res.getHeader('Set-Cookie')
  if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieString])
  } else if (typeof existing === 'string' && existing) {
    res.setHeader('Set-Cookie', [existing, cookieString])
  } else {
    res.setHeader('Set-Cookie', cookieString)
  }
}

function isHttpsRequest(req: IncomingMessage): boolean {
  return (
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean((req.socket as { encrypted?: boolean }).encrypted)
  )
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', getAuthSecret())
    .update(encodedPayload)
    .digest('base64url')
}

export function setOAuthStateCookie(
  req: IncomingMessage,
  res: ServerResponse,
  state: string,
): void {
  const attrs = [
    `${OAUTH_STATE_COOKIE_NAME}=${state}`,
    'Path=/api/auth/google',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=600',
    ...(isHttpsRequest(req) ? ['Secure'] : []),
  ]
  appendSetCookie(res, attrs.join('; '))
}

export function clearOAuthStateCookie(req: IncomingMessage, res: ServerResponse): void {
  const attrs = [
    `${OAUTH_STATE_COOKIE_NAME}=`,
    'Path=/api/auth/google',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    ...(isHttpsRequest(req) ? ['Secure'] : []),
  ]
  appendSetCookie(res, attrs.join('; '))
}

export function verifyOAuthState(req: IncomingMessage, stateParam: string | null): boolean {
  if (!stateParam || !/^[a-zA-Z0-9_-]{16,80}$/.test(stateParam)) return false
  const cookies = parseCookieHeader(req.headers.cookie)
  const expected = cookies[OAUTH_STATE_COOKIE_NAME]
  if (!expected) return false
  const a = Buffer.from(stateParam)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export function setAuthSessionCookie(
  req: IncomingMessage,
  res: ServerResponse,
  user: AuthSessionUser,
): void {
  const nowSec = Math.floor(Date.now() / 1000)
  const payload: SignedUserPayload = {
    sub: user.sub,
    name: user.name,
    email: user.email,
    picture: user.picture,
    iat: nowSec,
    exp: nowSec + SESSION_MAX_AGE_SEC,
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = signPayload(encoded)
  const token = `${encoded}.${sig}`

  const attrs = [
    `${USER_COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SEC}`,
    ...(isHttpsRequest(req) ? ['Secure'] : []),
  ]
  appendSetCookie(res, attrs.join('; '))
}

export function clearAuthSessionCookie(req: IncomingMessage, res: ServerResponse): void {
  const attrs = [
    `${USER_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    ...(isHttpsRequest(req) ? ['Secure'] : []),
  ]
  appendSetCookie(res, attrs.join('; '))
}

export function getAuthSessionUser(req: IncomingMessage): AuthSessionUser | null {
  const cookies = parseCookieHeader(req.headers.cookie)
  const token = cookies[USER_COOKIE_NAME]
  if (!token) return null

  const dot = token.indexOf('.')
  if (dot <= 10) return null
  const encoded = token.slice(0, dot)
  const sig = token.slice(dot + 1)
  if (!/^[a-zA-Z0-9_-]{20,80}$/.test(sig)) return null

  const expected = signPayload(encoded)
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as Partial<SignedUserPayload>
    if (
      !parsed ||
      typeof parsed.sub !== 'string' ||
      !parsed.sub ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null
    }
    return {
      sub: parsed.sub,
      name: typeof parsed.name === 'string' && parsed.name ? parsed.name : 'AniVizyon Üyesi',
      email: typeof parsed.email === 'string' ? parsed.email : '',
      picture: typeof parsed.picture === 'string' && parsed.picture ? parsed.picture : null,
    }
  } catch {
    return null
  }
}

export function sanitizeGooglePictureUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null
  try {
    const parsed = new URL(url.trim())
    if (
      parsed.protocol !== 'https:' ||
      !/\.googleusercontent\.com$/i.test(parsed.hostname)
    ) {
      return null
    }
    return parsed.toString().slice(0, 320)
  } catch {
    return null
  }
}

export function sanitizeCloudUserData(raw: Record<string, unknown>): CloudUserData {
  const rawList = Array.isArray(raw.myList) ? raw.myList : []
  const myList: StoredPollAnime[] = []
  const seenIds = new Set<number>()

  for (const item of rawList.slice(0, 30)) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Partial<StoredPollAnime>
    const id = Number(rec.id)
    if (!Number.isInteger(id) || id <= 0 || id > 10_000_000 || seenIds.has(id)) continue
    if (!rec.title || typeof rec.title !== 'object') continue
    const safeCover = sanitizeAniListImageUrl(rec.coverImage) || ''
    seenIds.add(id)
    myList.push({
      id,
      title: {
        romaji: sanitizePlainText(rec.title.romaji, 140) || 'Anime',
        english: rec.title.english
          ? sanitizePlainText(rec.title.english, 140) || null
          : null,
        native: rec.title.native
          ? sanitizePlainText(rec.title.native, 140) || null
          : null,
      },
      coverImage: safeCover,
      bannerImage: sanitizeAniListImageUrl(rec.bannerImage),
      averageScore:
        typeof rec.averageScore === 'number' &&
        rec.averageScore >= 0 &&
        rec.averageScore <= 100
          ? Math.round(rec.averageScore)
          : null,
      popularity:
        typeof rec.popularity === 'number' && rec.popularity >= 0
          ? Math.round(rec.popularity)
          : 0,
      episodes:
        typeof rec.episodes === 'number' && rec.episodes >= 0
          ? Math.round(rec.episodes)
          : null,
      duration:
        typeof rec.duration === 'number' && rec.duration >= 0
          ? Math.round(rec.duration)
          : null,
      format: rec.format ? sanitizePlainText(rec.format, 24) || null : null,
      status: rec.status ? sanitizePlainText(rec.status, 24) || null : null,
      seasonYear:
        typeof rec.seasonYear === 'number' &&
        rec.seasonYear >= 1950 &&
        rec.seasonYear <= 2035
          ? Math.round(rec.seasonYear)
          : null,
      genres: Array.isArray(rec.genres)
        ? rec.genres
            .slice(0, 6)
            .map((g) => sanitizePlainText(g, 32))
            .filter(Boolean)
        : [],
      studios: Array.isArray(rec.studios)
        ? rec.studios
            .slice(0, 3)
            .map((s) => sanitizePlainText(s, 64))
            .filter(Boolean)
        : [],
      isEcchi: Boolean(rec.isEcchi),
    })
  }

  const rawProgress =
    raw.watchProgress && typeof raw.watchProgress === 'object'
      ? (raw.watchProgress as Record<string, unknown>)
      : {}
  const watchProgress: Record<string, StoredWatchProgress> = {}
  const entries = Object.entries(rawProgress).slice(0, 120)
  for (const [k, v] of entries) {
    const numId = Number(k)
    if (!Number.isInteger(numId) || numId <= 0 || numId > 10_000_000) continue
    if (!v || typeof v !== 'object') continue
    const p = v as Partial<StoredWatchProgress>
    const status =
      p.status === 'watching' || p.status === 'plan' || p.status === 'completed'
        ? p.status
        : 'watching'
    const watchedEpisodes =
      typeof p.watchedEpisodes === 'number' && p.watchedEpisodes >= 0
        ? Math.min(5000, Math.round(p.watchedEpisodes))
        : 0
    const updatedAt =
      typeof p.updatedAt === 'number' && p.updatedAt > 0 ? Math.round(p.updatedAt) : Date.now()
    watchProgress[String(numId)] = { status, watchedEpisodes, updatedAt }
  }

  return {
    myList,
    watchProgress,
    updatedAt: Date.now(),
  }
}

function getUserStoreKey(sub: string): string {
  const safeSub = crypto.createHash('sha256').update(`sub:${sub}`).digest('hex').slice(0, 32)
  return `anivizyon:user:v1:${safeSub}`
}

export async function readCloudUserData(sub: string): Promise<CloudUserData | null> {
  const key = getUserStoreKey(sub)
  if (HAS_UPSTASH) {
    try {
      const res = await fetch(`${UPSTASH_URL}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${UPSTASH_TOKEN}` },
        signal: AbortSignal.timeout(5000),
      })
      if (res.ok) {
        const payload = (await res.json()) as { result?: string | null }
        if (typeof payload.result === 'string' && payload.result) {
          return JSON.parse(payload.result) as CloudUserData
        }
        return null
      }
    } catch {
      // Fall back to tmp file
    }
  }

  try {
    const filePath = path.join(TMP_USERS_DIR, `${key.replace(/:/g, '_')}.json`)
    if (!fs.existsSync(filePath)) return null
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as CloudUserData
  } catch {
    return null
  }
}

export async function writeCloudUserData(
  sub: string,
  data: CloudUserData,
): Promise<boolean> {
  const key = getUserStoreKey(sub)
  if (HAS_UPSTASH) {
    try {
      const res = await fetch(`${UPSTASH_URL}/set/${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${UPSTASH_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(5000),
      })
      if (res.ok) return true
    } catch {
      // Fall back to tmp file
    }
  }

  try {
    fs.mkdirSync(TMP_USERS_DIR, { recursive: true })
    const filePath = path.join(TMP_USERS_DIR, `${key.replace(/:/g, '_')}.json`)
    const tmp = `${filePath}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf8')
    fs.renameSync(tmp, filePath)
    return true
  } catch {
    return false
  }
}
