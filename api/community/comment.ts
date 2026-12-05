import crypto from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  readCommunityStore,
  toPublicCommunitySnapshot,
  writeCommunityStore,
  type StoredComment,
} from '../_lib/communityStore.ts'
import { readJsonBody, sendJson } from '../_lib/http.ts'
import {
  ALLOWED_VIBE_TAGS,
  applySecurityHeaders,
  assertSameOrigin,
  checkRateLimit,
  getClientIp,
  resolveOrIssueVoterSession,
  sanitizePlainText,
} from '../_lib/security.ts'

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  applySecurityHeaders(res)

  if (req.method !== 'POST' && req.method !== 'DELETE') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  if (!assertSameOrigin(req)) {
    sendJson(res, 403, { error: 'Cross-origin request blocked' })
    return
  }

  const sessionHash = resolveOrIssueVoterSession(req, res)
  const ip = getClientIp(req)

  try {
    if (req.method === 'POST') {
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

      // Duplicate anti-spam check across recent comments on the same anime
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
      sendJson(res, 200, toPublicCommunitySnapshot(store, sessionHash))
      return
    }

    // DELETE: only the verified signed-cookie owner can delete their own comment!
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
    sendJson(res, 200, toPublicCommunitySnapshot(store, sessionHash))
  } catch {
    sendJson(res, 500, { error: 'Community store error' })
  }
}
