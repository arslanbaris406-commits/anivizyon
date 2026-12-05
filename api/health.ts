import type { IncomingMessage, ServerResponse } from 'node:http'
import { HAS_UPSTASH } from './_lib/communityStore.ts'
import { sendJson } from './_lib/http.ts'
import { applySecurityHeaders } from './_lib/security.ts'

export default function handler(_req: IncomingMessage, res: ServerResponse): void {
  applySecurityHeaders(res)
  sendJson(res, 200, {
    ok: true,
    platform: 'vercel',
    storage: HAS_UPSTASH ? 'upstash-redis' : 'ephemeral-tmp',
    security: 'hmac-cookie+csrf+ratelimit',
  })
}
