import crypto from 'node:crypto'
import fs from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import {
  DEFAULT_STORE,
  HAS_UPSTASH,
  toPublicCommunitySnapshot,
  UPSTASH_TOKEN,
  UPSTASH_URL,
  type CommunityStore,
  type StoredComment,
  type StoredPollAnime,
} from './api/_lib/communityStore.ts'
import { readJsonBody, sendJson } from './api/_lib/http.ts'
import { fetchThemesServerSide } from './api/_lib/malThemes.ts'
import { fetchMalStatsServerSide } from './api/_lib/malStats.ts'
import { translateEnToTrServer } from './api/translate.ts'
import authGoogleHandler from './api/auth/google.ts'
import authGoogleCallbackHandler from './api/auth/google/callback.ts'
import authMeHandler from './api/auth/me.ts'
import authLogoutHandler from './api/auth/logout.ts'
import userSyncHandler from './api/user/sync.ts'
import statsHandler from './api/stats.ts'
import {
  ALLOWED_IMAGE_HOSTS,
  ALLOWED_VIBE_TAGS,
  applySecurityHeaders,
  assertSameOrigin,
  checkRateLimit,
  getClientIp,
  resolveOrIssueVoterSession,
  sanitizeAniListImageUrl,
  sanitizePlainText,
} from './api/_lib/security.ts'

const DATA_FILE = path.resolve(process.cwd(), 'server-data', 'community.json')
const UPSTASH_STORE_KEY = 'anivizyon:community:v1'
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

function normalizeStore(parsed: Partial<CommunityStore> | null | undefined): CommunityStore {
  return {
    pollVoters: parsed?.pollVoters ?? {},
    pollCustomAnime: parsed?.pollCustomAnime ?? {},
    vibeVoters: parsed?.vibeVoters ?? {},
    comments: Array.isArray(parsed?.comments) ? parsed.comments : DEFAULT_STORE.comments,
  }
}

function readLocalCommunityStore(): CommunityStore {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true })
      fs.writeFileSync(DATA_FILE, JSON.stringify(DEFAULT_STORE, null, 2), 'utf8')
      return structuredClone(DEFAULT_STORE)
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8')
    return normalizeStore(JSON.parse(raw) as Partial<CommunityStore>)
  } catch {
    return structuredClone(DEFAULT_STORE)
  }
}

function writeLocalCommunityStore(store: CommunityStore): void {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true })
  const tmpFile = `${DATA_FILE}.tmp`
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8')
  fs.renameSync(tmpFile, DATA_FILE)
}

async function readCommunityStore(): Promise<CommunityStore> {
  if (HAS_UPSTASH) {
    try {
      const res = await fetch(`${UPSTASH_URL}/get/${encodeURIComponent(UPSTASH_STORE_KEY)}`, {
        headers: { Authorization: `Bearer ${UPSTASH_TOKEN}` },
        signal: AbortSignal.timeout(5000),
      })
      if (res.ok) {
        const payload = (await res.json()) as { result?: string | null }
        if (typeof payload.result === 'string' && payload.result) {
          return normalizeStore(JSON.parse(payload.result) as Partial<CommunityStore>)
        }
        return structuredClone(DEFAULT_STORE)
      }
    } catch {
      // Fall back to local store
    }
  }
  return readLocalCommunityStore()
}

