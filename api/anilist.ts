import crypto from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { readJsonBody, sendJson } from './_lib/http.ts'
import { applySecurityHeaders } from './_lib/security.ts'

const ANILIST_ENDPOINT = 'https://graphql.anilist.co'
const SERVER_CACHE_TTL_MS = 15 * 60 * 1000
const MAX_CACHE_ENTRIES = 600

interface CacheEntry {
  expiresAt: number
  body: string
}

const serverCache = new Map<string, CacheEntry>()
const inFlight = new Map<string, Promise<{ status: number; body: string }>>()

function getCached(key: string): string | null {
  const hit = serverCache.get(key)
  if (!hit) return null
  if (Date.now() > hit.expiresAt) {
    serverCache.delete(key)
    return null
  }
  return hit.body
}

function putCached(key: string, body: string): void {
  if (serverCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = serverCache.keys().next().value
    if (oldest !== undefined) serverCache.delete(oldest)
  }
  serverCache.set(key, {
    expiresAt: Date.now() + SERVER_CACHE_TTL_MS,
    body,
  })
}

async function fetchAniListUpstream(
  query: string,
  variables: Record<string, unknown>,
): Promise<{ status: number; body: string }> {
  const payload = JSON.stringify({ query, variables })
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'AniVizyon/1.0 (+https://anivizyon.vercel.app)',
      },
      body: payload,
      signal: AbortSignal.timeout(7000),
    })

    if (res.status === 429 && attempt === 0) {
      const retryAfterSec = Number(res.headers.get('retry-after') || '1')
      const waitMs = Math.min(1800, Math.max(400, retryAfterSec * 1000))
      await new Promise((r) => setTimeout(r, waitMs))
      continue
    }

    const body = await res.text()
    return { status: res.status, body }
  }

  return { status: 503, body: JSON.stringify({ error: 'Upstream unavailable' }) }
}

function parsePayloadFromUrl(rawUrl: string): {
  query: string
  variables: Record<string, unknown>
} | null {
  try {
    const url = new URL(rawUrl, 'https://anivizyon.vercel.app')
    const encoded = url.searchParams.get('q')
    if (!encoded || encoded.length > 10000) return null
    const decoded = Buffer.from(encoded, 'base64url').toString('utf8')
    const parsed = JSON.parse(decoded) as {
      query?: unknown
      variables?: unknown
    }
    if (typeof parsed.query !== 'string') return null
    const variables =
      parsed.variables &&
      typeof parsed.variables === 'object' &&
      !Array.isArray(parsed.variables)
        ? (parsed.variables as Record<string, unknown>)
        : {}
    return { query: parsed.query, variables }
  } catch {
    return null
  }
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  applySecurityHeaders(res)

  const method = (req.method || 'GET').toUpperCase()
  if (method !== 'GET' && method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  let query = ''
  let variables: Record<string, unknown> = {}

  if (method === 'GET') {
    const parsed = parsePayloadFromUrl(req.url || '')
    if (!parsed) {
      sendJson(res, 400, { error: 'Invalid query payload' })
      return
    }
    query = parsed.query
    variables = parsed.variables
  } else {
    try {
      const body = await readJsonBody(req)
      if (typeof body.query !== 'string') {
        sendJson(res, 400, { error: 'Missing GraphQL query' })
        return
      }
      query = body.query
      variables =
        body.variables &&
        typeof body.variables === 'object' &&
        !Array.isArray(body.variables)
          ? (body.variables as Record<string, unknown>)
          : {}
    } catch {
      sendJson(res, 400, { error: 'Invalid JSON body' })
      return
    }
  }

  const trimmedQuery = query.trim()
  // Strict read-only guard: only allow AniList GraphQL queries, never mutations
  if (
    trimmedQuery.length < 10 ||
    trimmedQuery.length > 8000 ||
    !/^query\b/i.test(trimmedQuery) ||
    /\bmutation\b/i.test(trimmedQuery)
  ) {
    sendJson(res, 400, { error: 'Only read-only GraphQL queries are allowed' })
    return
  }

  const cacheKey = crypto
    .createHash('sha1')
    .update(`${trimmedQuery}|${JSON.stringify(variables)}`)
    .digest('hex')

  const cachedBody = getCached(cacheKey)
  if (cachedBody) {
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader(
      'Cache-Control',
      method === 'GET'
        ? 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600'
        : 'private, max-age=120',
    )
    res.setHeader('X-Anilist-Cache', 'HIT')
    res.end(cachedBody)
    return
  }

  let promise = inFlight.get(cacheKey)
  if (!promise) {
    promise = fetchAniListUpstream(trimmedQuery, variables).finally(() => {
      inFlight.delete(cacheKey)
    })
    inFlight.set(cacheKey, promise)
  }

  try {
    const upstream = await promise
    if (upstream.status === 200 && upstream.body.includes('"data"')) {
      putCached(cacheKey, upstream.body)
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader(
        'Cache-Control',
        method === 'GET'
          ? 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600'
          : 'private, max-age=120',
      )
      res.setHeader('X-Anilist-Cache', 'MISS')
      res.end(upstream.body)
      return
    }

    res.statusCode = upstream.status || 502
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(upstream.body)
  } catch {
    sendJson(res, 504, { error: 'AniList upstream timeout' })
  }
}
