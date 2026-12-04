import type { SiteThemeId } from '../data/themes'
import { getDisplayTitle, translateGenre } from '../data/turkishTaxonomy'
import type { AnimeItem } from '../types/anime'

interface PosterPalette {
  bgTop: string
  bgMid: string
  bgBottom: string
  spotA: string
  spotB: string
  accent: string
  accentSoft: string
  accentGlow: string
  frameLine: string
  cardFill: string
  cardBorder: string
  textMain: string
  textMuted: string
  gold: string
  silver: string
  bronze: string
}

const POSTER_PALETTES: Record<SiteThemeId, PosterPalette> = {
  amoled: {
    bgTop: '#060608',
    bgMid: '#020203',
    bgBottom: '#000000',
    spotA: 'rgba(251, 191, 36, 0.16)',
    spotB: 'rgba(180, 83, 9, 0.12)',
    accent: '#fbbf24',
    accentSoft: 'rgba(251, 191, 36, 0.16)',
    accentGlow: 'rgba(251, 191, 36, 0.36)',
    frameLine: 'rgba(251, 191, 36, 0.24)',
    cardFill: 'rgba(14, 14, 18, 0.94)',
    cardBorder: 'rgba(255, 255, 255, 0.11)',
    textMain: '#f8fafc',
    textMuted: '#94a3b8',
    gold: '#fbbf24',
    silver: '#e2e8f0',
    bronze: '#f97316',
  },
  cinema: {
    bgTop: '#0d0f1d',
    bgMid: '#070810',
    bgBottom: '#04050a',
    spotA: 'rgba(244, 63, 94, 0.22)',
    spotB: 'rgba(139, 92, 246, 0.16)',
    accent: '#f43f5e',
    accentSoft: 'rgba(244, 63, 94, 0.18)',
    accentGlow: 'rgba(244, 63, 94, 0.38)',
    frameLine: 'rgba(244, 63, 94, 0.26)',
    cardFill: 'rgba(17, 21, 36, 0.92)',
    cardBorder: 'rgba(255, 255, 255, 0.12)',
    textMain: '#f8fafc',
    textMuted: '#94a3b8',
    gold: '#fbbf24',
    silver: '#e2e8f0',
    bronze: '#fb923c',
  },
  cyberpunk: {
    bgTop: '#050c1f',
    bgMid: '#030714',
    bgBottom: '#02040b',
    spotA: 'rgba(34, 211, 238, 0.2)',
    spotB: 'rgba(236, 72, 153, 0.16)',
    accent: '#22d3ee',
    accentSoft: 'rgba(34, 211, 238, 0.18)',
    accentGlow: 'rgba(34, 211, 238, 0.38)',
    frameLine: 'rgba(34, 211, 238, 0.28)',
    cardFill: 'rgba(10, 20, 42, 0.92)',
    cardBorder: 'rgba(34, 211, 238, 0.2)',
    textMain: '#f8fafc',
    textMuted: '#94a3b8',
    gold: '#fbbf24',
    silver: '#cbd5e1',
    bronze: '#f472b6',
  },
  sakura: {
    bgTop: '#160c22',
    bgMid: '#0c0713',
    bgBottom: '#06030a',
    spotA: 'rgba(244, 114, 182, 0.22)',
    spotB: 'rgba(192, 132, 252, 0.18)',
    accent: '#f472b6',
    accentSoft: 'rgba(244, 114, 182, 0.18)',
    accentGlow: 'rgba(244, 114, 182, 0.38)',
    frameLine: 'rgba(244, 114, 182, 0.26)',
    cardFill: 'rgba(27, 16, 40, 0.92)',
    cardBorder: 'rgba(244, 114, 182, 0.2)',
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
  drawRoundedRect(ctx, x, y, w, h, radius)
  ctx.clip()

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

  ctx.strokeStyle = 'rgba(255,255,255,0.3)'
  ctx.lineWidth = 1.5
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

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  color: string,
) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 2.2
  const corners: Array<[number, number, number, number]> = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ]
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath()
    ctx.moveTo(cx + dx * len, cy)
    ctx.lineTo(cx, cy)
    ctx.lineTo(cx, cy + dy * len)
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * Generates a 3-Tier Luxury Cinema Gala Top-10 Ranking PNG Poster:
 * - Centered Gala Masthead with architectural gold/theme frame & corner ticks
 * - Tier 1 (#01): Full-Width Grand Champion Panoramic Hero Card
 * - Tier 2 (#02–#04): 3-Column Tall Glossy Movie Poster Trio
 * - Tier 3 (#05–#10): 2-Column Sleek Horizontal Cinema Strips
 */
export async function exportTop10RankingPng(
  items: AnimeItem[],
  listTitle = 'Benim En İyi 10 Anime Listem',
  theme: SiteThemeId = 'amoled',
): Promise<boolean> {
  const list = items.slice(0, 10)
  if (list.length === 0) return false

  const palette = POSTER_PALETTES[theme] ?? POSTER_PALETTES.amoled
  const W = 1200
  const PAD = 56
  const CONTENT_W = W - PAD * 2

  const headerH = 198
  const heroH = 286
  const trioItems = list.slice(1, 4)
  const stripItems = list.slice(4)

  const trioGap = 20
  const trioCardW = Math.floor((CONTENT_W - trioGap * 2) / 3)
  const trioH = trioItems.length > 0 ? 416 : 0
  const trioGapTop = trioItems.length > 0 ? 24 : 0

  const stripGapX = 20
  const stripGapY = 16
  const stripCardW = Math.floor((CONTENT_W - stripGapX) / 2)
  const stripCardH = 114
  const stripRows = Math.ceil(stripItems.length / 2)
  const stripSectionH =
    stripRows > 0
      ? 36 + stripRows * stripCardH + Math.max(0, stripRows - 1) * stripGapY
      : 0
  const stripGapTop = stripItems.length > 0 ? 28 : 0

  const footerH = 74
  const H = headerH + heroH + trioGapTop + trioH + stripGapTop + stripSectionH + footerH

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return false

  const [covers, heroBanner] = await Promise.all([
    Promise.all(list.map((a) => loadProxiedImage(a.coverImage))),
    loadProxiedImage(list[0]?.bannerImage || list[0]?.coverImage),
  ])

  // ── 1. Obsidian Gala Background + Soft Radial Theater Spotlights ───────────
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H)
  bgGrad.addColorStop(0, palette.bgTop)
  bgGrad.addColorStop(0.45, palette.bgMid)
  bgGrad.addColorStop(1, palette.bgBottom)
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, W, H)

  const topSpot = ctx.createRadialGradient(W * 0.5, 40, 20, W * 0.5, 160, 660)
  topSpot.addColorStop(0, palette.spotA)
  topSpot.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = topSpot
  ctx.fillRect(0, 0, W, 680)

  const bottomSpot = ctx.createRadialGradient(W * 0.5, H - 120, 20, W * 0.5, H - 120, 560)
  bottomSpot.addColorStop(0, palette.spotB)
  bottomSpot.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = bottomSpot
  ctx.fillRect(0, Math.max(0, H - 680), W, 680)

  // Architectural Double Frame + Corner Ticks
  drawRoundedRect(ctx, 20, 20, W - 40, H - 40, 22)
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'
  ctx.lineWidth = 1.2
  ctx.stroke()

  drawRoundedRect(ctx, 30, 30, W - 60, H - 60, 16)
  ctx.strokeStyle = palette.frameLine
  ctx.lineWidth = 1
  ctx.stroke()

  drawCornerBrackets(ctx, 30, 30, W - 60, H - 60, 22, palette.accent)

  // ── 2. Centered Luxury Gala Masthead ───────────────────────────────────────
  const dateStr = new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date())

  const markSize = 34
  ctx.font = '800 13px "Outfit", system-ui, sans-serif'
  const brandEyebrow = 'ANİVİZYON  •  SİNEMA KOLEKSİYONU'
  const eyebrowW = ctx.measureText(brandEyebrow).width
  const totalBrandW = markSize + 12 + eyebrowW
  const brandStartX = (W - totalBrandW) / 2

  drawAvPrismMark(ctx, brandStartX, 50, markSize, palette)
  ctx.fillStyle = palette.accent
  ctx.textBaseline = 'middle'
  ctx.fillText(brandEyebrow, brandStartX + markSize + 12, 50 + markSize / 2 + 1)

  // Centered Display Title
  const cleanTitle = (listTitle.trim() || `EN İYİ ${list.length} ANİME LİSTEM`).toUpperCase()
  ctx.font = '900 40px "Outfit", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = palette.textMain
  const titleLines = wrapTextLines(ctx, cleanTitle, CONTENT_W - 80, 1)
  ctx.fillText(titleLines[0] ?? cleanTitle, W / 2, 134)

  // Flanking Hairlines + Meta Pill
  const metaLabel = `TOP ${list.length} SIRALAMAM   •   ${dateStr.toUpperCase()}`
  ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif'
  const metaW = ctx.measureText(metaLabel).width + 32
  const metaPillX = (W - metaW) / 2
  const metaPillY = 152

  ctx.strokeStyle = palette.frameLine
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PAD, metaPillY + 13)
  ctx.lineTo(metaPillX - 16, metaPillY + 13)
  ctx.moveTo(metaPillX + metaW + 16, metaPillY + 13)
  ctx.lineTo(W - PAD, metaPillY + 13)
  ctx.stroke()

  drawRoundedRect(ctx, metaPillX, metaPillY, metaW, 26, 999)
  ctx.fillStyle = palette.accentSoft
  ctx.fill()
  ctx.strokeStyle = palette.accent
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.fillStyle = palette.textMain
  ctx.textBaseline = 'middle'
  ctx.fillText(metaLabel, W / 2, metaPillY + 13.5)
  ctx.textAlign = 'left'

  // ── 3. TIER 1 (#01): Full-Width Grand Champion Panoramic Hero Card ─────────
  let cursorY = headerH
  const heroAnime = list[0]
  if (heroAnime) {
    const heroTitle = getDisplayTitle(heroAnime)

    ctx.save()
    drawRoundedRect(ctx, PAD, cursorY, CONTENT_W, heroH, 24)
    ctx.fillStyle = palette.cardFill
    ctx.fill()
    ctx.clip()

    if (heroBanner) {
      ctx.globalAlpha = 0.34
      drawCoverImage(ctx, heroBanner, PAD, cursorY, CONTENT_W, heroH, 24)
      ctx.globalAlpha = 1
    }

    const heroVeil = ctx.createLinearGradient(PAD, cursorY, PAD + CONTENT_W, cursorY)
    heroVeil.addColorStop(0, 'rgba(5, 6, 10, 0.94)')
    heroVeil.addColorStop(0.56, 'rgba(7, 8, 13, 0.78)')
    heroVeil.addColorStop(1, 'rgba(7, 8, 13, 0.42)')
    ctx.fillStyle = heroVeil
    ctx.fillRect(PAD, cursorY, CONTENT_W, heroH)

    // Subtle Giant "01" Architectural Watermark
    ctx.font = '900 185px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)'
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'right'
    ctx.fillText('01', PAD + CONTENT_W - 26, cursorY + heroH - 22)
    ctx.textAlign = 'left'

    // Top Gold Ribbon Accent
    const ribbonGrad = ctx.createLinearGradient(PAD, cursorY, PAD + CONTENT_W, cursorY)
    ribbonGrad.addColorStop(0, palette.gold)
    ribbonGrad.addColorStop(0.5, palette.accent)
    ribbonGrad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = ribbonGrad
    ctx.fillRect(PAD, cursorY, CONTENT_W, 4)

    ctx.restore()

    drawRoundedRect(ctx, PAD, cursorY, CONTENT_W, heroH, 24)
    ctx.strokeStyle = palette.gold
    ctx.lineWidth = 1.8
    ctx.stroke()

    // Left Framed Poster
    const pX = PAD + 26
    const pY = cursorY + 24
    const pW = 166
    const pH = heroH - 48
    if (covers[0]) {
      drawCoverImage(ctx, covers[0], pX, pY, pW, pH, 16)
    } else {
      drawRoundedRect(ctx, pX, pY, pW, pH, 16)
      ctx.fillStyle = '#181c2b'
      ctx.fill()
    }
    drawRoundedRect(ctx, pX, pY, pW, pH, 16)
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    // Right Editorial Text Block
    const infoX = pX + pW + 30
    const infoW = CONTENT_W - (pW + 84)

    // Champion Badge + Score Pill
    drawRoundedRect(ctx, infoX, pY + 2, 186, 30, 999)
    ctx.fillStyle = palette.gold
    ctx.fill()
    ctx.font = '900 12px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = '#09090b'
    ctx.textBaseline = 'middle'
    ctx.fillText('★  #01 ŞAMPİYON SEÇİM', infoX + 16, pY + 17.5)

    if (heroAnime.averageScore) {
      drawRoundedRect(ctx, infoX + 198, pY + 2, 114, 30, 999)
      ctx.fillStyle = 'rgba(0,0,0,0.65)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(251,191,36,0.45)'
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.font = '800 13px "Outfit", system-ui, sans-serif'
      ctx.fillStyle = palette.gold
      ctx.fillText(`PUAN  %${heroAnime.averageScore}`, infoX + 214, pY + 17.5)
    }

    // Grand Title
    ctx.font = '900 36px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = palette.textMain
    ctx.textBaseline = 'alphabetic'
    const heroLines = wrapTextLines(ctx, heroTitle, infoW - 40, 2)
    heroLines.forEach((line, idx) => {
      ctx.fillText(line, infoX, pY + 80 + idx * 42)
    })

    const afterTitleY = pY + 80 + heroLines.length * 42 + 2
    ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif'
    ctx.fillStyle = palette.textMuted
    const heroMeta = [
      heroAnime.studios[0] || 'Anime Serisi',
      heroAnime.seasonYear ? String(heroAnime.seasonYear) : null,
      heroAnime.episodes ? `${heroAnime.episodes} Bölüm` : null,
    ]
      .filter(Boolean)
      .join('   •   ')
    ctx.fillText(heroMeta, infoX, afterTitleY)

    // Genre Pills
    let chipX = infoX
    const chipY = pY + pH - 32
    ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif'
    for (const g of heroAnime.genres.slice(0, 4)) {
      const label = translateGenre(g)
      const cw = ctx.measureText(label).width + 24
      if (chipX + cw > infoX + infoW) break
      drawRoundedRect(ctx, chipX, chipY, cw, 28, 999)
      ctx.fillStyle = 'rgba(255,255,255,0.09)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.fillStyle = '#e2e8f0'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, chipX + 12, chipY + 14.5)
      chipX += cw + 8
    }

    cursorY += heroH
  }

  // ── 4. TIER 2 (#02–#04): 3-Column Tall Glossy Movie Poster Trio ────────────
  if (trioItems.length > 0) {
    cursorY += trioGapTop
    const totalTrioW =
      trioItems.length * trioCardW + (trioItems.length - 1) * trioGap
    const trioStartX = PAD + Math.floor((CONTENT_W - totalTrioW) / 2)

    const trioMetaColors = [
      { color: palette.silver, tag: '#02 GÜMÜŞ' },
      { color: palette.bronze, tag: '#03 BRONZ' },
      { color: palette.accent, tag: '#04 ÖNE ÇIKAN' },
    ]

    trioItems.forEach((anime, idx) => {
      const rank = idx + 2
      const cx = trioStartX + idx * (trioCardW + trioGap)
      const cy = cursorY
      const meta = trioMetaColors[idx] ?? { color: palette.accent, tag: `#0${rank}` }
      const title = getDisplayTitle(anime)
      const img = covers[rank - 1]

      // Full-bleed poster card
      if (img) {
        drawCoverImage(ctx, img, cx, cy, trioCardW, trioH, 20)
      } else {
        drawRoundedRect(ctx, cx, cy, trioCardW, trioH, 20)
        ctx.fillStyle = '#141824'
        ctx.fill()
      }

      // Bottom & Top cinema readability gradients
      ctx.save()
      drawRoundedRect(ctx, cx, cy, trioCardW, trioH, 20)
      ctx.clip()

      const topShade = ctx.createLinearGradient(cx, cy, cx, cy + 95)
      topShade.addColorStop(0, 'rgba(0,0,0,0.68)')
      topShade.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = topShade
      ctx.fillRect(cx, cy, trioCardW, 95)

      const bottomShade = ctx.createLinearGradient(cx, cy + trioH * 0.45, cx, cy + trioH)
      bottomShade.addColorStop(0, 'rgba(5,6,10,0)')
      bottomShade.addColorStop(0.5, 'rgba(5,6,10,0.82)')
      bottomShade.addColorStop(1, 'rgba(4,5,9,0.97)')
      ctx.fillStyle = bottomShade
      ctx.fillRect(cx, cy + trioH * 0.45, trioCardW, trioH * 0.55)

      // Top metallic accent strip
      ctx.fillStyle = meta.color
      ctx.fillRect(cx, cy, trioCardW, 4)
      ctx.restore()

      // Outer border
      drawRoundedRect(ctx, cx, cy, trioCardW, trioH, 20)
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'
      ctx.lineWidth = 1.2
      ctx.stroke()

      // Floating Top-Left Metallic Rank Pill
      ctx.font = '900 12px "Outfit", system-ui, sans-serif'
      const pillW = ctx.measureText(meta.tag).width + 22
      drawRoundedRect(ctx, cx + 14, cy + 16, pillW, 28, 999)
      ctx.fillStyle = meta.color
      ctx.fill()
      ctx.fillStyle = '#09090b'
      ctx.textBaseline = 'middle'
      ctx.fillText(meta.tag, cx + 25, cy + 30.5)

      // Floating Top-Right Score Pill
      if (anime.averageScore) {
        const sText = `★ %${anime.averageScore}`
        ctx.font = '800 12px "Outfit", system-ui, sans-serif'
        const sw = ctx.measureText(sText).width + 20
        drawRoundedRect(ctx, cx + trioCardW - sw - 14, cy + 16, sw, 28, 999)
        ctx.fillStyle = 'rgba(0,0,0,0.8)'
        ctx.fill()
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'
        ctx.lineWidth = 1
        ctx.stroke()
        ctx.fillStyle = palette.gold
        ctx.fillText(sText, cx + trioCardW - sw - 4, cy + 30.5)
      }

      // Bottom Title + Meta
      ctx.font = '800 22px "Outfit", system-ui, sans-serif'
      ctx.fillStyle = palette.textMain
      ctx.textBaseline = 'alphabetic'
      const lines = wrapTextLines(ctx, title, trioCardW - 32, 2)
      const baseTitleY = cy + trioH - 40 - (lines.length - 1) * 26
      lines.forEach((line, lIdx) => {
        ctx.fillText(line, cx + 16, baseTitleY + lIdx * 26)
      })

      ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif'
      ctx.fillStyle = palette.textMuted
      const sub = [
        anime.studios[0] || (anime.genres[0] ? translateGenre(anime.genres[0]) : null),
        anime.seasonYear ? String(anime.seasonYear) : null,
      ]
        .filter(Boolean)
        .join('  •  ')
      ctx.fillText(sub, cx + 16, cy + trioH - 16)
    })

    cursorY += trioH
  }

  // ── 5. TIER 3 (#05–#10): 2-Column Sleek Horizontal Cinema Strips ───────────
  if (stripItems.length > 0) {
    cursorY += stripGapTop

    // Section Divider Header
    ctx.font = '800 12px "Outfit", system-ui, sans-serif'
    ctx.fillStyle = palette.textMuted
    ctx.textBaseline = 'middle'
    ctx.fillText('LİSTENİN DEVAMI  •  #05 – #10', PAD + 4, cursorY + 12)
    ctx.strokeStyle = 'rgba(255,255,255,0.1)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(PAD + 206, cursorY + 12)
    ctx.lineTo(W - PAD, cursorY + 12)
    ctx.stroke()

    const gridStartY = cursorY + 34

    stripItems.forEach((anime, idx) => {
      const rank = idx + 5
      const row = Math.floor(idx / 2)
      const col = idx % 2
      const isLastOdd =
        stripItems.length % 2 === 1 && idx === stripItems.length - 1
      const cx = isLastOdd
        ? PAD + Math.floor((CONTENT_W - stripCardW) / 2)
        : PAD + col * (stripCardW + stripGapX)
      const cy = gridStartY + row * (stripCardH + stripGapY)
      const img = covers[rank - 1]
      const title = getDisplayTitle(anime)

      // Strip Card Base
      drawRoundedRect(ctx, cx, cy, stripCardW, stripCardH, 16)
      ctx.fillStyle = palette.cardFill
      ctx.fill()
      ctx.strokeStyle = palette.cardBorder
      ctx.lineWidth = 1.1
      ctx.stroke()

      // Left Rank Numeral Column
      const rankStr = String(rank).padStart(2, '0')
      ctx.font = '900 28px "Outfit", system-ui, sans-serif'
      ctx.fillStyle = palette.accent
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.fillText(rankStr, cx + 34, cy + stripCardH / 2)
      ctx.textAlign = 'left'

      // Vertical Poster Thumbnail
      const thumbX = cx + 64
      const thumbY = cy + 11
      const thumbW = 66
      const thumbH = stripCardH - 22
      if (img) {
        drawCoverImage(ctx, img, thumbX, thumbY, thumbW, thumbH, 10)
      } else {
        drawRoundedRect(ctx, thumbX, thumbY, thumbW, thumbH, 10)
        ctx.fillStyle = '#181c2b'
        ctx.fill()
      }

      // Title + Genres + Year
      const textX = thumbX + thumbW + 16
      const scoreColW = 78
      const textMaxW = stripCardW - (textX - cx) - scoreColW - 14

      ctx.font = '800 18px "Outfit", system-ui, sans-serif'
      ctx.fillStyle = palette.textMain
      ctx.textBaseline = 'alphabetic'
      const lines = wrapTextLines(ctx, title, textMaxW, 2)
      const titleStartY = lines.length > 1 ? cy + 38 : cy + 48
      lines.forEach((line, lIdx) => {
        ctx.fillText(line, textX, titleStartY + lIdx * 22)
      })

      ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif'
      ctx.fillStyle = palette.textMuted
      const metaStr = [
        ...anime.genres.slice(0, 2).map(translateGenre),
        anime.seasonYear ? String(anime.seasonYear) : null,
      ]
        .filter(Boolean)
        .join('  •  ')
      ctx.fillText(metaStr, textX, cy + stripCardH - 18)

      // Right Score Badge + Mini Bar
      if (anime.averageScore) {
        const badgeX = cx + stripCardW - scoreColW - 12
        const badgeY = cy + stripCardH / 2 - 22
        drawRoundedRect(ctx, badgeX, badgeY, scoreColW, 44, 12)
        ctx.fillStyle = 'rgba(255,255,255,0.04)'
        ctx.fill()
        ctx.strokeStyle = 'rgba(255,255,255,0.1)'
        ctx.lineWidth = 1
        ctx.stroke()

        ctx.font = '800 15px "Outfit", system-ui, sans-serif'
        ctx.fillStyle = palette.gold
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(`%${anime.averageScore}`, badgeX + scoreColW / 2, badgeY + 17)

        // Mini horizontal fill meter
        const barW = scoreColW - 20
        const barX = badgeX + 10
        const barY = badgeY + 32
        drawRoundedRect(ctx, barX, barY, barW, 4, 999)
        ctx.fillStyle = 'rgba(255,255,255,0.1)'
        ctx.fill()
        drawRoundedRect(
          ctx,
          barX,
          barY,
          Math.max(8, (barW * Math.min(100, anime.averageScore)) / 100),
          4,
          999,
        )
        ctx.fillStyle = palette.accent
        ctx.fill()
        ctx.textAlign = 'left'
      }
    })
  }

  // ── 6. Minimal Architectural Footer ────────────────────────────────────────
  ctx.font = '700 12px "Outfit", system-ui, sans-serif'
  ctx.fillStyle = palette.textMuted
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(
    `ANİVİZYON   •   KİŞİSEL TOP ${list.length} SİNEMA AFİŞİ   •   ${dateStr.toUpperCase()}`,
    W / 2,
    H - 42,
  )
  ctx.textAlign = 'left'

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(false)
        return
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      const safeName = (listTitle || 'top-10-animelerim')
        .toLowerCase()
        .replace(/[^a-z0-9ğüşöçı\s-]/gi, '')
        .trim()
        .replace(/\s+/g, '-')
        .slice(0, 40)
      a.href = url
      a.download = `anivizyon-top-${list.length}-${safeName || 'liste'}.png`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 4000)
      resolve(true)
    }, 'image/png')
  })
}
