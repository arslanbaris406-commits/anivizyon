import fs from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

interface StoredComment {
  id: string
  animeId: number
  author: string
  authorToken: string
  text: string
  vibe: string
  isSpoiler?: boolean
  createdAt: string
}

interface StoredPollAnime {
  id: number
  title: { romaji: string; english: string | null; native: string | null }
  coverImage: string
  bannerImage: string | null
  averageScore: number | null
  popularity: number
  episodes: number | null
  duration: number | null
  format: string | null
  status: string | null
  seasonYear: number | null
  genres: string[]
  studios: string[]
  isEcchi: boolean
}

interface CommunityStore {
  pollVoters: Record<string, string[]>
  pollCustomAnime: Record<string, StoredPollAnime>
  vibeVoters: Record<string, Record<string, string[]>>
  comments: StoredComment[]
}

const DEFAULT_STORE: CommunityStore = {
  pollVoters: {},
  pollCustomAnime: {},
  vibeVoters: {},
  comments: [],
}

const DATA_FILE = path.resolve(process.cwd(), 'server-data', 'community.json')
const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/+$/, '') || ''
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || ''
const HAS_UPSTASH = Boolean(UPSTASH_URL && UPSTASH_TOKEN)
const UPSTASH_STORE_KEY = 'anivizyon:community:v1'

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
    const parsed = JSON.parse(raw) as Partial<CommunityStore>
    return normalizeStore(parsed)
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
      // Fall back to local store if Upstash is temporarily unreachable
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

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    req.on('data', (chunk: Buffer) => {
      total += chunk.length
      if (total > 32 * 1024) {
        reject(new Error('Body too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text ? (JSON.parse(text) as Record<string, unknown>) : {})
      } catch {
        reject(new Error('Invalid JSON'))
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

const ALLOWED_IMAGE_HOSTS = new Set(['s4.anilist.co', 's1.anilist.co', 's2.anilist.co', 's3.anilist.co'])
const themesServerCache = new Map<number, { openings: string[]; endings: string[] }>()

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/\s+/g, ' ')
    .trim()
}

function extractMalThemeSection(htmlSlice: string): string[] {
  const results: string[] = []
  const rowRegex = /<tr[\s\S]*?<\/tr>/gi
  let rowMatch: RegExpExecArray | null
  while ((rowMatch = rowRegex.exec(htmlSlice)) !== null) {
    const row = rowMatch[0]
    const titleMatch = row.match(/<span class="theme-song-title">([\s\S]*?)<\/span>/i)
    if (!titleMatch) continue
    const rawTitle = decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, ''))
    if (!rawTitle) continue
    const artistMatch = row.match(/<span class="theme-song-artist">([\s\S]*?)<\/span>/i)
    const rawArtist = artistMatch
      ? decodeHtmlEntities(artistMatch[1].replace(/<[^>]+>/g, ''))
      : ''
    const cleanedTitle = rawTitle.replace(/^"|"$/g, '').trim()
    const cleanedArtist = rawArtist.replace(/^by\s+/i, '').trim()
    const formatted = cleanedArtist
      ? `"${cleanedTitle}" by ${cleanedArtist}`
      : `"${cleanedTitle}"`
    if (!results.includes(formatted)) {
      results.push(formatted)
    }
  }
  return results
}

async function fetchThemesServerSide(
  malId: number,
): Promise<{ openings: string[]; endings: string[] }> {
  const cached = themesServerCache.get(malId)
  if (cached) return cached

  // 1) Primary: MyAnimeList anime page structured theme-song blocks (fast & reliable)
  try {
    const res = await fetch(`https://myanimelist.net/anime/${malId}`, {
      headers: {
        Accept: 'text/html',
        'User-Agent': 'AniVizyon/1.0',
      },
      signal: AbortSignal.timeout(7000),
    })
    if (res.ok) {
      const html = await res.text()
      const opIdx = html.indexOf('js-theme-songs opnening')
      const edIdx = html.indexOf('js-theme-songs ending')
      const opSlice =
        opIdx >= 0
          ? html.slice(opIdx, edIdx > opIdx ? edIdx : opIdx + 40_000)
          : ''
      const edEndMarker =
        edIdx >= 0 ? html.indexOf('</table>', edIdx) : -1
      const edSlice =
        edIdx >= 0
          ? html.slice(edIdx, edEndMarker > edIdx ? edEndMarker + 8 : edIdx + 30_000)
          : ''

      const openings = extractMalThemeSection(opSlice)
      const endings = extractMalThemeSection(edSlice)
      const result = { openings, endings }
      if (themesServerCache.size >= 500) {
        const oldestKey = themesServerCache.keys().next().value
        if (oldestKey !== undefined) themesServerCache.delete(oldestKey)
      }
      themesServerCache.set(malId, result)
      return result
    }
  } catch {
    // Return empty cleanly without stalling 5s on unreachable mirrors
  }

  return { openings: [], endings: [] }
}

function createCommunityMiddleware() {
  return async (
    req: IncomingMessage,
    res: ServerResponse,
    next: (err?: unknown) => void,
  ) => {
    const reqUrl = req.url ?? ''
    const cleanPath = reqUrl.split('?')[0]

    // Dynamic host-aware SEO endpoints (Google Search Console & crawlers)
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

    if (req.method === 'GET' && cleanPath === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        storage: HAS_UPSTASH ? 'upstash-redis' : 'local-json',
      })
      return
    }

    // Same-origin Opening/Ending themes endpoint (Jikan v4 + AnimeThemes fallback)
    if (req.method === 'GET' && reqUrl.startsWith('/api/anime-themes')) {
      try {
        const parsed = new URL(reqUrl, 'http://localhost')
        const malId = Number(parsed.searchParams.get('malId'))
        if (!Number.isInteger(malId) || malId <= 0) {
          sendJson(res, 400, { openings: [], endings: [] })
          return
        }
        const themes = await fetchThemesServerSide(malId)
        sendJson(res, 200, themes)
        return
      } catch {
        sendJson(res, 200, { openings: [], endings: [] })
        return
      }
    }

    // Allowlisted same-origin image proxy for CORS-clean Top 10 PNG canvas export
    if (req.method === 'GET' && reqUrl.startsWith('/api/img-proxy')) {
      try {
        const parsed = new URL(reqUrl, 'http://localhost')
        const target = parsed.searchParams.get('url') ?? ''
        const targetUrl = new URL(target)
        if (targetUrl.protocol !== 'https:' || !ALLOWED_IMAGE_HOSTS.has(targetUrl.hostname)) {
          res.statusCode = 400
          res.end('Disallowed image host')
          return
        }
        const upstream = await fetch(targetUrl.toString())
        if (!upstream.ok) {
          res.statusCode = upstream.status
          res.end('Upstream error')
          return
        }
        const contentType = upstream.headers.get('content-type') || 'image/jpeg'
        const buffer = Buffer.from(await upstream.arrayBuffer())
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

    if (!reqUrl.startsWith('/api/community')) {
      next()
      return
    }

    const pathname = reqUrl.split('?')[0]

    try {
      if (req.method === 'GET' && pathname === '/api/community') {
        sendJson(res, 200, await readCommunityStore())
        return
      }

      if (req.method === 'POST' && pathname === '/api/community/poll') {
        const body = await readJsonBody(req)
        const animeId = String(Number(body.animeId))
        const voterId = typeof body.voterId === 'string' ? body.voterId.slice(0, 64) : ''
        if (!animeId || animeId === 'NaN' || !voterId) {
          sendJson(res, 400, { error: 'Invalid poll payload' })
          return
        }
        const store = await readCommunityStore()
        const existing = new Set(store.pollVoters[animeId] ?? [])
        if (existing.has(voterId)) existing.delete(voterId)
        else existing.add(voterId)
        store.pollVoters[animeId] = Array.from(existing)

        const rawAnime = body.anime as Partial<StoredPollAnime> | undefined
        if (
          rawAnime &&
          typeof rawAnime === 'object' &&
          Number(rawAnime.id) === Number(animeId) &&
          rawAnime.title &&
          typeof rawAnime.coverImage === 'string'
        ) {
          store.pollCustomAnime[animeId] = {
            id: Number(animeId),
            title: {
              romaji: String(rawAnime.title.romaji ?? '').slice(0, 140),
              english: rawAnime.title.english ? String(rawAnime.title.english).slice(0, 140) : null,
              native: rawAnime.title.native ? String(rawAnime.title.native).slice(0, 140) : null,
            },
            coverImage: rawAnime.coverImage.slice(0, 320),
            bannerImage: rawAnime.bannerImage ? String(rawAnime.bannerImage).slice(0, 320) : null,
            averageScore: typeof rawAnime.averageScore === 'number' ? rawAnime.averageScore : null,
            popularity: typeof rawAnime.popularity === 'number' ? rawAnime.popularity : 0,
            episodes: typeof rawAnime.episodes === 'number' ? rawAnime.episodes : null,
            duration: typeof rawAnime.duration === 'number' ? rawAnime.duration : null,
            format: rawAnime.format ? String(rawAnime.format).slice(0, 24) : null,
            status: rawAnime.status ? String(rawAnime.status).slice(0, 24) : null,
            seasonYear: typeof rawAnime.seasonYear === 'number' ? rawAnime.seasonYear : null,
            genres: Array.isArray(rawAnime.genres)
              ? rawAnime.genres.slice(0, 6).map((g) => String(g).slice(0, 32))
              : [],
            studios: Array.isArray(rawAnime.studios)
              ? rawAnime.studios.slice(0, 3).map((s) => String(s).slice(0, 64))
              : [],
            isEcchi: Boolean(rawAnime.isEcchi),
          }
        }

        await writeCommunityStore(store)
        sendJson(res, 200, store)
        return
      }

      if (req.method === 'POST' && pathname === '/api/community/vibe') {
        const body = await readJsonBody(req)
        const animeId = String(Number(body.animeId))
        const vibe = typeof body.vibe === 'string' ? body.vibe.slice(0, 24) : ''
        const voterId = typeof body.voterId === 'string' ? body.voterId.slice(0, 64) : ''
        if (!animeId || animeId === 'NaN' || !vibe || !voterId) {
          sendJson(res, 400, { error: 'Invalid vibe payload' })
          return
        }
        const store = await readCommunityStore()
        store.vibeVoters[animeId] ??= {}
        const wasOnThisVibe = (store.vibeVoters[animeId][vibe] ?? []).includes(voterId)

        // Single-choice per anime: remove voterId from every vibe tag on this anime first
        for (const tagKey of Object.keys(store.vibeVoters[animeId])) {
          store.vibeVoters[animeId][tagKey] = (store.vibeVoters[animeId][tagKey] ?? []).filter(
            (id) => id !== voterId,
          )
        }

        if (!wasOnThisVibe) {
          store.vibeVoters[animeId][vibe] = [
            ...(store.vibeVoters[animeId][vibe] ?? []),
            voterId,
          ]
        }

        await writeCommunityStore(store)
        sendJson(res, 200, store)
        return
      }

      if (req.method === 'POST' && pathname === '/api/community/comment') {
        const body = await readJsonBody(req)
        const animeId = Number(body.animeId)
        const author =
          typeof body.author === 'string' && body.author.trim()
            ? body.author.trim().slice(0, 32)
            : 'Misafir İzleyici'
        const authorToken =
          typeof body.authorToken === 'string' ? body.authorToken.slice(0, 64) : ''
        const text = typeof body.text === 'string' ? body.text.trim().slice(0, 280) : ''
        const vibe = typeof body.vibe === 'string' ? body.vibe.slice(0, 24) : 'hikaye'
        const isSpoiler = Boolean(body.isSpoiler)
        const createdAt =
          typeof body.createdAt === 'string' ? body.createdAt.slice(0, 32) : 'Az önce'

        if (!Number.isFinite(animeId) || !text || !authorToken) {
          sendJson(res, 400, { error: 'Invalid comment payload' })
          return
        }

        const store = await readCommunityStore()
        const newComment: StoredComment = {
          id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          animeId,
          author,
          authorToken,
          text,
          vibe,
          isSpoiler,
          createdAt,
        }
        store.comments = [newComment, ...store.comments].slice(0, 300)
        await writeCommunityStore(store)
        sendJson(res, 200, store)
        return
      }

      if (req.method === 'DELETE' && pathname === '/api/community/comment') {
        const body = await readJsonBody(req)
        const commentId = typeof body.commentId === 'string' ? body.commentId : ''
        const authorToken =
          typeof body.authorToken === 'string' ? body.authorToken.slice(0, 64) : ''
        if (!commentId || !authorToken) {
          sendJson(res, 400, { error: 'Invalid delete payload' })
          return
        }
        const store = await readCommunityStore()
        store.comments = store.comments.filter(
          (c) => !(c.id === commentId && c.authorToken === authorToken),
        )
        await writeCommunityStore(store)
        sendJson(res, 200, store)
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
