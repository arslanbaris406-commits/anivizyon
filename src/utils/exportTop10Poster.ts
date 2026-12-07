import type { SiteThemeId } from '../data/themes'
import { getDisplayTitle, translateFormat, translateGenre } from '../data/turkishTaxonomy'
import type { AnimeItem, SeriesOverallStats } from '../types/anime'

interface PosterPalette {
  bgBase: string
  bgTintA: string
  bgTintB: string
  accent: string
  accentSoft: string
  cardGlass: string
  cardBorder: string
  textMain: string
  textMuted: string
  gold: string
  silver: string
  bronze: string
}

const POSTER_PALETTES: Record<SiteThemeId, PosterPalette> = {
  amoled: {
    bgBase: '#050507',
    bgTintA: 'rgba(251, 191, 36, 0.14)',
    bgTintB: 'rgba(148, 163, 184, 0.08)',
    accent: '#fbbf24',
    accentSoft: 'rgba(251, 191, 36, 0.16)',
    cardGlass: 'rgba(12, 13, 18, 0.76)',
    cardBorder: 'rgba(255, 255, 255, 0.13)',
    textMain: '#f8fafc',
    textMuted: '#94a3b8',
    gold: '#fbbf24',
    silver: '#e2e8f0',
    bronze: '#fb923c',
  },
  cinema: {
    bgBase: '#080a12',
    bgTintA: 'rgba(244, 63, 94, 0.18)',
    bgTintB: 'rgba(139, 92, 246, 0.14)',
    accent: '#f43f5e',
    accentSoft: 'rgba(244, 63, 94, 0.18)',
    cardGlass: 'rgba(14, 17, 30, 0.76)',
    cardBorder: 'rgba(255, 255, 255, 0.14)',
    textMain: '#f8fafc',
    textMuted: '#94a3b8',
    gold: '#fbbf24',
    silver: '#e2e8f0',
    bronze: '#fb923c',
  },
  cyberpunk: {
    bgBase: '#040814',
    bgTintA: 'rgba(34, 211, 238, 0.18)',
    bgTintB: 'rgba(236, 72, 153, 0.14)',
    accent: '#22d3ee',
    accentSoft: 'rgba(34, 211, 238, 0.18)',
    cardGlass: 'rgba(8, 16, 34, 0.78)',
    cardBorder: 'rgba(34, 211, 238, 0.22)',
    textMain: '#f8fafc',
    textMuted: '#94a3b8',
    gold: '#fbbf24',
    silver: '#cbd5e1',
    bronze: '#f472b6',
  },
  sakura: {
    bgBase: '#0c0713',
    bgTintA: 'rgba(244, 114, 182, 0.18)',
    bgTintB: 'rgba(192, 132, 252, 0.14)',
    accent: '#f472b6',
    accentSoft: 'rgba(244, 114, 182, 0.18)',
    cardGlass: 'rgba(22, 13, 34, 0.78)',
    cardBorder: 'rgba(244, 114, 182, 0.22)',
    textMain: '#fdf4ff',
    textMuted: '#c4b5fd',
    gold: '#fbbf24',
    silver: '#e2e8f0',
    bronze: '#fb7185',
  },
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
) {
  ctx.save()
  if (radius > 0) {
    drawRoundedRect(ctx, x, y, w, h, radius)
    ctx.clip()
  }

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight)
  const boxRatio = w / h
  let drawW = w
  let drawH = h
  let offsetX = x
  let offsetY = y

  if (imgRatio > boxRatio) {
    drawW = h * imgRatio
    offsetX = x - (drawW - w) / 2
  } else {
    drawH = w / imgRatio
    offsetY = y - (drawH - h) / 2
  }
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH)
  ctx.restore()
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/)
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate
    } else {
      if (current) {
        lines.push(current)
        if (lines.length === maxLines) {
          let last = lines[maxLines - 1]
          while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
            last = last.slice(0, -1)
          }
          lines[maxLines - 1] = `${last}…`
          return lines
        }
      }
      current = word
    }
  }
  if (current && lines.length < maxLines) {
    if (ctx.measureText(current).width > maxWidth) {
      let trimmed = current
      while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
        trimmed = trimmed.slice(0, -1)
      }
      lines.push(`${trimmed}…`)
    } else {
      lines.push(current)
    }
  }
  return lines
}

function drawAvPrismMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  palette: PosterPalette,
) {
  ctx.save()
  const grad = ctx.createLinearGradient(x, y, x + size, y + size)
  grad.addColorStop(0, palette.accent)
  grad.addColorStop(1, '#78350f')
  drawRoundedRect(ctx, x, y, size, size, size * 0.28)
  ctx.fillStyle = grad
  ctx.fill()

  ctx.strokeStyle = 'rgba(255,255,255,0.28)'
  ctx.lineWidth = 1.2
  ctx.stroke()

  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(x + size * 0.5, y + size * 0.2)
  ctx.lineTo(x + size * 0.78, y + size * 0.76)
  ctx.lineTo(x + size * 0.62, y + size * 0.76)
  ctx.lineTo(x + size * 0.5, y + size * 0.48)
  ctx.lineTo(x + size * 0.38, y + size * 0.76)
  ctx.lineTo(x + size * 0.22, y + size * 0.76)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function loadProxiedImage(url: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!url || !/^https?:\/\//.test(url)) return Promise.resolve(null)
  const proxiedUrl = `/api/img-proxy?url=${encodeURIComponent(url)}`
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    const timeout = window.setTimeout(() => resolve(null), 6500)
    img.onload = () => {
      window.clearTimeout(timeout)
      resolve(img)
    }
    img.onerror = () => {
      window.clearTimeout(timeout)
      resolve(null)
    }
    img.src = proxiedUrl
  })
}

/**
 * Generates a sleek, compact, modern Top-10 editorial PNG card:
 * - Soft atmospheric anime artwork subtly glowing through the dark glass backdrop
 * - Clean minimal header with AniVizyon prism logo + custom list title
 * - Compact Hero #1 glass card + tight 3x3 modern poster grid for #2-#10
 */
