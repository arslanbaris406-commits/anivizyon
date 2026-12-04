import { useEffect, useRef } from 'react'

interface SnowfallOverlayProps {
  enabled: boolean
}

interface Flake {
  x: number
  y: number
  r: number
  speedY: number
  drift: number
  phase: number
  alpha: number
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

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = width
      canvas.height = height
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(1, 0, 0, 1, 0, 0)
    }

    resize()

    // Lightweight count: gentle & unobtrusive New Year snowfall
    const flakeCount = width < 768 ? 22 : 36
    const flakes: Flake[] = Array.from({ length: flakeCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.1 + Math.random() * 1.7,
      speedY: 0.35 + Math.random() * 0.65,
      drift: 0.18 + Math.random() * 0.35,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.22 + Math.random() * 0.32,
    }))

    const drawStatic = () => {
      ctx.clearRect(0, 0, width, height)
      for (const f of flakes) {
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(241, 245, 255, ${f.alpha})`
        ctx.fill()
      }
    }

    if (reducedMotion) {
      drawStatic()
      return
    }

    let lastTime = performance.now()
    let lastDraw = 0

    const tick = (now: number) => {
      if (paused) return
      rafId = requestAnimationFrame(tick)

      // Cap canvas redraws to ~30fps — identical soft snowfall look at ~70% lower GPU load
      if (now - lastDraw < 32) return
      const dt = Math.min((now - lastTime) / 16.667, 3)
      lastTime = now
      lastDraw = now

      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = 'rgba(241, 245, 255, 0.36)'

      for (const f of flakes) {
        f.y += f.speedY * dt
        f.phase += 0.012 * dt
        f.x += Math.sin(f.phase) * f.drift * dt

        if (f.y > height + 6) {
          f.y = -6
          f.x = Math.random() * width
        }
        if (f.x > width + 6) f.x = -6
        else if (f.x < -6) f.x = width + 6

        ctx.globalAlpha = f.alpha * 2
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    const start = () => {
      if (rafId) return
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

    const onContentVisibilityChange = (event: Event) => {
      const skipped = (event as Event & { skipped?: boolean }).skipped
      if (skipped) {
        paused = true
        stop()
      } else {
        paused = document.hidden
        if (!paused) start()
      }
    }

    window.addEventListener('resize', resize, { passive: true })
    document.addEventListener('visibilitychange', onVisibilityChange)
    canvas.addEventListener('contentvisibilityautostatechange', onContentVisibilityChange)

    if (!paused) start()

    return () => {
      stop()
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      canvas.removeEventListener(
        'contentvisibilityautostatechange',
        onContentVisibilityChange,
      )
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
