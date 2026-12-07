import type { AnimeItem, WatchProgressEntry } from '../types/anime'

export interface AuthUser {
  sub: string
  name: string
  email: string
  picture: string | null
}

export interface AuthMeResponse {
  configured: boolean
  user: AuthUser | null
}

export interface CloudSyncPayload {
  myList: Partial<AnimeItem>[]
  watchProgress: Record<string, WatchProgressEntry>
  updatedAt: number
}

export async function fetchAuthMe(): Promise<AuthMeResponse> {
  try {
    const res = await fetch('/api/auth/me', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return { configured: false, user: null }
    const data = (await res.json()) as Partial<AuthMeResponse>
    return {
      configured: Boolean(data.configured),
      user: data.user ?? null,
    }
  } catch {
    return { configured: false, user: null }
  }
}

export async function logoutGoogleSession(): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    })
    return res.ok
  } catch {
    return false
  }
}

export async function fetchCloudUserData(): Promise<CloudSyncPayload | null> {
  try {
    const res = await fetch('/api/user/sync', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    })
    if (!res.ok) return null
    const json = (await res.json()) as { ok?: boolean; data?: CloudSyncPayload | null }
    return json.data ?? null
  } catch {
    return null
  }
}

export async function saveCloudUserData(
  myList: AnimeItem[],
  watchProgress: Record<number, WatchProgressEntry>,
): Promise<boolean> {
  try {
    const res = await fetch('/api/user/sync', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ myList, watchProgress }),
      signal: AbortSignal.timeout(6000),
    })
    return res.ok
  } catch {
    return false
  }
}
