import { useEffect, useRef } from 'react'

interface SnowfallOverlayProps {
  enabled: boolean
}

interface Flake {
  x: number
  y: number
  size: number
  layer: 0 | 1 | 2
  speedY: number
  drift: number
  phase: number
  phaseSpeed: number
  alpha: number
  twinklePhase: number
}

function createSoftFlakeSprite(radius: number, softHalo: boolean): HTMLCanvasElement {
  const pad = softHalo ? Math.ceil(radius * 2.4) : Math.ceil(radius * 1.5)
  const dim = pad * 2
  const off = document.createElement('canvas')
  off.width = dim
  off.height = dim
  const octx = off.getContext('2d')
  if (!octx) return off

  const grad = octx.createRadialGradient(pad, pad, 0, pad, pad, pad)
  if (softHalo) {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)')
    grad.addColorStop(0.32, 'rgba(232, 242, 255, 0.52)')
    grad.addColorStop(0.68, 'rgba(210, 228, 255, 0.14)')
    grad.addColorStop(1, 'rgba(210, 228, 255, 0)')
  } else {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.9)')
    grad.addColorStop(0.55, 'rgba(232, 242, 255, 0.38)')
    grad.addColorStop(1, 'rgba(232, 242, 255, 0)')
  }
  octx.fillStyle = grad
  octx.beginPath()
  octx.arc(pad, pad, pad, 0, Math.PI * 2)
  octx.fill()
  return off
}

export function SnowfallOverlay({ enabled }: SnowfallOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!enabled) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let width = window.innerWidth
    let height = window.innerHeight
    let rafId = 0
    let paused = document.hidden

    // Pre-render 3 soft-glow depth sprites once (faster than per-flake arc() and much gentler on eyes)
    const sprites: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] = [
      createSoftFlakeSprite(1.3, false),
      createSoftFlakeSprite(2.2, true),
      createSoftFlakeSprite(3.4, true),
    ]

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()

    // Balanced multi-depth calm snowfall (eye-friendly, never stops on scroll)
    const flakeCount = width < 768 ? 28 : 46
    const flakes: Flake[] = Array.from({ length: flakeCount }, (_, idx) => {
      const r = idx / flakeCount
      const layer: 0 | 1 | 2 = r < 0.5 ? 0 : r < 0.86 ? 1 : 2
      if (layer === 0) {
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          size: 3.4 + Math.random() * 2.2,
          layer,
          speedY: 0.24 + Math.random() * 0.3,
          drift: 0.12 + Math.random() * 0.18,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.008 + Math.random() * 0.006,
          alpha: 0.16 + Math.random() * 0.16,
          twinklePhase: Math.random() * Math.PI * 2,
        }
      }
      if (layer === 1) {
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          size: 6.5 + Math.random() * 3.5,
          layer,
          speedY: 0.42 + Math.random() * 0.42,
          drift: 0.22 + Math.random() * 0.28,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.01 + Math.random() * 0.008,
          alpha: 0.24 + Math.random() * 0.2,
          twinklePhase: Math.random() * Math.PI * 2,
        }
      }
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        size: 11 + Math.random() * 5,
        layer,
        speedY: 0.62 + Math.random() * 0.48,
        drift: 0.32 + Math.random() * 0.34,
        phase: Math.random() * Math.PI * 2,
        phaseSpeed: 0.012 + Math.random() * 0.008,
        alpha: 0.18 + Math.random() * 0.18,
        twinklePhase: Math.random() * Math.PI * 2,
      }
    })

    const drawFrame = (dt: number, animate: boolean) => {
      ctx.clearRect(0, 0, width, height)
      for (const f of flakes) {
        if (animate) {
          f.y += f.speedY * dt
          f.phase += f.phaseSpeed * dt
          f.twinklePhase += 0.018 * dt
          f.x += (Math.sin(f.phase) * f.drift + 0.06) * dt

          if (f.y > height + f.size) {
            f.y = -f.size
            f.x = Math.random() * width
          }
          if (f.x > width + f.size) f.x = -f.size
          else if (f.x < -f.size) f.x = width + f.size
        }

        const twinkle = 0.84 + 0.16 * Math.sin(f.twinklePhase)
        ctx.globalAlpha = f.alpha * twinkle
        const sprite = sprites[f.layer]
        const half = f.size * 0.5
        ctx.drawImage(sprite, f.x - half, f.y - half, f.size, f.size)
      }
      ctx.globalAlpha = 1
    }

    if (reducedMotion) {
      drawFrame(0, false)
      return
    }

    let lastTime = performance.now()
    let lastDraw = 0

    const tick = (now: number) => {
      if (paused) {
        rafId = 0
        return
      }
      rafId = requestAnimationFrame(tick)

      // Smooth ~36fps cadence — silky continuous snow even while scrolling, minimal GPU footprint
      if (now - lastDraw < 26) return
      const dt = Math.min((now - lastTime) / 16.667, 2.5)
      lastTime = now
      lastDraw = now
      drawFrame(dt, true)
    }

    const start = () => {
      if (rafId || paused) return
      lastTime = performance.now()
      rafId = requestAnimationFrame(tick)
    }

    const stop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const onVisibilityChange = () => {
      paused = document.hidden
      if (paused) stop()
      else start()
    }

    window.addEventListener('resize', resize, { passive: true })
    document.addEventListener('visibilitychange', onVisibilityChange)

    if (!paused) start()

    return () => {
      stop()
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [enabled])

  if (!enabled) return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30"
    />
  )
}
