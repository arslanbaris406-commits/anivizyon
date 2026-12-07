import type { IncomingMessage, ServerResponse } from 'node:http'

export function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const preParsed = (req as IncomingMessage & { body?: unknown }).body
  if (preParsed && typeof preParsed === 'object' && !Buffer.isBuffer(preParsed)) {
    return Promise.resolve(preParsed as Record<string, unknown>)
  }
  if (typeof preParsed === 'string') {
    try {
      return Promise.resolve(preParsed ? (JSON.parse(preParsed) as Record<string, unknown>) : {})
    } catch {
      return Promise.reject(new Error('Invalid JSON'))
    }
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    req.on('data', (chunk: Buffer) => {
      total += chunk.length
      if (total > 128 * 1024) {
        reject(new Error('Body too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text ? (JSON.parse(text) as Record<string, unknown>) : {})
      } catch {
        reject(new Error('Invalid JSON'))
      }
    })
    req.on('error', reject)
  })
}

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

export function getRequestOrigin(req: IncomingMessage): string {
  const protoHeader = req.headers['x-forwarded-proto']
  const proto = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : 'https'
  const host = req.headers.host || 'anivizyon.vercel.app'
  return `${proto}://${host}`
}
