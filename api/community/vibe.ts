import type { IncomingMessage, ServerResponse } from 'node:http'
import { readCommunityStore, writeCommunityStore } from '../_lib/communityStore.ts'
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
    const vibe = typeof body.vibe === 'string' ? body.vibe.slice(0, 24) : ''
    const voterId = typeof body.voterId === 'string' ? body.voterId.slice(0, 64) : ''
    if (!animeId || animeId === 'NaN' || !vibe || !voterId) {
      sendJson(res, 400, { error: 'Invalid vibe payload' })
      return
    }

    const store = await readCommunityStore()
    store.vibeVoters[animeId] ??= {}
    const wasOnThisVibe = (store.vibeVoters[animeId][vibe] ?? []).includes(voterId)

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
  } catch {
    sendJson(res, 500, { error: 'Community store error' })
  }
}