export async function exportTop10RankingPng(
  items: AnimeItem[],
  listTitle = 'Benim En İyi 10 Anime Listem',
  theme: SiteThemeId = 'amoled',
): Promise<boolean> {
  const list = items.slice(0, 10)
  if (list.length === 0) return false

  const palette = POSTER_PALETTES[theme] ?? POSTER_PALETTES.amoled
  const W = 1080
  const PAD = 42
  const CONTENT_W = W - PAD * 2

  const headerH = 102
  const heroH = 204
  const restItems = list.slice(1)
  const cols = 3
  const gridGap = 16
  const cardW = Math.floor((CONTENT_W - gridGap * (cols - 1)) / cols)
  const cardH = 264
  const gridRows = Math.ceil(restItems.length / cols)
  const gridTopGap = restItems.length > 0 ? 18 : 0
  const gridTotalH =
    gridRows > 0 ? gridRows * cardH + Math.max(0, gridRows - 1) * gridGap : 0
  const footerH = 54

  const H = PAD + headerH + heroH + gridTopGap + gridTotalH + footerH

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return false

  const [covers, heroBanner] = await Promise.all([
    Promise.all(list.map((a) => loadProxiedImage(a.coverImage))),
    loadProxiedImage(list[0]?.bannerImage || list[0]?.coverImage),
  ])

  // ── 1. Dark Base + Soft Atmospheric Anime Backdrop Watermark ───────────────
  ctx.fillStyle = palette.bgBase
  ctx.fillRect(0, 0, W, H)

  const ambientImg = heroBanner || covers[0]
  if (ambientImg) {
    ctx.save()
    ctx.globalAlpha = 0.24
    try {
      ctx.filter = 'blur(14px) saturate(1.25)'
    } catch {
      // Ignore if canvas filter unsupported
    }
    drawCoverImage(ctx, ambientImg, -30, -30, W + 60, H + 60, 0)
    ctx.restore()

    // Also blend a crisp subtle top hero art reveal so anime art is gently recognizable behind glass
    ctx.save()
    ctx.globalAlpha = 0.14
    drawCoverImage(ctx, ambientImg, 0, 0, W, Math.min(H, 680), 0)
    ctx.restore()
  }

  // Soft vertical obsidian veil so cards & text stay ultra-legible while anime stays subtly visible
  const veil = ctx.createLinearGradient(0, 0, 0, H)
  veil.addColorStop(0, 'rgba(6, 7, 12, 0.62)')
  veil.addColorStop(0.35, 'rgba(6, 7, 12, 0.74)')
  veil.addColorStop(1, 'rgba(4, 5, 9, 0.9)')
  ctx.fillStyle = veil
  ctx.fillRect(0, 0, W, H)

  const glowTop = ctx.createRadialGradient(W * 0.2, 0, 20, W * 0.2, 0, 620)
  glowTop.addColorStop(0, palette.bgTintA)
  glowTop.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glowTop
  ctx.fillRect(0, 0, W, 620)

  const glowBottom = ctx.createRadialGradient(W * 0.85, H, 20, W * 0.85, H, 540)
  glowBottom.addColorStop(0, palette.bgTintB)
  glowBottom.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glowBottom
  ctx.fillRect(0, Math.max(0, H - 540), W, 540)

  // ── 2. Sleek Compact Modern Header ─────────────────────────────────────────
  const dateStr = new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date())

  const headerY = PAD
  drawAvPrismMark(ctx, PAD, headerY + 4, 34, palette)

  ctx.font = '800 13px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.accent
  ctx.textBaseline = 'middle'
  ctx.fillText('ANİVİZYON', PAD + 44, headerY + 14)

  ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillStyle = palette.textMuted
  ctx.fillText(`KİŞİSEL TOP ${list.length}  •  ${dateStr.toUpperCase()}`, PAD + 44, headerY + 31)

  const cleanTitle = listTitle.trim() || `Benim En İyi ${list.length} Anime Listem`
  ctx.font = '800 32px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.textMain
  ctx.textBaseline = 'alphabetic'
  const headerLines = wrapTextLines(ctx, cleanTitle, CONTENT_W - 180, 1)
  ctx.fillText(headerLines[0] ?? cleanTitle, PAD, headerY + 84)

  // Right Minimal Pill Badge
  const pillText = `TOP ${list.length}`
  ctx.font = '800 13px "Outfit", system-ui, sans-serif'
  const pillW = ctx.measureText(pillText).width + 28
  const pillX = W - PAD - pillW
  const pillY = headerY + 54
  drawRoundedRect(ctx, pillX, pillY, pillW, 32, 999)
  ctx.fillStyle = palette.accentSoft
  ctx.fill()
  ctx.strokeStyle = palette.accent
  ctx.lineWidth = 1.1
  ctx.stroke()
  ctx.fillStyle = palette.accent
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(pillText, pillX + pillW / 2, pillY + 16.5)
  ctx.textAlign = 'left'

  // ── 3. Compact Hero #1 Glass Spotlight Card ────────────────────────────────
  const heroY = PAD + headerH
  const heroAnime = list[0]
  if (heroAnime) {
    const heroTitle = getDisplayTitle(heroAnime)

    ctx.save()
    drawRoundedRect(ctx, PAD, heroY, CONTENT_W, heroH, 20)
    ctx.fillStyle = palette.cardGlass
    ctx.fill()
    ctx.clip()

    if (heroBanner) {
      ctx.globalAlpha = 0.28
      drawCoverImage(ctx, heroBanner, PAD, heroY, CONTENT_W, heroH, 20)
      ctx.globalAlpha = 1
    }

    const heroShade = ctx.createLinearGradient(PAD, heroY, PAD + CONTENT_W, heroY)
    heroShade.addColorStop(0, 'rgba(8, 9, 14, 0.92)')
    heroShade.addColorStop(0.6, 'rgba(8, 9, 14, 0.72)')
    heroShade.addColorStop(1, 'rgba(8, 9, 14, 0.35)')
    ctx.fillStyle = heroShade
    ctx.fillRect(PAD, heroY, CONTENT_W, heroH)

    // Subtle left vertical gold accent bar
    ctx.fillStyle = palette.gold
    ctx.fillRect(PAD, heroY, 4, heroH)
    ctx.restore()

    drawRoundedRect(ctx, PAD, heroY, CONTENT_W, heroH, 20)
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)'
    ctx.lineWidth = 1.4
    ctx.stroke()

    const pX = PAD + 20
    const pY = heroY + 18
    const pW = 122
    const pH = heroH - 36
    if (covers[0]) {
      drawCoverImage(ctx, covers[0], pX, pY, pW, pH, 14)
    } else {
      drawRoundedRect(ctx, pX, pY, pW, pH, 14)
      ctx.fillStyle = '#181c2b'
      ctx.fill()
    }
    drawRoundedRect(ctx, pX, pY, pW, pH, 14)
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'
    ctx.lineWidth = 1
    ctx.stroke()

    const infoX = pX + pW + 24
    const infoW = CONTENT_W - (pW + 64)

    // #01 Badge + Score
    drawRoundedRect(ctx, infoX, pY + 2, 118, 26, 999)
    ctx.fillStyle = palette.gold
    ctx.fill()
    ctx.font = '900 11.5px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = '#09090b'
    ctx.textBaseline = 'middle'
    ctx.fillText('★  #01 ZİRVE', infoX + 14, pY + 15.5)

    if (heroAnime.averageScore) {
      drawRoundedRect(ctx, infoX + 128, pY + 2, 74, 26, 999)
      ctx.fillStyle = 'rgba(0,0,0,0.62)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(251,191,36,0.4)'
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.font = '800 12px "Outfit", system-ui, sans-serif'
      ctx.fillStyle = palette.gold
      ctx.textAlign = 'center'
      ctx.fillText(`%${heroAnime.averageScore}`, infoX + 128 + 37, pY + 15.5)
      ctx.textAlign = 'left'
    }

    ctx.font = '800 30px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = palette.textMain
    ctx.textBaseline = 'alphabetic'
    const heroLines = wrapTextLines(ctx, heroTitle, infoW - 12, 2)
    heroLines.forEach((line, idx) => {
      ctx.fillText(line, infoX, pY + 68 + idx * 36)
    })

    const subY = pY + 68 + heroLines.length * 36 - 4
    ctx.font = '600 13.5px "Plus Jakarta Sans", system-ui, sans-serif'
    ctx.fillStyle = palette.textMuted
    const heroMeta = [
      heroAnime.studios[0] || null,
      heroAnime.seasonYear ? String(heroAnime.seasonYear) : null,
      heroAnime.episodes ? `${heroAnime.episodes} Böl` : null,
      ...heroAnime.genres.slice(0, 2).map(translateGenre),
    ]
      .filter(Boolean)
      .join('  •  ')
    ctx.fillText(heroMeta, infoX, Math.min(subY + 12, pY + pH - 6))
  }

  // ── 4. Compact 3x3 Modern Poster Grid (#02 – #10) ──────────────────────────
  if (restItems.length > 0) {
    const gridStartY = heroY + heroH + gridTopGap

    restItems.forEach((anime, idx) => {
      const rank = idx + 2
      const row = Math.floor(idx / cols)
      const col = idx % cols
      const cx = PAD + col * (cardW + gridGap)
      const cy = gridStartY + row * (cardH + gridGap)
      const img = covers[rank - 1]
      const title = getDisplayTitle(anime)

      // Full-bleed crisp poster card
      if (img) {
        drawCoverImage(ctx, img, cx, cy, cardW, cardH, 16)
      } else {
        drawRoundedRect(ctx, cx, cy, cardW, cardH, 16)
        ctx.fillStyle = '#141824'
        ctx.fill()
      }

      // Clean top/bottom readability gradients
      ctx.save()
      drawRoundedRect(ctx, cx, cy, cardW, cardH, 16)
      ctx.clip()

      const bottomGrad = ctx.createLinearGradient(cx, cy + cardH * 0.36, cx, cy + cardH)
      bottomGrad.addColorStop(0, 'rgba(5, 6, 10, 0)')
      bottomGrad.addColorStop(0.55, 'rgba(5, 6, 10, 0.78)')
      bottomGrad.addColorStop(1, 'rgba(4, 5, 9, 0.96)')
      ctx.fillStyle = bottomGrad
      ctx.fillRect(cx, cy + cardH * 0.36, cardW, cardH * 0.64)
      ctx.restore()

      drawRoundedRect(ctx, cx, cy, cardW, cardH, 16)
      ctx.strokeStyle = palette.cardBorder
      ctx.lineWidth = 1.1
      ctx.stroke()

      // Top-left sleek rank badge
      const rankBadgeBg =
        rank === 2
          ? palette.silver
          : rank === 3
            ? palette.bronze
            : 'rgba(8, 10, 16, 0.84)'
      const rankBadgeText = rank <= 3 ? '#09090b' : '#f8fafc'

      drawRoundedRect(ctx, cx + 10, cy + 10, 44, 24, 999)
      ctx.fillStyle = rankBadgeBg
      ctx.fill()
      if (rank > 3) {
        ctx.strokeStyle = 'rgba(255,255,255,0.2)'
        ctx.lineWidth = 1
        ctx.stroke()
      }
      ctx.font = '800 12px "Outfit", system-ui, sans-serif'
      ctx.fillStyle = rankBadgeText
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(`#${String(rank).padStart(2, '0')}`, cx + 32, cy + 22.5)
      ctx.textAlign = 'left'

      // Top-right score pill
      if (anime.averageScore) {
        const sTxt = `%${anime.averageScore}`
        drawRoundedRect(ctx, cx + cardW - 58, cy + 10, 48, 24, 999)
        ctx.fillStyle = 'rgba(8, 10, 16, 0.82)'
        ctx.fill()
        ctx.strokeStyle = 'rgba(255,255,255,0.16)'
        ctx.lineWidth = 1
        ctx.stroke()
        ctx.font = '800 11.5px "Outfit", system-ui, sans-serif'
        ctx.fillStyle = palette.gold
        ctx.textAlign = 'center'
        ctx.fillText(sTxt, cx + cardW - 34, cy + 22.5)
        ctx.textAlign = 'left'
      }

      // Bottom title + compact 1-line subtitle
      ctx.font = '800 17px "Outfit", system-ui, sans-serif'
      ctx.fillStyle = palette.textMain
      ctx.textBaseline = 'alphabetic'
      const lines = wrapTextLines(ctx, title, cardW - 24, 2)
      const baseTitleY = cy + cardH - 30 - (lines.length - 1) * 20
      lines.forEach((line, lIdx) => {
        ctx.fillText(line, cx + 12, baseTitleY + lIdx * 20)
      })

      ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif'
      ctx.fillStyle = palette.textMuted
      const sub = [
        anime.genres[0] ? translateGenre(anime.genres[0]) : null,
        anime.seasonYear ? String(anime.seasonYear) : null,
      ]
        .filter(Boolean)
        .join('  •  ')
      ctx.fillText(sub, cx + 12, cy + cardH - 11)
    })
  }

  // ── 5. Ultra-Clean Footer ──────────────────────────────────────────────────
  ctx.font = '700 11.5px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.textMuted
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(`anivizyon.vercel.app   •   ${dateStr}`, W / 2, H - 24)
  ctx.textAlign = 'left'

  return downloadCanvasPng(canvas, cleanTitle || 'anivizyon-top10')
}

