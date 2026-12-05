import type { IncomingMessage, ServerResponse } from 'node:http'
import { readCommunityStore } from './_lib/communityStore.ts'
import { sendJson } from './_lib/http.ts'

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }
  sendJson(res, 200, await readCommunityStore())
}
