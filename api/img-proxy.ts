import type { IncomingMessage, ServerResponse } from 'node:http'

const ALLOWED_IMAGE_HOSTS = new Set([
  's4.anilist.co',
  's1.anilist.co',
  's2.anilist.co',
  's3.anilist.co',
])

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.method !== 'GET') {
    res.statusCode = 405
    res.end('Method not allowed')
    return
  }

  try {
    const parsed = new URL(req.url ?? '', 'http://localhost')
    const target = parsed.searchParams.get('url') ?? ''
    const targetUrl = new URL(target)
    if (targetUrl.protocol !== 'https:' || !ALLOWED_IMAGE_HOSTS.has(targetUrl.hostname)) {
      res.statusCode = 400
      res.end('Disallowed image host')
      return
    }
    const upstream = await fetch(targetUrl.toString())
    if (!upstream.ok) {
      res.statusCode = upstream.status
      res.end('Upstream error')
      return
    }
    const contentType = upstream.headers.get('content-type') || 'image/jpeg'
    const buffer = Buffer.from(await upstream.arrayBuffer())
    res.statusCode = 200
    res.setHeader('Content-Type', contentType)
    res.setHeader('Cache-Control', 'public, max-age=86400')
    res.end(buffer)
  } catch {
    res.statusCode = 502
    res.end('Proxy error')
  }
}