function downloadCanvasPng(
  canvas: HTMLCanvasElement,
  fileNameBase: string,
): Promise<boolean> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(false)
        return
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      const slug = fileNameBase
        .toLowerCase()
        .replace(/[^a-z0-9çğıöşü]+/gi, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 42)
      a.href = url
      a.download = `${slug || 'anivizyon'}.png`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 4000)
      resolve(true)
    }, 'image/png')
  })
}

function drawAmbientBackdrop(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  palette: PosterPalette,
  ambientImg: HTMLImageElement | null,
) {
  ctx.fillStyle = palette.bgBase
  ctx.fillRect(0, 0, W, H)

  if (ambientImg) {
    ctx.save()
    ctx.globalAlpha = 0.22
    drawCoverImage(ctx, ambientImg, 0, 0, W, H, 0)
    ctx.restore()

    const scrim = ctx.createLinearGradient(0, 0, 0, H)
    scrim.addColorStop(0, 'rgba(5, 6, 12, 0.78)')
    scrim.addColorStop(0.5, 'rgba(5, 6, 12, 0.90)')
    scrim.addColorStop(1, 'rgba(5, 6, 12, 0.96)')
    ctx.fillStyle = scrim
    ctx.fillRect(0, 0, W, H)
  }

  const glowA = ctx.createRadialGradient(W * 0.14, H * 0.08, 20, W * 0.14, H * 0.08, W * 0.65)
  glowA.addColorStop(0, palette.bgTintA)
  glowA.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glowA
  ctx.fillRect(0, 0, W, H)

  const glowB = ctx.createRadialGradient(W * 0.88, H * 0.88, 20, W * 0.88, H * 0.88, W * 0.6)
  glowB.addColorStop(0, palette.bgTintB)
  glowB.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glowB
  ctx.fillRect(0, 0, W, H)
}

