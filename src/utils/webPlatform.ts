import type { KeyboardEvent as ReactKeyboardEvent } from 'react'

type TemporalLike = {
  Now: {
    zonedDateTimeISO: (timeZone?: string) => ZonedDateTimeLike
  }
  Instant: {
    fromEpochMilliseconds: (ms: number) => {
      toZonedDateTimeISO: (timeZone: string) => ZonedDateTimeLike
    }
  }
}

type ZonedDateTimeLike = {
  dayOfWeek: number
  epochMilliseconds: number
  withPlainTime: (time?: { hour?: number; minute?: number; second?: number }) => ZonedDateTimeLike
  subtract: (duration: { days?: number }) => ZonedDateTimeLike
  add: (duration: { days?: number }) => ZonedDateTimeLike
  toLocaleString: (locale?: string, options?: Intl.DateTimeFormatOptions) => string
  until: (
    other: ZonedDateTimeLike,
    options?: { largestUnit?: string; smallestUnit?: string },
  ) => DurationLike
}

type DurationLike = {
  sign: number
  days: number
  hours: number
  minutes: number
  toLocaleString: (locale?: string, options?: { style?: string }) => string
}

let temporalLoadPromise: Promise<TemporalLike | null> | null = null
let domPurifyPromise: Promise<(typeof import('dompurify'))['default']> | null = null
let supportsDisplayTransitionCache: boolean | undefined

async function ensureTemporal(): Promise<TemporalLike | null> {
  const g = globalThis as typeof globalThis & { Temporal?: TemporalLike }
  if (g.Temporal) return g.Temporal

  if (!temporalLoadPromise) {
    temporalLoadPromise = import('temporal-polyfill')
      .then((mod) => {
        g.Temporal = mod.Temporal as unknown as TemporalLike
        return g.Temporal
      })
      .catch(() => null)
  }
  return temporalLoadPromise
}

function formatDurationFallbackTr(days: number, hours: number, minutes: number): string {
  const parts: string[] = []
  if (days > 0) parts.push(`${days} gün`)
  if (hours > 0) parts.push(`${hours} sa`)
  if (minutes > 0 || parts.length === 0) parts.push(`${minutes} dk`)
  return parts.join(' ')
}

export async function formatAiringCountdownTr(airingAtUnixSeconds: number): Promise<string> {
  const TemporalApi = await ensureTemporal()

  if (TemporalApi) {
    try {
      const tz = 'Europe/Istanbul'
      const now = TemporalApi.Now.zonedDateTimeISO(tz)
      const target = TemporalApi.Instant.fromEpochMilliseconds(
        airingAtUnixSeconds * 1000,
      ).toZonedDateTimeISO(tz)

      const diff = now.until(target, {
        largestUnit: 'day',
        smallestUnit: 'minute',
      })

      if (diff.sign <= 0) {
        return 'Yayınlandı / Az önce'
      }

      if (typeof Intl !== 'undefined' && 'DurationFormat' in Intl) {
        return diff.toLocaleString('tr', { style: 'short' })
      }
      return formatDurationFallbackTr(diff.days, diff.hours, diff.minutes)
    } catch {
      // Fall through to safe time difference format if Temporal polyfill encounters invalid instant
    }
  }

  const remainingMinutes = Math.max(0, Math.round((airingAtUnixSeconds * 1000 - Date.now()) / 60000))
  if (remainingMinutes <= 0) return 'Yayınlandı / Az önce'
  const days = Math.floor(remainingMinutes / 1440)
  const hours = Math.floor((remainingMinutes % 1440) / 60)
  const minutes = remainingMinutes % 60
  return formatDurationFallbackTr(days, hours, minutes)
}

export function formatAiringDateIstanbul(airingAtUnixSeconds: number): string {
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(airingAtUnixSeconds * 1000))
}

const WEEKDAY_SHORT_TO_ISO: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
}

export async function warmupTemporal(): Promise<void> {
  await ensureTemporal()
}

/**
 * Returns ISO weekday (1 = Monday ... 7 = Sunday) in Europe/Istanbul using
 * Temporal.ZonedDateTime when available, with DST-safe Intl fallback.
 */
export function getIstanbulWeekday(unixSeconds: number): number {
  const g = globalThis as typeof globalThis & { Temporal?: TemporalLike }
  if (g.Temporal) {
    try {
      return g.Temporal.Instant.fromEpochMilliseconds(unixSeconds * 1000)
        .toZonedDateTimeISO('Europe/Istanbul')
        .dayOfWeek
    } catch {
      // Fall through to Intl
    }
  }
  const short = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Istanbul',
    weekday: 'short',
  }).format(new Date(unixSeconds * 1000))
  return WEEKDAY_SHORT_TO_ISO[short] ?? 1
}

export function getTodayIstanbulWeekday(): number {
  return getIstanbulWeekday(Math.floor(Date.now() / 1000))
}

export function formatIstanbulClockTime(unixSeconds: number): string {
  const g = globalThis as typeof globalThis & { Temporal?: TemporalLike }
  if (g.Temporal) {
    try {
      return g.Temporal.Instant.fromEpochMilliseconds(unixSeconds * 1000)
        .toZonedDateTimeISO('Europe/Istanbul')
        .toLocaleString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    } catch {
      // Fall through to Intl
    }
  }
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(unixSeconds * 1000))
}

/**
 * Returns [mondayStartSec, sundayEndSec] for the current Europe/Istanbul calendar week
 * using Temporal.ZonedDateTime (DST-safe) with Intl fallback.
 */
export async function getIstanbulWeekBoundsSeconds(): Promise<{
  startSec: number
  endSec: number
  dayDateLabels: Record<number, string>
}> {
  const TemporalApi = await ensureTemporal()
  const dayDateLabels: Record<number, string> = {}

  if (TemporalApi) {
    try {
      const now = TemporalApi.Now.zonedDateTimeISO('Europe/Istanbul')
      const mondayStart = now
        .subtract({ days: now.dayOfWeek - 1 })
        .withPlainTime({ hour: 0, minute: 0, second: 0 })
      const nextMondayStart = mondayStart.add({ days: 7 })

      for (let d = 1; d <= 7; d++) {
        const dayZdt = mondayStart.add({ days: d - 1 })
        dayDateLabels[d] = dayZdt.toLocaleString('tr-TR', {
          day: 'numeric',
          month: 'short',
        })
      }

      return {
        startSec: Math.floor(mondayStart.epochMilliseconds / 1000),
        endSec: Math.floor(nextMondayStart.epochMilliseconds / 1000) - 1,
        dayDateLabels,
      }
    } catch {
      // Fall through to fallback calculation
    }
  }

  const nowMs = Date.now()
  const todayIso = getTodayIstanbulWeekday()
  const dayMs = 86_400_000
  const approxMondayMs = nowMs - (todayIso - 1) * dayMs
  const approxStartSec = Math.floor(approxMondayMs / 1000) - 12 * 3600
  const approxEndSec = approxStartSec + 8 * 86_400

  for (let d = 1; d <= 7; d++) {
    const dt = new Date(approxMondayMs + (d - 1) * dayMs)
    dayDateLabels[d] = new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'Europe/Istanbul',
      day: 'numeric',
      month: 'short',
    }).format(dt)
  }

  return { startSec: approxStartSec, endSec: approxEndSec, dayDateLabels }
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
