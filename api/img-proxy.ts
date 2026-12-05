import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  ALLOWED_IMAGE_HOSTS,
  applySecurityHeaders,
  checkRateLimit,
  getClientIp,
} from './_lib/security.ts'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  applySecurityHeaders(res)
  if (req.method !== 'GET') {
    res.statusCode = 405
    res.end('Method not allowed')
    return
  }

  const ip = getClientIp(req)
  const rl = await checkRateLimit(`img:${ip}`, 90, 60)
  if (!rl.allowed) {
    res.statusCode = 429
    res.end('Too many requests')
    return
  }

  try {
    const parsed = new URL(req.url ?? '', 'http://localhost')
    const target = parsed.searchParams.get('url') ?? ''
    const targetUrl = new URL(target)
    if (
      targetUrl.protocol !== 'https:' ||
      targetUrl.port !== '' ||
      targetUrl.username !== '' ||
      targetUrl.password !== '' ||
      !ALLOWED_IMAGE_HOSTS.has(targetUrl.hostname)
    ) {
      res.statusCode = 400
      res.end('Disallowed image host')
      return
    }
    const upstream = await fetch(targetUrl.toString(), {
      redirect: 'error',
      signal: AbortSignal.timeout(7000),
    })
    if (!upstream.ok) {
      res.statusCode = upstream.status
      res.end('Upstream error')
      return
    }
    const contentType = upstream.headers.get('content-type') || ''
    if (!contentType.startsWith('image/')) {
      res.statusCode = 400
      res.end('Invalid content type')
      return
    }
    const contentLength = Number(upstream.headers.get('content-length') || 0)
    if (contentLength > MAX_IMAGE_BYTES) {
      res.statusCode = 413
      res.end('Image too large')
      return
    }
    const buffer = Buffer.from(await upstream.arrayBuffer())
    if (buffer.length > MAX_IMAGE_BYTES) {
      res.statusCode = 413
      res.end('Image too large')
      return
    }
    res.statusCode = 200
    res.setHeader('Content-Type', contentType)
    res.setHeader('Cache-Control', 'public, max-age=86400')
    res.end(buffer)
  } catch {
    res.statusCode = 502
    res.end('Proxy error')
  }
}