async function writeCommunityStore(store: CommunityStore): Promise<void> {
  if (HAS_UPSTASH) {
    try {
      const res = await fetch(`${UPSTASH_URL}/set/${encodeURIComponent(UPSTASH_STORE_KEY)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${UPSTASH_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(store),
        signal: AbortSignal.timeout(5000),
      })
      if (res.ok) return
    } catch {
      // Fall back to local disk write
    }
  }
  writeLocalCommunityStore(store)
}

function createCommunityMiddleware() {
  return async (
    req: IncomingMessage,
    res: ServerResponse,
    next: (err?: unknown) => void,
  ) => {
    applySecurityHeaders(res)

    const reqUrl = req.url ?? ''
    const cleanPath = reqUrl.split('?')[0]

    // Dynamic host-aware SEO endpoints
    if (req.method === 'GET' && (cleanPath === '/robots.txt' || cleanPath === '/sitemap.xml')) {
      const protoHeader = req.headers['x-forwarded-proto']
      const proto = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : 'https'
      const host = req.headers.host || 'localhost:4173'
      const origin = `${proto}://${host}`

      if (cleanPath === '/robots.txt') {
        res.statusCode = 200
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        res.end(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`)
        return
      }

      const today = new Date().toISOString().slice(0, 10)
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/xml; charset=utf-8')
      res.end(
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
          `  <url>\n` +
          `    <loc>${origin}/</loc>\n` +
          `    <lastmod>${today}</lastmod>\n` +
          `    <changefreq>daily</changefreq>\n` +
          `    <priority>1.0</priority>\n` +
          `  </url>\n` +
          `</urlset>\n`,
      )
      return
    }

    if (cleanPath === '/api/auth/google') {
      authGoogleHandler(req, res)
      return
    }

    if (cleanPath === '/api/auth/google/callback') {
      await authGoogleCallbackHandler(req, res)
      return
    }

    if (cleanPath === '/api/auth/me') {
      authMeHandler(req, res)
      return
    }

    if (cleanPath === '/api/auth/logout') {
      authLogoutHandler(req, res)
      return
    }

    if (cleanPath === '/api/user/sync') {
      await userSyncHandler(req, res)
      return
    }

    if (cleanPath === '/api/stats') {
      await statsHandler(req, res)
      return
    }

    if (req.method === 'GET' && cleanPath === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        storage: HAS_UPSTASH ? 'upstash-redis' : 'local-json',
        security: 'hmac-cookie+csrf+ratelimit',
      })
      return
    }

    if (req.method === 'POST' && cleanPath === '/api/translate') {
      const rl = await checkRateLimit(`tr:${getClientIp(req)}`, 60, 60)
      if (!rl.allowed) {
        sendJson(res, 429, { translated: null })
        return
      }
      try {
        const body = await readJsonBody(req)
        const rawText = typeof body.text === 'string' ? body.text : ''
        if (!rawText.trim()) {
          sendJson(res, 400, { translated: null })
          return
        }
        const translated = await translateEnToTrServer(rawText)
        sendJson(res, 200, { translated })
        return
      } catch {
        sendJson(res, 200, { translated: null })
        return
      }
    }

    if (req.method === 'GET' && cleanPath === '/api/anime-stats') {
      const rl = await checkRateLimit(`malstats:${getClientIp(req)}`, 80, 60)
      if (!rl.allowed) {
        sendJson(res, 429, { error: 'Rate limit exceeded' })
        return
      }
      try {
        const parsed = new URL(reqUrl, 'http://localhost')
        const rawMal = parsed.searchParams.get('malId')
        const malId = rawMal ? Number(rawMal) : null
        if (malId === null || !Number.isInteger(malId) || malId <= 0 || malId > 10_000_000) {
          sendJson(res, 400, { error: 'Invalid malId' })
          return
        }
        const malStats = await fetchMalStatsServerSide(malId)
        sendJson(
          res,
          200,
          malStats ?? { malId, members: null, favorites: null, score: null, scoredBy: null },
        )
        return
      } catch {
        sendJson(res, 200, { malId: null, members: null, favorites: null, score: null, scoredBy: null })
        return
      }
    }

    if (req.method === 'GET' && cleanPath === '/api/anime-themes') {
      const rl = await checkRateLimit(`themes:${getClientIp(req)}`, 60, 60)
      if (!rl.allowed) {
        sendJson(res, 429, { openings: [], endings: [] })
        return
      }
      try {
        const parsed = new URL(reqUrl, 'http://localhost')
        const rawMal = parsed.searchParams.get('malId')
        const rawAni = parsed.searchParams.get('anilistId')
        const malId = rawMal ? Number(rawMal) : null
        const anilistId = rawAni ? Number(rawAni) : null
        const validMal =
          malId !== null && Number.isInteger(malId) && malId > 0 && malId <= 10_000_000
            ? malId
            : null
        const validAni =
          anilistId !== null &&
          Number.isInteger(anilistId) &&
          anilistId > 0 &&
          anilistId <= 10_000_000
            ? anilistId
            : null
        if (!validMal && !validAni) {
          sendJson(res, 400, { openings: [], endings: [] })
          return
        }
        sendJson(res, 200, await fetchThemesServerSide(validMal, validAni))
        return
      } catch {
        sendJson(res, 200, { openings: [], endings: [] })
        return
      }
    }

    if (req.method === 'GET' && cleanPath === '/api/img-proxy') {
      const rl = await checkRateLimit(`img:${getClientIp(req)}`, 90, 60)
      if (!rl.allowed) {
        res.statusCode = 429
        res.end('Too many requests')
        return
      }
      try {
        const parsed = new URL(reqUrl, 'http://localhost')
        const target = parsed.searchParams.get('url') ?? ''
        const targetUrl = new URL(target)
        if (
          targetUrl.protocol !== 'https:' ||
          targetUrl.port !== '' ||
          targetUrl.username !== '' ||
          targetUrl.password !== '' ||
          !ALLOWED_IMAGE_HOSTS.has(targetUrl.hostname)
        ) {
          res.statusCode = 400
          res.end('Disallowed image host')
          return
        }
        const upstream = await fetch(targetUrl.toString(), {
          redirect: 'error',
          signal: AbortSignal.timeout(7000),
        })
        if (!upstream.ok) {
          res.statusCode = upstream.status
          res.end('Upstream error')
          return
        }
        const contentType = upstream.headers.get('content-type') || ''
        if (!contentType.startsWith('image/')) {
          res.statusCode = 400
          res.end('Invalid content type')
          return
        }
        const buffer = Buffer.from(await upstream.arrayBuffer())
        if (buffer.length > MAX_IMAGE_BYTES) {
          res.statusCode = 413
          res.end('Image too large')
          return
        }
        res.statusCode = 200
        res.setHeader('Content-Type', contentType)
        res.setHeader('Cache-Control', 'public, max-age=86400')
        res.end(buffer)
        return
      } catch {
        res.statusCode = 502
        res.end('Proxy error')
        return
      }
    }

    if (!cleanPath.startsWith('/api/community')) {
      next()
      return
    }

    if ((req.method === 'POST' || req.method === 'DELETE') && !assertSameOrigin(req)) {
      sendJson(res, 403, { error: 'Cross-origin request blocked' })
      return
    }

    const sessionHash = resolveOrIssueVoterSession(req, res)
    const ip = getClientIp(req)

    try {
      if (req.method === 'GET' && cleanPath === '/api/community') {
        const store = await readCommunityStore()
        sendJson(res, 200, {
          ...toPublicCommunitySnapshot(store, sessionHash),
          storageMode: HAS_UPSTASH ? 'upstash-redis' : 'local-json',
        })
        return
      }

      if (req.method === 'POST' && cleanPath === '/api/community/poll') {
        const rl = await checkRateLimit(`poll:${ip}:${sessionHash}`, 30, 60)
        if (!rl.allowed) {
          sendJson(res, 429, { error: 'Çok hızlı işlem yapıyorsun, lütfen biraz bekle.' })
          return
        }

        const body = await readJsonBody(req)
        const numericId = Number(body.animeId)
        if (!Number.isInteger(numericId) || numericId <= 0 || numericId > 10_000_000) {
          sendJson(res, 400, { error: 'Invalid poll payload' })
          return
        }
        const animeId = String(numericId)

        const store = await readCommunityStore()
        const existing = new Set(store.pollVoters[animeId] ?? [])
        if (existing.has(sessionHash)) existing.delete(sessionHash)
        else existing.add(sessionHash)
        store.pollVoters[animeId] = Array.from(existing)

        const rawAnime = body.anime as Partial<StoredPollAnime> | undefined
        const safeCover = sanitizeAniListImageUrl(rawAnime?.coverImage)
        if (
          rawAnime &&
          typeof rawAnime === 'object' &&
          Number(rawAnime.id) === numericId &&
          rawAnime.title &&
          safeCover
        ) {
          const existingKeys = Object.keys(store.pollCustomAnime)
          if (!store.pollCustomAnime[animeId] && existingKeys.length >= 100) {
            delete store.pollCustomAnime[existingKeys[0]]
          }
          store.pollCustomAnime[animeId] = {
            id: numericId,
            title: {
              romaji: sanitizePlainText(rawAnime.title.romaji, 140) || 'Anime',
              english: rawAnime.title.english
                ? sanitizePlainText(rawAnime.title.english, 140) || null
                : null,
              native: rawAnime.title.native
                ? sanitizePlainText(rawAnime.title.native, 140) || null
                : null,
            },
            coverImage: safeCover,
            bannerImage: sanitizeAniListImageUrl(rawAnime.bannerImage),
            averageScore:
              typeof rawAnime.averageScore === 'number' &&
              rawAnime.averageScore >= 0 &&
              rawAnime.averageScore <= 100
                ? Math.round(rawAnime.averageScore)
                : null,
            popularity:
              typeof rawAnime.popularity === 'number' && rawAnime.popularity >= 0
                ? Math.round(rawAnime.popularity)
                : 0,
            episodes:
              typeof rawAnime.episodes === 'number' && rawAnime.episodes >= 0
                ? Math.round(rawAnime.episodes)
                : null,
            duration:
              typeof rawAnime.duration === 'number' && rawAnime.duration >= 0
                ? Math.round(rawAnime.duration)
                : null,
            format: rawAnime.format ? sanitizePlainText(rawAnime.format, 24) || null : null,
            status: rawAnime.status ? sanitizePlainText(rawAnime.status, 24) || null : null,
            seasonYear:
              typeof rawAnime.seasonYear === 'number' &&
              rawAnime.seasonYear >= 1950 &&
              rawAnime.seasonYear <= 2035
                ? Math.round(rawAnime.seasonYear)
                : null,
            genres: Array.isArray(rawAnime.genres)
              ? rawAnime.genres
                  .slice(0, 6)
                  .map((g) => sanitizePlainText(g, 32))
                  .filter(Boolean)
              : [],
            studios: Array.isArray(rawAnime.studios)
              ? rawAnime.studios
                  .slice(0, 3)
                  .map((s) => sanitizePlainText(s, 64))
                  .filter(Boolean)
              : [],
            isEcchi: Boolean(rawAnime.isEcchi),
          }
        }

        await writeCommunityStore(store)
        sendJson(res, 200, {
          ...toPublicCommunitySnapshot(store, sessionHash),
          storageMode: HAS_UPSTASH ? 'upstash-redis' : 'local-json',
        })
        return
      }

      if (req.method === 'POST' && cleanPath === '/api/community/vibe') {
        const rl = await checkRateLimit(`vibe:${ip}:${sessionHash}`, 30, 60)
        if (!rl.allowed) {
          sendJson(res, 429, { error: 'Çok hızlı işlem yapıyorsun, lütfen biraz bekle.' })
          return
        }

        const body = await readJsonBody(req)
        const numericId = Number(body.animeId)
        const vibe = typeof body.vibe === 'string' ? body.vibe.trim() : ''
        if (
          !Number.isInteger(numericId) ||
          numericId <= 0 ||
          numericId > 10_000_000 ||
          !ALLOWED_VIBE_TAGS.has(vibe)
        ) {
          sendJson(res, 400, { error: 'Invalid vibe payload' })
          return
        }
        const animeId = String(numericId)

        const store = await readCommunityStore()
        store.vibeVoters[animeId] ??= {}
        const wasOnThisVibe = (store.vibeVoters[animeId][vibe] ?? []).includes(sessionHash)

        for (const tagKey of Object.keys(store.vibeVoters[animeId])) {
          store.vibeVoters[animeId][tagKey] = (store.vibeVoters[animeId][tagKey] ?? []).filter(
            (id) => id !== sessionHash,
          )
        }

        if (!wasOnThisVibe) {
          store.vibeVoters[animeId][vibe] = [
            ...(store.vibeVoters[animeId][vibe] ?? []),
            sessionHash,
          ]
        }

        await writeCommunityStore(store)
        sendJson(res, 200, {
          ...toPublicCommunitySnapshot(store, sessionHash),
          storageMode: HAS_UPSTASH ? 'upstash-redis' : 'local-json',
        })
        return
      }

      if (req.method === 'POST' && cleanPath === '/api/community/comment') {
        const rl = await checkRateLimit(`comment:${ip}:${sessionHash}`, 4, 60)
        if (!rl.allowed) {
          sendJson(res, 429, { error: 'Spam koruması: Yorum göndermek için biraz bekle.' })
          return
        }

        const body = await readJsonBody(req)
        const animeId = Number(body.animeId)
        const author = sanitizePlainText(body.author, 32) || 'Misafir İzleyici'
        const text = sanitizePlainText(body.text, 280)
        const rawVibe = typeof body.vibe === 'string' ? body.vibe.trim() : 'hikaye'
        const vibe = ALLOWED_VIBE_TAGS.has(rawVibe) ? rawVibe : 'hikaye'
        const isSpoiler = Boolean(body.isSpoiler)
        const createdAt = sanitizePlainText(body.createdAt, 32) || 'Az önce'

        if (
          !Number.isInteger(animeId) ||
          animeId <= 0 ||
          animeId > 10_000_000 ||
          text.length < 2
        ) {
          sendJson(res, 400, { error: 'Invalid comment payload' })
          return
        }

        const store = await readCommunityStore()
        const duplicate = store.comments
          .slice(0, 20)
          .some(
            (c) =>
              c.animeId === animeId &&
              c.authorToken === sessionHash &&
              c.text.toLowerCase() === text.toLowerCase(),
          )
        if (duplicate) {
          sendJson(res, 409, { error: 'Bu yorumu az önce zaten paylaştın.' })
          return
        }

        const newComment: StoredComment = {
          id: `c-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          animeId,
          author,
          authorToken: sessionHash,
          text,
          vibe,
          isSpoiler,
          createdAt,
        }
        store.comments = [newComment, ...store.comments].slice(0, 300)
        await writeCommunityStore(store)
        sendJson(res, 200, {
          ...toPublicCommunitySnapshot(store, sessionHash),
          storageMode: HAS_UPSTASH ? 'upstash-redis' : 'local-json',
        })
        return
      }

      if (req.method === 'DELETE' && cleanPath === '/api/community/comment') {
        const rl = await checkRateLimit(`delcomment:${ip}:${sessionHash}`, 15, 60)
        if (!rl.allowed) {
          sendJson(res, 429, { error: 'Çok hızlı işlem yapıyorsun, lütfen biraz bekle.' })
          return
        }

        const body = await readJsonBody(req)
        const commentId = sanitizePlainText(body.commentId, 64)
        if (!commentId) {
          sendJson(res, 400, { error: 'Invalid delete payload' })
          return
        }

        const store = await readCommunityStore()
        const target = store.comments.find((c) => c.id === commentId)
        if (!target) {
          sendJson(res, 404, { error: 'Comment not found' })
          return
        }
        if (target.authorToken !== sessionHash) {
          sendJson(res, 403, { error: 'Yalnızca kendi yorumunu silebilirsin.' })
          return
        }

        store.comments = store.comments.filter((c) => c.id !== commentId)
        await writeCommunityStore(store)
        sendJson(res, 200, {
          ...toPublicCommunitySnapshot(store, sessionHash),
          storageMode: HAS_UPSTASH ? 'upstash-redis' : 'local-json',
        })
        return
      }

      sendJson(res, 404, { error: 'Not found' })
    } catch {
      sendJson(res, 500, { error: 'Community store error' })
    }
  }
}

function communityApiPlugin(): Plugin {
  return {
    name: 'anivizyon-community-api',
    configureServer(server) {
      server.middlewares.use(createCommunityMiddleware())
    },
    configurePreviewServer(server) {
      server.middlewares.use(createCommunityMiddleware())
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), communityApiPlugin()],
  preview: {
    host: '0.0.0.0',
    port: Number(process.env.PORT) || 4173,
    allowedHosts: true,
  },
  build: {
    target: 'esnext',
  },
})
