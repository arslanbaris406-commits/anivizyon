import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  readCommunityStore,
  toPublicCommunitySnapshot,
  writeCommunityStore,
  type StoredPollAnime,
} from '../_lib/communityStore.ts'
import { readJsonBody, sendJson } from '../_lib/http.ts'
import {
  applySecurityHeaders,
  assertSameOrigin,
  checkRateLimit,
  getClientIp,
  resolveOrIssueVoterSession,
  sanitizeAniListImageUrl,
  sanitizePlainText,
} from '../_lib/security.ts'

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  applySecurityHeaders(res)
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  if (!assertSameOrigin(req)) {
    sendJson(res, 403, { error: 'Cross-origin request blocked' })
    return
  }

  const sessionHash = resolveOrIssueVoterSession(req, res)
  const ip = getClientIp(req)
  const rl = await checkRateLimit(`poll:${ip}:${sessionHash}`, 30, 60)
  if (!rl.allowed) {
    sendJson(res, 429, { error: 'Çok hızlı işlem yapıyorsun, lütfen biraz bekle.' })
    return
  }

  try {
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
      // Cap custom poll anime cache to 100 entries to prevent storage bloat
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
    sendJson(res, 200, toPublicCommunitySnapshot(store, sessionHash))
  } catch {
    sendJson(res, 500, { error: 'Community store error' })
  }
}
