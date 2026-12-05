import type { IncomingMessage, ServerResponse } from 'node:http'
import { HAS_UPSTASH } from './_lib/communityStore.ts'
import { sendJson } from './_lib/http.ts'

export default function handler(_req: IncomingMessage, res: ServerResponse): void {
  sendJson(res, 200, {
    ok: true,
    platform: 'vercel',
    storage: HAS_UPSTASH ? 'upstash-redis' : 'ephemeral-tmp',
  })
}
