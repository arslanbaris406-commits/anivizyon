import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  readCommunityStore,
  writeCommunityStore,
  type StoredComment,
} from '../_lib/communityStore.ts'
import { readJsonBody, sendJson } from '../_lib/http.ts'

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    if (req.method === 'POST') {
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

    if (req.method === 'DELETE') {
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

    sendJson(res, 405, { error: 'Method not allowed' })
  } catch {
    sendJson(res, 500, { error: 'Community store error' })
  }
}
