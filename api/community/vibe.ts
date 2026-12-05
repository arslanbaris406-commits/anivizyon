import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  readCommunityStore,
  toPublicCommunitySnapshot,
  writeCommunityStore,
} from '../_lib/communityStore.ts'
import { readJsonBody, sendJson } from '../_lib/http.ts'
import {
  ALLOWED_VIBE_TAGS,
  applySecurityHeaders,
  assertSameOrigin,
  checkRateLimit,
  getClientIp,
  resolveOrIssueVoterSession,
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
  const rl = await checkRateLimit(`vibe:${ip}:${sessionHash}`, 30, 60)
  if (!rl.allowed) {
    sendJson(res, 429, { error: 'Çok hızlı işlem yapıyorsun, lütfen biraz bekle.' })
    return
  }

  try {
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
    sendJson(res, 200, toPublicCommunitySnapshot(store, sessionHash))
  } catch {
    sendJson(res, 500, { error: 'Community store error' })
  }
}
