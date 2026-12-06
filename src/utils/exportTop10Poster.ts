import type { SiteThemeId } from '../data/themes'
import { getDisplayTitle, translateGenre } from '../data/turkishTaxonomy'
import type { AnimeItem } from '../types/anime'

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

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(false)
        return
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      const slug = cleanTitle
        .toLowerCase()
        .replace(/[^a-z0-9çğıöşü]+/gi, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 36)
      a.href = url
      a.download = `${slug || 'anivizyon-top10'}.png`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 4000)
      resolve(true)
    }, 'image/png')
  })
}