/**
 * Generates a crisp 3x3 Anime Collage PNG (1080x1260) — classic community 3x3 format.
 */
export async function export3x3CollagePng(
  items: AnimeItem[],
  listTitle = '3×3 Favori Anime Kolajım',
  theme: SiteThemeId = 'amoled',
): Promise<boolean> {
  const list = items.slice(0, 9)
  if (list.length === 0) return false

  const palette = POSTER_PALETTES[theme] ?? POSTER_PALETTES.amoled
  const W = 1080
  const PAD = 42
  const CONTENT_W = W - PAD * 2
  const headerH = 102
  const gap = 15
  const tileSize = Math.floor((CONTENT_W - gap * 2) / 3) // 322px square tiles
  const gridH = tileSize * 3 + gap * 2
  const footerH = 66
  const H = PAD + headerH + gridH + footerH

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return false

  const [covers, ambientBanner] = await Promise.all([
    Promise.all(list.map((a) => loadProxiedImage(a.coverImage))),
    loadProxiedImage(list[0]?.bannerImage || list[0]?.coverImage),
  ])

  drawAmbientBackdrop(ctx, W, H, palette, ambientBanner || covers[0])

  const dateStr = new Date().toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

  // Header
  drawAvPrismMark(ctx, PAD, PAD + 6, 46, palette)
  ctx.font = '800 12px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.accent
  ctx.textBaseline = 'top'
  ctx.fillText('ANİVİZYON  •  3×3 KOLAJ', PAD + 60, PAD + 8)

  const cleanTitle = (listTitle.trim() || '3×3 Favori Anime Kolajım').slice(0, 44)
  ctx.font = '800 30px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.textMain
  ctx.fillText(cleanTitle, PAD + 60, PAD + 28, CONTENT_W - 140)

  // Subtle count chip on right
  drawRoundedRect(ctx, W - PAD - 78, PAD + 14, 78, 30, 999)
  ctx.fillStyle = palette.accentSoft
  ctx.fill()
  ctx.strokeStyle = palette.cardBorder
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.font = '800 12px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.textMain
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(`${list.length} / 9`, W - PAD - 39, PAD + 29)
  ctx.textAlign = 'left'

  // 3x3 Square Poster Grid
  const gridY = PAD + headerH
  for (let idx = 0; idx < 9; idx++) {
    const col = idx % 3
    const row = Math.floor(idx / 3)
    const tx = PAD + col * (tileSize + gap)
    const ty = gridY + row * (tileSize + gap)
    const anime = list[idx]
    const img = covers[idx]

    if (!anime) {
      drawRoundedRect(ctx, tx, ty, tileSize, tileSize, 16)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'
      ctx.lineWidth = 1.2
      ctx.stroke()
      ctx.font = '700 18px "Outfit", system-ui, sans-serif'
      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(`#${idx + 1}`, tx + tileSize / 2, ty + tileSize / 2)
      ctx.textAlign = 'left'
      continue
    }

    const title = getDisplayTitle(anime)
    if (img) {
      drawCoverImage(ctx, img, tx, ty, tileSize, tileSize, 16)
    } else {
      drawRoundedRect(ctx, tx, ty, tileSize, tileSize, 16)
      ctx.fillStyle = '#121524'
      ctx.fill()
    }

    // Clean bottom readability scrim
    ctx.save()
    drawRoundedRect(ctx, tx, ty, tileSize, tileSize, 16)
    ctx.clip()
    const scrim = ctx.createLinearGradient(0, ty + tileSize * 0.56, 0, ty + tileSize)
    scrim.addColorStop(0, 'rgba(6, 8, 14, 0)')
    scrim.addColorStop(0.65, 'rgba(6, 8, 14, 0.72)')
    scrim.addColorStop(1, 'rgba(6, 8, 14, 0.94)')
    ctx.fillStyle = scrim
    ctx.fillRect(tx, ty + tileSize * 0.54, tileSize, tileSize * 0.46)
    ctx.restore()

    // Crisp hairline border
    drawRoundedRect(ctx, tx, ty, tileSize, tileSize, 16)
    ctx.strokeStyle = palette.cardBorder
    ctx.lineWidth = 1.2
    ctx.stroke()

    // Subtle title at bottom of square
    ctx.font = '800 17px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = palette.textMain
    ctx.textBaseline = 'alphabetic'
    const lines = wrapTextLines(ctx, title, tileSize - 26, 2)
    const baseTitleY = ty + tileSize - 16 - (lines.length - 1) * 20
    lines.forEach((line, lIdx) => {
      ctx.fillText(line, tx + 13, baseTitleY + lIdx * 20)
    })
  }

  // Footer
  ctx.font = '700 12px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.textMuted
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(`anivizyon.vercel.app   •   ${dateStr}`, W / 2, H - 30)
  ctx.textAlign = 'left'

  return downloadCanvasPng(canvas, `${cleanTitle}-3x3`)
}

