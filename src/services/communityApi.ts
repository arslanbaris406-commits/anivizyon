import type { AnimeItem, CommunityComment, VibeTagId } from '../types/anime'

export interface SharedCommunitySnapshot {
  mySessionKey?: string
  storageMode?: 'upstash-redis' | 'local-json' | 'ephemeral-tmp'
  pollVoters: Record<string, string[]>
  pollCustomAnime?: Record<string, Partial<AnimeItem>>
  vibeVoters: Record<string, Partial<Record<VibeTagId, string[]>>>
  comments: CommunityComment[]
  error?: string
}

const VOTER_TOKEN_KEY = 'anivizyon_voter_token_v1'

export function getOrCreateVoterToken(): string {
  try {
    const existing = localStorage.getItem(VOTER_TOKEN_KEY)
    if (existing) return existing
    const generated =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    localStorage.setItem(VOTER_TOKEN_KEY, generated)
    return generated
  } catch {
    return `v-${Date.now()}`
  }
}

async function parseSnapshotResponse(res: Response): Promise<SharedCommunitySnapshot | null> {
  try {
    const data = (await res.json()) as SharedCommunitySnapshot
    if (!res.ok) {
      return {
        pollVoters: {},
        vibeVoters: {},
        comments: [],
        error: data?.error || 'İşlem gerçekleştirilemedi.',
      }
    }
    return data
  } catch {
    return null
  }
}

export async function fetchSharedCommunity(
  background = false,
): Promise<SharedCommunitySnapshot | null> {
  try {
    const init: RequestInit & { priority?: 'low' | 'high' | 'auto' } = {
      cache: 'no-store',
      credentials: 'same-origin',
    }
    if (background) {
      init.priority = 'low'
    }
    const res = await fetch('/api/community', init)
    if (!res.ok) return null
    return (await res.json()) as SharedCommunitySnapshot
  } catch {
    return null
  }
}

export async function toggleSharedPollVote(
  animeId: number,
  _voterId: string,
  anime?: AnimeItem,
): Promise<SharedCommunitySnapshot | null> {
  try {
    const compactAnime = anime
      ? {
          id: anime.id,
          title: anime.title,
          coverImage: anime.coverImage,
          bannerImage: anime.bannerImage,
          averageScore: anime.averageScore,
          popularity: anime.popularity,
          episodes: anime.episodes,
          duration: anime.duration,
          format: anime.format,
          status: anime.status,
          seasonYear: anime.seasonYear,
          genres: anime.genres,
          studios: anime.studios,
          isEcchi: anime.isEcchi,
        }
      : undefined
    const res = await fetch('/api/community/poll', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ animeId, anime: compactAnime }),
    })
    return await parseSnapshotResponse(res)
  } catch {
    return null
  }
}

export async function toggleSharedVibeVote(
  animeId: number,
  vibe: VibeTagId,
  _voterId: string,
): Promise<SharedCommunitySnapshot | null> {
  try {
    const res = await fetch('/api/community/vibe', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ animeId, vibe }),
    })
    return await parseSnapshotResponse(res)
  } catch {
    return null
  }
}

export async function postSharedComment(payload: {
  animeId: number
  author: string
  authorToken: string
  text: string
  vibe: VibeTagId
  isSpoiler?: boolean
  createdAt: string
}): Promise<SharedCommunitySnapshot | null> {
  try {
    const res = await fetch('/api/community/comment', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        animeId: payload.animeId,
        author: payload.author,
        text: payload.text,
        vibe: payload.vibe,
        isSpoiler: payload.isSpoiler,
        createdAt: payload.createdAt,
      }),
    })
    return await parseSnapshotResponse(res)
  } catch {
    return null
  }
}

export async function deleteSharedComment(
  commentId: string,
  _authorToken: string,
): Promise<SharedCommunitySnapshot | null> {
  try {
    const res = await fetch('/api/community/comment', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commentId }),
    })
    return await parseSnapshotResponse(res)
  } catch {
    return null
  }
}

const VISIT_DAY_KEY = 'anivizyon_visit_day_v1'

/**
 * Reports at most ONE real site visit per day per browser; F5 refreshes are ignored both locally and in Redis.
 */
export async function reportUniqueVisitOncePerDay(): Promise<void> {
  try {
    const todayTr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Istanbul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())

    if (
      sessionStorage.getItem(VISIT_DAY_KEY) === todayTr ||
      localStorage.getItem(VISIT_DAY_KEY) === todayTr
    ) {
      return
    }

    sessionStorage.setItem(VISIT_DAY_KEY, todayTr)
    localStorage.setItem(VISIT_DAY_KEY, todayTr)

    await fetch('/api/stats', {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: true,
    })
  } catch {
    // Ignore storage/network errors cleanly
  }
}
