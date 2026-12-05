import type { IncomingMessage, ServerResponse } from 'node:http'
import { readCommunityStore, toPublicCommunitySnapshot } from './_lib/communityStore.ts'
import { sendJson } from './_lib/http.ts'
import { applySecurityHeaders, resolveOrIssueVoterSession } from './_lib/security.ts'

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  applySecurityHeaders(res)
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  const sessionHash = resolveOrIssueVoterSession(req, res)
  const store = await readCommunityStore()
  sendJson(res, 200, toPublicCommunitySnapshot(store, sessionHash))
}