/**
 * Generates a 9:16 vertical Story PNG (1080x1920) with Instagram/WhatsApp safe margins.
 */
export async function exportStoryTop10Png(
  items: AnimeItem[],
  listTitle = 'En İyi 10 Anime Listem',
  theme: SiteThemeId = 'amoled',
): Promise<boolean> {
  const list = items.slice(0, 10)
  if (list.length === 0) return false

  const palette = POSTER_PALETTES[theme] ?? POSTER_PALETTES.amoled
  const W = 1080
  const H = 1920
  const PAD = 42
  const CONTENT_W = W - PAD * 2

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return false

  const [covers, heroBanner] = await Promise.all([
    Promise.all(list.map((a) => loadProxiedImage(a.coverImage))),
    loadProxiedImage(list[0]?.bannerImage || list[0]?.coverImage),
  ])

  drawAmbientBackdrop(ctx, W, H, palette, heroBanner || covers[0])

  const dateStr = new Date().toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

  // Safe-zone Header (y = 86 so top Story bar never overlaps)
  const headerY = 86
  drawAvPrismMark(ctx, PAD, headerY + 4, 48, palette)
  ctx.font = '800 12px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.accent
  ctx.textBaseline = 'top'
  ctx.fillText(`ANİVİZYON  •  TOP ${list.length} STORY`, PAD + 62, headerY + 6)

  const cleanTitle = (listTitle.trim() || 'En İyi 10 Anime Listem').slice(0, 38)
  ctx.font = '800 32px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.textMain
  ctx.fillText(cleanTitle, PAD + 62, headerY + 26, CONTENT_W - 70)

  // Hero #1 Card
  const heroY = headerY + 96
  const heroH = 250
  const first = list[0]
  const firstTitle = getDisplayTitle(first)

  drawRoundedRect(ctx, PAD, heroY, CONTENT_W, heroH, 22)
  ctx.fillStyle = palette.cardGlass
  ctx.fill()
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.36)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  if (heroBanner) {
    ctx.save()
    drawRoundedRect(ctx, PAD, heroY, CONTENT_W, heroH, 22)
    ctx.clip()
    ctx.globalAlpha = 0.28
    drawCoverImage(ctx, heroBanner, PAD, heroY, CONTENT_W, heroH, 0)
    const bannerFade = ctx.createLinearGradient(PAD, heroY, PAD + CONTENT_W, heroY)
    bannerFade.addColorStop(0, 'rgba(6, 8, 15, 0.92)')
    bannerFade.addColorStop(0.55, 'rgba(6, 8, 15, 0.72)')
    bannerFade.addColorStop(1, 'rgba(6, 8, 15, 0.35)')
    ctx.globalAlpha = 1
    ctx.fillStyle = bannerFade
    ctx.fillRect(PAD, heroY, CONTENT_W, heroH)
    ctx.restore()
  }

  const hCoverW = 152
  const hCoverH = 214
  const hCoverX = PAD + 18
  const hCoverY = heroY + 18
  if (covers[0]) {
    drawCoverImage(ctx, covers[0], hCoverX, hCoverY, hCoverW, hCoverH, 14)
  } else {
    drawRoundedRect(ctx, hCoverX, hCoverY, hCoverW, hCoverH, 14)
    ctx.fillStyle = '#141724'
    ctx.fill()
  }

  const hx = hCoverX + hCoverW + 24
  const hMaxW = CONTENT_W - hCoverW - 60

  drawRoundedRect(ctx, hx, heroY + 24, 92, 30, 999)
  ctx.fillStyle = palette.gold
  ctx.fill()
  ctx.font = '800 13px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = '#09090b'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('#01 ZİRVE', hx + 46, heroY + 39)
  ctx.textAlign = 'left'

  if (first.averageScore) {
    ctx.font = '800 16px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = palette.gold
    ctx.fillText(`★ %${first.averageScore}`, hx + 106, heroY + 39)
  }

  ctx.font = '800 32px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.textMain
  ctx.textBaseline = 'top'
  const heroLines = wrapTextLines(ctx, firstTitle, hMaxW, 2)
  heroLines.forEach((line, idx) => {
    ctx.fillText(line, hx, heroY + 68 + idx * 38)
  })

  const heroMeta = [
    first.studios[0] || null,
    first.seasonYear ? String(first.seasonYear) : null,
    first.episodes ? `${first.episodes} Bölüm` : null,
  ]
    .filter(Boolean)
    .join('  •  ')
  ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillStyle = palette.textMuted
  ctx.fillText(heroMeta, hx, heroY + 158, hMaxW)

  const heroGenres = first.genres.slice(0, 3).map(translateGenre).join('  •  ')
  if (heroGenres) {
    ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif'
    ctx.fillStyle = palette.accent
    ctx.fillText(heroGenres, hx, heroY + 190, hMaxW)
  }

  // 3x3 Vertical Poster Grid for #2-#10
  const rest = list.slice(1)
  const gridY = heroY + heroH + 22
  const gap = 18
  const cols = 3
  const cardW = Math.floor((CONTENT_W - gap * (cols - 1)) / cols) // 320px
  const cardH = 412 // clean vertical anime poster ratio!

  rest.forEach((anime, idx) => {
    const rank = idx + 2
    const col = idx % cols
    const row = Math.floor(idx / cols)
    const cx = PAD + col * (cardW + gap)
    const cy = gridY + row * (cardH + gap)
    const img = covers[idx + 1]
    const title = getDisplayTitle(anime)

    if (img) {
      drawCoverImage(ctx, img, cx, cy, cardW, cardH, 16)
    } else {
      drawRoundedRect(ctx, cx, cy, cardW, cardH, 16)
      ctx.fillStyle = '#121524'
      ctx.fill()
    }

    ctx.save()
    drawRoundedRect(ctx, cx, cy, cardW, cardH, 16)
    ctx.clip()
    const grad = ctx.createLinearGradient(0, cy + cardH * 0.56, 0, cy + cardH)
    grad.addColorStop(0, 'rgba(6, 8, 14, 0)')
    grad.addColorStop(0.6, 'rgba(6, 8, 14, 0.72)')
    grad.addColorStop(1, 'rgba(6, 8, 14, 0.95)')
    ctx.fillStyle = grad
    ctx.fillRect(cx, cy + cardH * 0.54, cardW, cardH * 0.46)
    ctx.restore()

    drawRoundedRect(ctx, cx, cy, cardW, cardH, 16)
    ctx.strokeStyle =
      rank === 2
        ? 'rgba(226, 232, 240, 0.34)'
        : rank === 3
          ? 'rgba(251, 146, 60, 0.38)'
          : palette.cardBorder
    ctx.lineWidth = 1.25
    ctx.stroke()

    const badgeBg =
      rank === 2 ? palette.silver : rank === 3 ? palette.bronze : 'rgba(8, 10, 16, 0.84)'
    const badgeText = rank <= 3 ? '#09090b' : '#f8fafc'

    drawRoundedRect(ctx, cx + 10, cy + 10, 46, 26, 999)
    ctx.fillStyle = badgeBg
    ctx.fill()
    ctx.font = '800 12.5px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = badgeText
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(`#${String(rank).padStart(2, '0')}`, cx + 33, cy + 23)
    ctx.textAlign = 'left'

    if (anime.averageScore) {
      drawRoundedRect(ctx, cx + cardW - 58, cy + 10, 48, 26, 999)
      ctx.fillStyle = 'rgba(8, 10, 16, 0.82)'
      ctx.fill()
      ctx.font = '800 12px "Outfit", system-ui, sans-serif'
      ctx.fillStyle = palette.gold
      ctx.textAlign = 'center'
      ctx.fillText(`%${anime.averageScore}`, cx + cardW - 34, cy + 23)
      ctx.textAlign = 'left'
    }

    ctx.font = '800 17px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = palette.textMain
    ctx.textBaseline = 'alphabetic'
    const lines = wrapTextLines(ctx, title, cardW - 24, 2)
    const baseTitleY = cy + cardH - 32 - (lines.length - 1) * 20
    lines.forEach((line, lIdx) => {
      ctx.fillText(line, cx + 12, baseTitleY + lIdx * 20)
    })

    ctx.font = '600 11.5px "Plus Jakarta Sans", system-ui, sans-serif'
    ctx.fillStyle = palette.textMuted
    const sub = [
      anime.genres[0] ? translateGenre(anime.genres[0]) : null,
      anime.seasonYear ? String(anime.seasonYear) : null,
    ]
      .filter(Boolean)
      .join('  •  ')
    ctx.fillText(sub, cx + 12, cy + cardH - 12)
  })

  // Safe-zone Footer (above Instagram bottom reply bar)
  ctx.font = '700 14px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.textMuted
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(`anivizyon.vercel.app   •   ${dateStr}`, W / 2, H - 108)
  ctx.textAlign = 'left'

  return downloadCanvasPng(canvas, `${cleanTitle}-story-9x16`)
}

