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
  driftAmp: number
  phase: number
  phaseSpeed: number
  alpha: number
  twinklePhase: number
}

function createSoftFlakeSprite(radius: number, softHalo: boolean): HTMLCanvasElement {
  const pad = softHalo ? Math.ceil(radius * 2.5) : Math.ceil(radius * 1.7)
  const dim = pad * 2
  const off = document.createElement('canvas')
  off.width = dim
  off.height = dim
  const octx = off.getContext('2d')
  if (!octx) return off

  const grad = octx.createRadialGradient(pad, pad, 0, pad, pad, pad)
  if (softHalo) {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)')
    grad.addColorStop(0.28, 'rgba(235, 244, 255, 0.50)')
    grad.addColorStop(0.62, 'rgba(215, 232, 255, 0.14)')
    grad.addColorStop(1, 'rgba(215, 232, 255, 0)')
  } else {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)')
    grad.addColorStop(0.48, 'rgba(235, 244, 255, 0.42)')
    grad.addColorStop(1, 'rgba(235, 244, 255, 0)')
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
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let width = window.innerWidth
    let height = window.innerHeight
    let rafId = 0
    let paused = document.hidden

    // Pre-rendered depth sprites: tiny crisp distant, medium soft mid, gentle bokeh foreground
    const sprites: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] = [
      createSoftFlakeSprite(1.4, false),
      createSoftFlakeSprite(2.4, true),
      createSoftFlakeSprite(3.6, true),
    ]

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()

    // Slightly richer density while keeping opacity calm and eye-friendly
    const flakeCount = width < 768 ? 44 : 74
    const flakes: Flake[] = Array.from({ length: flakeCount }, (_, idx) => {
      const r = idx / flakeCount
      const layer: 0 | 1 | 2 = r < 0.52 ? 0 : r < 0.86 ? 1 : 2

      if (layer === 0) {
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          size: 2.4 + Math.random() * 1.8,
          layer,
          speedY: 0.24 + Math.random() * 0.24,
          driftAmp: 0.12 + Math.random() * 0.14,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.007 + Math.random() * 0.005,
          alpha: 0.16 + Math.random() * 0.14,
          twinklePhase: Math.random() * Math.PI * 2,
        }
      }

      if (layer === 1) {
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          size: 4.8 + Math.random() * 2.4,
          layer,
          speedY: 0.42 + Math.random() * 0.3,
          driftAmp: 0.22 + Math.random() * 0.2,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.009 + Math.random() * 0.006,
          alpha: 0.22 + Math.random() * 0.16,
          twinklePhase: Math.random() * Math.PI * 2,
        }
      }

      return {
        x: Math.random() * width,
        y: Math.random() * height,
        size: 8.2 + Math.random() * 3.2,
        layer,
        speedY: 0.58 + Math.random() * 0.34,
        driftAmp: 0.3 + Math.random() * 0.24,
        phase: Math.random() * Math.PI * 2,
        phaseSpeed: 0.011 + Math.random() * 0.006,
        alpha: 0.11 + Math.random() * 0.11,
        twinklePhase: Math.random() * Math.PI * 2,
      }
    })

    const drawFrame = (dt: number, elapsedMs: number, animate: boolean) => {
      ctx.clearRect(0, 0, width, height)
      // Gentle global wind wave so snow drifts naturally rather than stiffly
      const breeze = Math.sin(elapsedMs * 0.00026) * 0.16 + 0.07

      for (const f of flakes) {
        if (animate) {
          const layerWindScale = f.layer === 0 ? 0.55 : f.layer === 1 ? 0.85 : 1.15
          f.y += f.speedY * dt
          f.phase += f.phaseSpeed * dt
          f.twinklePhase += 0.012 * dt
          f.x += (Math.sin(f.phase) * f.driftAmp + breeze * layerWindScale) * dt

          if (f.y > height + f.size) {
            f.y = -f.size
            f.x = Math.random() * width
          }
          if (f.x > width + f.size) f.x = -f.size
          else if (f.x < -f.size) f.x = width + f.size
        }

        const twinkle = 0.88 + 0.12 * Math.sin(f.twinklePhase)
        ctx.globalAlpha = f.alpha * twinkle
        const sprite = sprites[f.layer]
        const half = f.size * 0.5
        ctx.drawImage(sprite, f.x - half, f.y - half, f.size, f.size)
      }
      ctx.globalAlpha = 1
    }

    if (reducedMotion) {
      drawFrame(0, 0, false)
      return
    }

    let lastTime = performance.now()
    const originTime = lastTime

    // Native full refresh-rate rAF for buttery-smooth continuous snowfall
    const tick = (now: number) => {
      if (paused) {
        rafId = 0
        return
      }
      rafId = requestAnimationFrame(tick)
      const dt = Math.min((now - lastTime) / 16.667, 2)
      lastTime = now
      drawFrame(dt, now - originTime, true)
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
