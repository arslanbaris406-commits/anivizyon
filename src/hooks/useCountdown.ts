import { useSyncExternalStore } from 'react'
import { formatAiringCountdownSync } from '../utils/webPlatform'

// Single shared 60-second clock across the entire app (replaces 20+ independent setIntervals)
let currentMinuteNow = Date.now()
const listeners = new Set<() => void>()
let intervalId: number | null = null

function subscribeMinuteClock(callback: () => void): () => void {
  listeners.add(callback)
  if (intervalId === null && typeof window !== 'undefined') {
    intervalId = window.setInterval(() => {
      if (document.hidden) return
      currentMinuteNow = Date.now()
      for (const listener of listeners) listener()
    }, 60_000)
  }
  return () => {
    listeners.delete(callback)
    if (listeners.size === 0 && intervalId !== null) {
      window.clearInterval(intervalId)
      intervalId = null
    }
  }
}

function getMinuteSnapshot(): number {
  return currentMinuteNow
}

export function useCountdown(airingAtUnixSeconds: number | null | undefined): string | null {
  const nowMs = useSyncExternalStore(
    subscribeMinuteClock,
    getMinuteSnapshot,
    getMinuteSnapshot,
  )
  if (!airingAtUnixSeconds) return null
  return formatAiringCountdownSync(airingAtUnixSeconds, nowMs)
}
