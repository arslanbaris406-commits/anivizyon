import { useEffect, useState } from 'react'
import { formatAiringCountdownTr } from '../utils/webPlatform'

export function useCountdown(airingAtUnixSeconds: number | null | undefined): string | null {
  const [countdownState, setCountdownState] = useState<{
    target: number
    label: string
  } | null>(null)

  useEffect(() => {
    if (!airingAtUnixSeconds) return

    let cancelled = false

    const update = async () => {
      const formatted = await formatAiringCountdownTr(airingAtUnixSeconds)
      if (!cancelled) {
        setCountdownState({ target: airingAtUnixSeconds, label: formatted })
      }
    }

    void update()
    const timer = window.setInterval(() => {
      void update()
    }, 60_000)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [airingAtUnixSeconds])

  if (!airingAtUnixSeconds) return null
  return countdownState?.target === airingAtUnixSeconds ? countdownState.label : null
}
