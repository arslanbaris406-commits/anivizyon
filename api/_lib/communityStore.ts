import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export interface StoredComment {
  id: string
  animeId: number
  author: string
  authorToken: string
  text: string
  vibe: string
  isSpoiler?: boolean
  createdAt: string
}

export interface PublicComment {
  id: string
  animeId: number
  author: string
  isMine: boolean
  text: string
  vibe: string
  isSpoiler?: boolean
  createdAt: string
}

export interface StoredPollAnime {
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

export interface CommunityStore {
  pollVoters: Record<string, string[]>
  pollCustomAnime: Record<string, StoredPollAnime>
  vibeVoters: Record<string, Record<string, string[]>>
  comments: StoredComment[]
}

export interface PublicCommunitySnapshot {
  mySessionKey: string
  storageMode: 'upstash-redis' | 'local-json' | 'ephemeral-tmp'
  pollVoters: Record<string, string[]>
  pollCustomAnime: Record<string, StoredPollAnime>
  vibeVoters: Record<string, Record<string, string[]>>
  comments: PublicComment[]
}

export const DEFAULT_STORE: CommunityStore = {
  pollVoters: {},
  pollCustomAnime: {},
  vibeVoters: {},
  comments: [],
}

const TMP_DATA_FILE = path.join(os.tmpdir(), 'anivizyon-community.json')
export const UPSTASH_URL = (
  process.env.UPSTASH_REDIS_REST_URL ||
  process.env.KV_REST_API_URL ||
  ''
).replace(/\/+$/, '')
export const UPSTASH_TOKEN =
  process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || ''
export const HAS_UPSTASH = Boolean(UPSTASH_URL && UPSTASH_TOKEN)
const UPSTASH_STORE_KEY = 'anivizyon:community:v1'

function normalizeStore(parsed: Partial<CommunityStore> | null | undefined): CommunityStore {
  return {
    pollVoters: parsed?.pollVoters ?? {},
    pollCustomAnime: parsed?.pollCustomAnime ?? {},
    vibeVoters: parsed?.vibeVoters ?? {},
    comments: Array.isArray(parsed?.comments) ? parsed.comments : DEFAULT_STORE.comments,
  }
}

function readTmpStore(): CommunityStore {
  try {
    if (!fs.existsSync(TMP_DATA_FILE)) {
      return structuredClone(DEFAULT_STORE)
    }
    const raw = fs.readFileSync(TMP_DATA_FILE, 'utf8')
    return normalizeStore(JSON.parse(raw) as Partial<CommunityStore>)
  } catch {
    return structuredClone(DEFAULT_STORE)
  }
}

function writeTmpStore(store: CommunityStore): void {
  try {
    const tmp = `${TMP_DATA_FILE}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(store), 'utf8')
    fs.renameSync(tmp, TMP_DATA_FILE)
  } catch {
    // Ignore ephemeral tmp write errors
  }
}

export async function readCommunityStore(): Promise<CommunityStore> {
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
      // Fall back to /tmp store
    }
  }
  return readTmpStore()
}

export async function writeCommunityStore(store: CommunityStore): Promise<void> {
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
      // Fall back to /tmp store
    }
  }
  writeTmpStore(store)
}

/**
 * Strips raw authorToken / internal fields before returning JSON to the client so
 * no visitor can inspect or steal another user's identity token to delete comments.
 */
export function toPublicCommunitySnapshot(
  store: CommunityStore,
  sessionHash: string,
): PublicCommunitySnapshot {
  const publicComments: PublicComment[] = store.comments.map((c) => ({
    id: c.id,
    animeId: c.animeId,
    author: c.author,
    isMine: Boolean(c.authorToken) && c.authorToken === sessionHash,
    text: c.text,
    vibe: c.vibe,
    isSpoiler: c.isSpoiler,
    createdAt: c.createdAt,
  }))

  return {
    mySessionKey: sessionHash,
    storageMode: HAS_UPSTASH ? 'upstash-redis' : 'ephemeral-tmp',
    pollVoters: store.pollVoters,
    pollCustomAnime: store.pollCustomAnime,
    vibeVoters: store.vibeVoters,
    comments: publicComments,
  }
}
