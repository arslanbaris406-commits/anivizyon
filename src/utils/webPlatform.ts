import type { KeyboardEvent as ReactKeyboardEvent } from 'react'

let domPurifyPromise: Promise<(typeof import('dompurify'))['default']> | null = null
let supportsDisplayTransitionCache: boolean | undefined

// Reuse Intl.DateTimeFormat instances (much faster on low-end CPUs than constructing per call)
const ISTANBUL_FULL_FMT = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

const ISTANBUL_CLOCK_FMT = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul',
  hour: '2-digit',
  minute: '2-digit',
})

const ISTANBUL_WEEKDAY_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Istanbul',
  weekday: 'short',
})

const ISTANBUL_DATE_LABEL_FMT = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul',
  day: 'numeric',
  month: 'short',
})

const ISTANBUL_PARTS_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Istanbul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const WEEKDAY_SHORT_TO_ISO: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
}

export function formatAiringCountdownSync(
  airingAtUnixSeconds: number,
  nowMs = Date.now(),
): string {
  const remainingMinutes = Math.max(
    0,
    Math.round((airingAtUnixSeconds * 1000 - nowMs) / 60_000),
  )
  if (remainingMinutes <= 0) return 'Yayınlandı / Az önce'
  const days = Math.floor(remainingMinutes / 1440)
  const hours = Math.floor((remainingMinutes % 1440) / 60)
  const minutes = remainingMinutes % 60
  const parts: string[] = []
  if (days > 0) parts.push(`${days} gün`)
  if (hours > 0) parts.push(`${hours} sa`)
  if (minutes > 0 || parts.length === 0) parts.push(`${minutes} dk`)
  return parts.join(' ')
}

export async function formatAiringCountdownTr(
  airingAtUnixSeconds: number,
): Promise<string> {
  return formatAiringCountdownSync(airingAtUnixSeconds)
}

export function formatAiringDateIstanbul(airingAtUnixSeconds: number): string {
  return ISTANBUL_FULL_FMT.format(new Date(airingAtUnixSeconds * 1000))
}

export async function warmupTemporal(): Promise<void> {
  // Zero-dependency native Intl is ready synchronously — no polyfill chunk needed
}

export function getIstanbulWeekday(unixSeconds: number): number {
  const short = ISTANBUL_WEEKDAY_FMT.format(new Date(unixSeconds * 1000))
  return WEEKDAY_SHORT_TO_ISO[short] ?? 1
}

export function getTodayIstanbulWeekday(): number {
  return getIstanbulWeekday(Math.floor(Date.now() / 1000))
}

export function formatIstanbulClockTime(unixSeconds: number): string {
  return ISTANBUL_CLOCK_FMT.format(new Date(unixSeconds * 1000))
}

/**
 * Returns exact [mondayStartSec, sundayEndSec] for the current Europe/Istanbul calendar week
 * using native cached Intl formatters (0 kB polyfill overhead).
 */
export async function getIstanbulWeekBoundsSeconds(): Promise<{
  startSec: number
  endSec: number
  dayDateLabels: Record<number, string>
}> {
  const now = new Date()
  const todayIso = getTodayIstanbulWeekday()
  // YYYY-MM-DD in Europe/Istanbul (fixed UTC+03:00)
  const ymd = ISTANBUL_PARTS_FMT.format(now)
  const todayMidnightIstanbulMs = Date.parse(`${ymd}T00:00:00+03:00`)
  const dayMs = 86_400_000
  const mondayStartMs = todayMidnightIstanbulMs - (todayIso - 1) * dayMs
  const nextMondayStartMs = mondayStartMs + 7 * dayMs

  const dayDateLabels: Record<number, string> = {}
  for (let d = 1; d <= 7; d++) {
    // Midday avoids any edge rounding when formatting the calendar date
    dayDateLabels[d] = ISTANBUL_DATE_LABEL_FMT.format(
      new Date(mondayStartMs + (d - 1) * dayMs + 12 * 3600_000),
    )
  }

  return {
    startSec: Math.floor(mondayStartMs / 1000),
    endSec: Math.floor(nextMondayStartMs / 1000) - 1,
    dayDateLabels,
  }
}

export function isLowEndOrConstrainedDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & {
    deviceMemory?: number
    connection?: { saveData?: boolean; effectiveType?: string }
  }
  if (nav.connection?.saveData) return true
  const eff = nav.connection?.effectiveType
  if (eff === 'slow-2g' || eff === '2g' || eff === '3g') return true
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4) {
    return true
  }
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) {
    return true
  }
  return false
}

export function isSlowNetwork(): boolean {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
  }
  if (nav.connection?.saveData) return true
  const eff = nav.connection?.effectiveType
  return eff === 'slow-2g' || eff === '2g' || eff === '3g'
}

function loadDOMPurify() {
  domPurifyPromise ??= import('dompurify').then((mod) => mod.default)
  return domPurifyPromise
}

export async function safeSetHTML(el: HTMLElement, rawHtml: string): Promise<void> {
  const elements = ['p', 'br', 'b', 'i', 'strong', 'em']
  const attributes: string[] = []

  if ('setHTML' in Element.prototype) {
    const target = el as HTMLElement & {
      setHTML: (
        html: string,
        options?: { sanitizer?: { elements: string[]; attributes: string[] } },
      ) => void
    }
    target.setHTML(rawHtml, { sanitizer: { elements, attributes } })
    return
  }

  const DOMPurify = await loadDOMPurify()
  el.innerHTML = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: [...elements, '#text'],
    ALLOWED_ATTR: attributes,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: false,
  })
}

export function isImeComposing(event: ReactKeyboardEvent<HTMLElement>): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229
}

function canTransitionDisplay(): boolean {
  if (supportsDisplayTransitionCache !== undefined) return supportsDisplayTransitionCache
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false
  }
  const probe = document.createElement('div')
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;'
  document.body.appendChild(probe)
  const initialDisplay = getComputedStyle(probe).display
  void initialDisplay
  probe.style.display = 'none'
  supportsDisplayTransitionCache = getComputedStyle(probe).display === 'block'
  probe.remove()
  return supportsDisplayTransitionCache
}

function supportsTopLayerExit(): boolean {
  return Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay()
}

export async function closeTopLayerDialog(dialog: HTMLDialogElement): Promise<void> {
  if (!dialog.open) return

  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '')
    const animations = dialog.getAnimations({ subtree: true })
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((anim) => anim.finished)),
        new Promise((resolve) => setTimeout(resolve, 450)),
      ])
    }
    if (!dialog.hasAttribute('data-closing')) return
    dialog.removeAttribute('data-closing')
  }

  dialog.close()
}

export function attachDialogLightDismissFallback(
  dialog: HTMLDialogElement,
  onRequestClose: () => void,
): () => void {
  if ('closedBy' in HTMLDialogElement.prototype) {
    return () => {}
  }

  const isOutside = (event: PointerEvent) => {
    const rect = dialog.getBoundingClientRect()
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
  }

  let pressedOutside = false
  const handlePointerDown = (event: PointerEvent) => {
    pressedOutside = isOutside(event)
  }
  const handlePointerUp = (event: PointerEvent) => {
    if (pressedOutside && isOutside(event)) {
      onRequestClose()
    }
    pressedOutside = false
  }

  dialog.addEventListener('pointerdown', handlePointerDown)
  dialog.addEventListener('pointerup', handlePointerUp)

  return () => {
    dialog.removeEventListener('pointerdown', handlePointerDown)
    dialog.removeEventListener('pointerup', handlePointerUp)
  }
}
