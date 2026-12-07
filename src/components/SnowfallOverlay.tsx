import { useEffect, useRef } from 'react'
import { isLowEndOrConstrainedDevice } from '../utils/webPlatform'

interface SnowfallOverlayProps {
  enabled: boolean
  paused?: boolean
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
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)')
    grad.addColorStop(0.32, 'rgba(238, 246, 255, 0.62)')
    grad.addColorStop(0.66, 'rgba(218, 234, 255, 0.20)')
    grad.addColorStop(1, 'rgba(218, 234, 255, 0)')
  } else {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)')
    grad.addColorStop(0.54, 'rgba(238, 246, 255, 0.54)')
    grad.addColorStop(1, 'rgba(238, 246, 255, 0)')
  }
  octx.fillStyle = grad
  octx.beginPath()
  octx.arc(pad, pad, pad, 0, Math.PI * 2)
  octx.fill()
  return off
}

export function SnowfallOverlay({ enabled, paused: externalPaused = false }: SnowfallOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!enabled) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const lowEnd = isLowEndOrConstrainedDevice()

    let width = window.innerWidth
    let height = window.innerHeight
    let rafId = 0
    let paused = document.hidden || externalPaused

    // Pre-rendered depth sprites: tiny crisp distant, medium soft mid, gentle bokeh foreground
    const sprites: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] = [
      createSoftFlakeSprite(1.4, false),
      createSoftFlakeSprite(2.4, true),
      createSoftFlakeSprite(3.6, true),
    ]

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      // Cap DPR at 1.25 (61% fewer canvas pixels on Retina/HiDPI displays, identical soft snow look)
      const dpr = Math.min(window.devicePixelRatio || 1, lowEnd ? 1 : 1.25)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()

    // Adaptive density: smooth 60fps even on low-end CPUs while staying clearly visible
    const flakeCount = lowEnd
      ? width < 768
        ? 36
        : 64
      : width < 768
        ? 56
        : 98
    const flakes: Flake[] = Array.from({ length: flakeCount }, (_, idx) => {
      const r = idx / flakeCount
      const layer: 0 | 1 | 2 = r < 0.5 ? 0 : r < 0.85 ? 1 : 2

      if (layer === 0) {
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          size: 2.8 + Math.random() * 2.0,
          layer,
          speedY: 0.26 + Math.random() * 0.26,
          driftAmp: 0.14 + Math.random() * 0.15,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.007 + Math.random() * 0.005,
          alpha: 0.26 + Math.random() * 0.18,
          twinklePhase: Math.random() * Math.PI * 2,
        }
      }

      if (layer === 1) {
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          size: 5.4 + Math.random() * 2.6,
          layer,
          speedY: 0.44 + Math.random() * 0.32,
          driftAmp: 0.24 + Math.random() * 0.22,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.009 + Math.random() * 0.006,
          alpha: 0.34 + Math.random() * 0.2,
          twinklePhase: Math.random() * Math.PI * 2,
        }
      }

      return {
        x: Math.random() * width,
        y: Math.random() * height,
        size: 8.8 + Math.random() * 3.4,
        layer,
        speedY: 0.6 + Math.random() * 0.36,
        driftAmp: 0.32 + Math.random() * 0.24,
        phase: Math.random() * Math.PI * 2,
        phaseSpeed: 0.011 + Math.random() * 0.006,
        alpha: 0.18 + Math.random() * 0.14,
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
      paused = document.hidden || externalPaused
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
  }, [enabled, externalPaused])

  if (!enabled) return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30"
    />
  )
}
