import type { IncomingMessage, ServerResponse } from 'node:http'
import { sendJson } from './_lib/http.ts'
import {
  applySecurityHeaders,
  assertSameOrigin,
  checkRateLimit,
  getClientIp,
  getOwnerRecoveryKey,
  isFounderSession,
  resolveOrIssueVoterSession,
  setFounderCookie,
} from './_lib/security.ts'
import {
  claimFounderSlot,
  getVisitorStatsSummary,
  recordUniqueVisit,
  removeFounderFromTodayStats,
  verifyRecoveryKeyMatch,
} from './_lib/visitorStats.ts'

function renderHtmlDashboard(
  stats: Awaited<ReturnType<typeof getVisitorStatsSummary>>,
  recoveryUrl: string,
  justClaimed: boolean,
): string {
  const rows = stats.last7Days
    .map(
      (d, idx) =>
        `<tr><td>${idx === 0 ? `${d.date} (Bugün)` : idx === 1 ? `${d.date} (Dün)` : d.date}</td><td style="text-align:right;font-weight:700;color:#fbbf24;">${d.count} kişi</td></tr>`,
    )
    .join('')

  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="noindex,nofollow" />
  <title>AniVizyon — Ziyaretçi İstatistikleri</title>
  <style>
    body{margin:0;min-height:100vh;background:#000;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;padding:20px}
    .card{width:100%;max-width:460px;background:#0a0a0f;border:1px solid rgba(251,191,36,.32);border-radius:18px;padding:24px;box-shadow:0 24px 60px rgba(0,0,0,.8)}
    .badge{display:inline-block;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(16,185,129,.15);color:#6ee7b7;border:1px solid rgba(16,185,129,.35)}
    h1{margin:12px 0 4px;font-size:21px}
    .sub{margin:0 0 18px;color:#94a3b8;font-size:12px}
    .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:18px}
    .box{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.09);border-radius:12px;padding:12px;text-align:center}
    .num{font-size:24px;font-weight:800;color:#fbbf24}
    .lbl{font-size:11px;color:#94a3b8;margin-top:2px}
    table{width:100%;border-collapse:collapse;font-size:13px}
    td{padding:8px 4px;border-bottom:1px solid rgba(255,255,255,.07)}
    .note{margin-top:16px;padding:10px 12px;border-radius:10px;background:rgba(251,191,36,.08);border:1px solid rgba(251,191,36,.22);font-size:11.5px;line-height:1.45;color:#fde68a;word-break:break-all}
    a.btn{display:inline-block;margin-top:16px;padding:9px 14px;border-radius:10px;background:#fbbf24;color:#000;font-weight:700;font-size:12px;text-decoration:none}
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">Senin PC Hariç Tutuluyor &bull; F5 Sayılmaz</span>
    <h1>AniVizyon Ziyaretçileri</h1>
    <p class="sub">${justClaimed ? 'Bu tarayıcı kurucu olarak kilitlendi — ziyaretlerin sayılmayacak.' : 'Gerçek tekil giriş istatistikleri (TSİ) • Depolama: ' + stats.storage}</p>
    <div class="grid">
      <div class="box"><div class="num">${stats.todayUnique}</div><div class="lbl">Bugün</div></div>
      <div class="box"><div class="num">${stats.yesterdayUnique}</div><div class="lbl">Dün</div></div>
      <div class="box"><div class="num">${stats.totalUnique}</div><div class="lbl">Toplam Kişi</div></div>
    </div>
    <table>${rows}</table>
    <div class="note"><strong>Özel Yedek Giriş Linkin (Sadece Senin İçin — Kaydet):</strong><br/>${recoveryUrl}</div>
    <a class="btn" href="/">Siteye Dön</a>
  </div>
</body>
</html>`
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  applySecurityHeaders(res)
  const sessionHash = resolveOrIssueVoterSession(req, res)

  // POST /api/stats -> unique daily/total visit ping from site entry
  if (req.method === 'POST') {
    if (!assertSameOrigin(req)) {
      sendJson(res, 403, { error: 'Cross-origin request blocked' })
      return
    }
    const ip = getClientIp(req)
    const rl = await checkRateLimit(`visit:${ip}`, 20, 60)
    if (!rl.allowed) {
      sendJson(res, 200, { ok: true, counted: false })
      return
    }
    if (isFounderSession(req)) {
      sendJson(res, 200, { ok: true, counted: false, founder: true })
      return
    }
    const result = await recordUniqueVisit(req, sessionHash)
    sendJson(res, 200, { ok: true, counted: result.counted })
    return
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  const parsed = new URL(req.url ?? '', 'http://localhost')
  const claimParam = parsed.searchParams.get('kurucu')
  const recoveryParam = parsed.searchParams.get('anahtar') || ''
  const expectedRecovery = getOwnerRecoveryKey()

  let authorized = isFounderSession(req)
  let justClaimed = false

  if (!authorized && recoveryParam && verifyRecoveryKeyMatch(recoveryParam, expectedRecovery)) {
    setFounderCookie(req, res)
    await removeFounderFromTodayStats(req, sessionHash)
    authorized = true
  } else if (!authorized && claimParam === 'bagla') {
    const claimed = await claimFounderSlot()
    if (claimed) {
      setFounderCookie(req, res)
      await removeFounderFromTodayStats(req, sessionHash)
      authorized = true
      justClaimed = true
    }
  }

  if (!authorized) {
    res.statusCode = 403
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('Bu istatistik sayfası yalnızca site sahibine açıktır.')
    return
  }

  const stats = await getVisitorStatsSummary()
  const accept = req.headers.accept || ''
  if (accept.includes('application/json') && !accept.includes('text/html')) {
    sendJson(res, 200, stats)
    return
  }

  const protoHeader = req.headers['x-forwarded-proto']
  const proto = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : 'https'
  const host = req.headers.host || 'anivizyon.vercel.app'
  const recoveryUrl = `${proto}://${host}/api/stats?anahtar=${expectedRecovery}`

  res.statusCode = 200
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(renderHtmlDashboard(stats, recoveryUrl, justClaimed))
}
