import type { IncomingMessage, ServerResponse } from 'node:http'
import { getRequestOrigin } from './_lib/http.ts'

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  const origin = getRequestOrigin(req)
  res.statusCode = 200
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.end(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`)
}
