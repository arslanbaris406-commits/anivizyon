import type { IncomingMessage, ServerResponse } from 'node:http'
import { getRequestOrigin } from './_lib/http.ts'

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  const origin = getRequestOrigin(req)
  const parsed = new URL(req.url ?? '', origin)
  const type = parsed.searchParams.get('type')

  if (type === 'robots' || parsed.pathname === '/robots.txt') {
    res.statusCode = 200
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`)
    return
  }

  const today = new Date().toISOString().slice(0, 10)
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/xml; charset=utf-8')
  res.end(
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      `  <url>\n` +
      `    <loc>${origin}/</loc>\n` +
      `    <lastmod>${today}</lastmod>\n` +
      `    <changefreq>daily</changefreq>\n` +
      `    <priority>1.0</priority>\n` +
      `  </url>\n` +
      `</urlset>\n`,
  )
}
