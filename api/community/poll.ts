import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  readCommunityStore,
  writeCommunityStore,
  type StoredPollAnime,
} from '../_lib/communityStore.ts'
import { readJsonBody, sendJson } from '../_lib/http.ts'

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  try {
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
  } catch {
    sendJson(res, 500, { error: 'Community store error' })
  }
}