/**
 * Generates a clean 1200x920 Side-by-Side Anime Comparison Card PNG.
 */
export async function exportCompareCardPng(
  left: AnimeItem,
  right: AnimeItem,
  leftStats: SeriesOverallStats,
  rightStats: SeriesOverallStats,
  theme: SiteThemeId = 'amoled',
): Promise<boolean> {
  const palette = POSTER_PALETTES[theme] ?? POSTER_PALETTES.amoled
  const W = 1200
  const H = 920
  const PAD = 44
  const CONTENT_W = W - PAD * 2

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return false

  const [leftCover, rightCover] = await Promise.all([
    loadProxiedImage(left.coverImage),
    loadProxiedImage(right.coverImage),
  ])

  // Split atmospheric dark backdrop
  ctx.fillStyle = palette.bgBase
  ctx.fillRect(0, 0, W, H)

  if (leftCover) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, W / 2, H)
    ctx.clip()
    ctx.globalAlpha = 0.16
    drawCoverImage(ctx, leftCover, 0, 0, W / 2, H, 0)
    ctx.restore()
  }
  if (rightCover) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(W / 2, 0, W / 2, H)
    ctx.clip()
    ctx.globalAlpha = 0.16
    drawCoverImage(ctx, rightCover, W / 2, 0, W / 2, H, 0)
    ctx.restore()
  }

  const scrim = ctx.createLinearGradient(0, 0, 0, H)
  scrim.addColorStop(0, 'rgba(6, 8, 16, 0.80)')
  scrim.addColorStop(0.5, 'rgba(6, 8, 16, 0.90)')
  scrim.addColorStop(1, 'rgba(6, 8, 16, 0.97)')
  ctx.fillStyle = scrim
  ctx.fillRect(0, 0, W, H)

  // Subtle rose (left) & sky (right) radial glows
  const glowL = ctx.createRadialGradient(W * 0.18, 140, 20, W * 0.18, 140, 520)
  glowL.addColorStop(0, 'rgba(244, 63, 94, 0.16)')
  glowL.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glowL
  ctx.fillRect(0, 0, W, H)

  const glowR = ctx.createRadialGradient(W * 0.82, 140, 20, W * 0.82, 140, 520)
  glowR.addColorStop(0, 'rgba(56, 189, 248, 0.16)')
  glowR.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glowR
  ctx.fillRect(0, 0, W, H)

  const leftTitle = getDisplayTitle(left)
  const rightTitle = getDisplayTitle(right)
  const dateStr = new Date().toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

  // Header
  drawAvPrismMark(ctx, PAD, PAD, 44, palette)
  ctx.font = '800 11.5px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.accent
  ctx.textBaseline = 'top'
  ctx.fillText('ANİVİZYON  •  YAN YANA KIYASLAMA', PAD + 58, PAD + 3)

  ctx.font = '800 24px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.textMain
  ctx.fillText(`${leftTitle}  vs  ${rightTitle}`, PAD + 58, PAD + 22, CONTENT_W - 70)

  // Side-by-Side Header Cards
  const cardsY = PAD + 76
  const cardH = 196
  const cardGap = 48
  const cardW = Math.floor((CONTENT_W - cardGap) / 2)

  const drawSideCard = (
    x: number,
    anime: AnimeItem,
    title: string,
    stats: SeriesOverallStats,
    cover: HTMLImageElement | null,
    accentHex: string,
    alignRight: boolean,
  ) => {
    drawRoundedRect(ctx, x, cardsY, cardW, cardH, 20)
    ctx.fillStyle = palette.cardGlass
    ctx.fill()
    ctx.strokeStyle = palette.cardBorder
    ctx.lineWidth = 1.2
    ctx.stroke()

    const cW = 118
    const cH = 164
    const cX = alignRight ? x + cardW - cW - 16 : x + 16
    const cY = cardsY + 16

    if (cover) {
      drawCoverImage(ctx, cover, cX, cY, cW, cH, 12)
    } else {
      drawRoundedRect(ctx, cX, cY, cW, cH, 12)
      ctx.fillStyle = '#15192a'
      ctx.fill()
    }

    const textMaxW = cardW - cW - 52
    const tx = alignRight ? x + cardW - cW - 34 : x + cW + 34
    ctx.textAlign = alignRight ? 'right' : 'left'

    ctx.font = '700 12px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = accentHex
    ctx.textBaseline = 'top'
    ctx.fillText(stats.yearRange, tx, cardsY + 24)

    ctx.font = '800 24px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = palette.textMain
    const lines = wrapTextLines(ctx, title, textMaxW, 2)
    lines.forEach((line, idx) => {
      ctx.fillText(line, tx, cardsY + 46 + idx * 30)
    })

    ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif'
    ctx.fillStyle = palette.textMuted
    const studioLine = `${anime.studios[0] ?? translateFormat(anime.format)} • ${stats.seasonCount} Sezon`
    ctx.fillText(studioLine, tx, cardsY + 118, textMaxW)

    if (stats.averageScore) {
      ctx.font = '800 16px "Outfit", system-ui, sans-serif'
      ctx.fillStyle = palette.gold
      const scoreText = stats.malStats?.score
        ? `★ %${stats.averageScore}  •  MAL ${stats.malStats.score.toFixed(2)}`
        : `★ %${stats.averageScore}`
      ctx.fillText(scoreText, tx, cardsY + 150, textMaxW)
    }

    ctx.textAlign = 'left'
  }

  drawSideCard(PAD, left, leftTitle, leftStats, leftCover, '#fb7185', false)
  drawSideCard(
    PAD + cardW + cardGap,
    right,
    rightTitle,
    rightStats,
    rightCover,
    '#38bdf8',
    true,
  )

  // Center VS pill
  const vsX = W / 2
  const vsY = cardsY + cardH / 2
  ctx.beginPath()
  ctx.arc(vsX, vsY, 26, 0, Math.PI * 2)
  ctx.fillStyle = '#0e1222'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.font = '800 15px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.textMain
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('VS', vsX, vsY + 1)
  ctx.textAlign = 'left'

  // Comparison Stat Rows Panel
  const panelY = cardsY + cardH + 24
  const panelH = 446
  drawRoundedRect(ctx, PAD, panelY, CONTENT_W, panelH, 22)
  ctx.fillStyle = 'rgba(12, 15, 28, 0.86)'
  ctx.fill()
  ctx.strokeStyle = palette.cardBorder
  ctx.lineWidth = 1.2
  ctx.stroke()

  const leftScore = leftStats.averageScore ?? 0
  const rightScore = rightStats.averageScore ?? 0
  const leftMal = leftStats.malStats
  const rightMal = rightStats.malStats
  const bothMal = Boolean(leftMal?.members && rightMal?.members)
  const leftViewers = bothMal
    ? (leftMal?.members ?? 0)
    : (leftMal?.members ?? leftStats.peakPopularity)
  const rightViewers = bothMal
    ? (rightMal?.members ?? 0)
    : (rightMal?.members ?? rightStats.peakPopularity)
  const leftFav = leftMal?.favorites ?? left.favourites ?? 0
  const rightFav = rightMal?.favorites ?? right.favourites ?? 0
  const leftEps = leftStats.totalEpisodes ?? 0
  const rightEps = rightStats.totalEpisodes ?? 0

  const rows = [
    {
      label: 'ORTALAMA PUAN',
      leftVal: leftScore ? `%${leftScore}` : '—',
      rightVal: rightScore ? `%${rightScore}` : '—',
      leftNum: leftScore,
      rightNum: rightScore,
    },
    {
      label: leftMal?.members || rightMal?.members ? 'MAL LİSTE ÜYESİ' : 'ANİLİST LİSTE ÜYESİ',
      leftVal: leftViewers > 0 ? leftViewers.toLocaleString('tr-TR') : '—',
      rightVal: rightViewers > 0 ? rightViewers.toLocaleString('tr-TR') : '—',
      leftNum: leftViewers,
      rightNum: rightViewers,
    },
    {
      label: leftMal?.favorites || rightMal?.favorites ? 'FAVORİ (MAL)' : 'FAVORİ SAYISI',
      leftVal: leftFav > 0 ? leftFav.toLocaleString('tr-TR') : '—',
      rightVal: rightFav > 0 ? rightFav.toLocaleString('tr-TR') : '—',
      leftNum: leftFav,
      rightNum: rightFav,
    },
    {
      label: 'ANA SERİ & BÖLÜM',
      leftVal: leftEps
        ? `${leftEps.toLocaleString('tr-TR')}${leftStats.hasUnknownSeasonEpisodes ? '+' : ''} Bölüm (${leftStats.seasonCount} Sezon)`
        : 'Devam Ediyor',
      rightVal: rightEps
        ? `${rightEps.toLocaleString('tr-TR')}${rightStats.hasUnknownSeasonEpisodes ? '+' : ''} Bölüm (${rightStats.seasonCount} Sezon)`
        : 'Devam Ediyor',
      leftNum: leftEps,
      rightNum: rightEps,
    },
  ]

  const innerX = PAD + 34
  const innerW = CONTENT_W - 68
  const rowStep = 94

  rows.forEach((row, idx) => {
    const ry = panelY + 30 + idx * rowStep
    const maxVal = Math.max(1, row.leftNum, row.rightNum)
    const leftPct = Math.max(0.05, row.leftNum / maxVal)
    const rightPct = Math.max(0.05, row.rightNum / maxVal)
    const leftLeads = row.leftNum > row.rightNum && row.leftNum > 0
    const rightLeads = row.rightNum > row.leftNum && row.rightNum > 0

    ctx.textBaseline = 'top'
    ctx.font = '800 22px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = leftLeads ? '#ffffff' : '#cbd5e1'
    ctx.textAlign = 'left'
    ctx.fillText(row.leftVal, innerX, ry)

    ctx.font = '700 12px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = palette.textMuted
    ctx.textAlign = 'center'
    ctx.fillText(row.label, W / 2, ry + 6)

    ctx.font = '800 22px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = rightLeads ? '#ffffff' : '#cbd5e1'
    ctx.textAlign = 'right'
    ctx.fillText(row.rightVal, innerX + innerW, ry)
    ctx.textAlign = 'left'

    // Dual proportional bars
    const barY = ry + 38
    const barH = 10
    const halfW = (innerW - 14) / 2

    drawRoundedRect(ctx, innerX, barY, halfW, barH, 999)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)'
    ctx.fill()

    const lBarW = Math.max(12, halfW * leftPct)
    drawRoundedRect(ctx, innerX + halfW - lBarW, barY, lBarW, barH, 999)
    ctx.fillStyle = leftLeads ? '#fb7185' : 'rgba(148, 163, 184, 0.48)'
    ctx.fill()

    const rBarX = innerX + halfW + 14
    drawRoundedRect(ctx, rBarX, barY, halfW, barH, 999)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)'
    ctx.fill()

    const rBarW = Math.max(12, halfW * rightPct)
    drawRoundedRect(ctx, rBarX, barY, rBarW, barH, 999)
    ctx.fillStyle = rightLeads ? '#38bdf8' : 'rgba(148, 163, 184, 0.48)'
    ctx.fill()

    if (idx < rows.length - 1) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(innerX, ry + rowStep - 18)
      ctx.lineTo(innerX + innerW, ry + rowStep - 18)
      ctx.stroke()
    }
  })

  // Shared genres strip at bottom of panel
  const leftGenreSet = new Set(left.genres)
  const sharedGenres = right.genres.filter((g) => leftGenreSet.has(g)).slice(0, 5)
  ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillStyle = palette.textMuted
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const sharedText =
    sharedGenres.length > 0
      ? `Ortak Türler: ${sharedGenres.map(translateGenre).join(' • ')}`
      : `${left.genres.slice(0, 2).map(translateGenre).join(', ')}  vs  ${right.genres.slice(0, 2).map(translateGenre).join(', ')}`
  ctx.fillText(sharedText, W / 2, panelY + panelH - 28, CONTENT_W - 60)

  // Footer
  ctx.font = '700 12.5px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.textMuted
  ctx.fillText(`anivizyon.vercel.app   •   ${dateStr}`, W / 2, H - 30)
  ctx.textAlign = 'left'

  return downloadCanvasPng(canvas, `${leftTitle}-vs-${rightTitle}`)
}
