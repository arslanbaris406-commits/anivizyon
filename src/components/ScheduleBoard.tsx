import { Check, ListChecks, Plus } from './icons'
import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { getDisplayTitle, getPosterPlaceholderSvg } from '../data/turkishTaxonomy'
import { fetchWeeklyAiringSchedule } from '../services/anilist'
import type { AnimeItem, WeeklyScheduleEntry } from '../types/anime'
import {
  formatIstanbulClockTime,
  getIstanbulWeekBoundsSeconds,
  getIstanbulWeekday,
  getTodayIstanbulWeekday,
  warmupTemporal,
} from '../utils/webPlatform'

interface ScheduleBoardProps {
  safeMode: boolean
  myListIds: Set<number>
  onOpenDetail: (anime: AnimeItem) => void
  onPrefetchDetail?: (anime: AnimeItem) => void
  onToggleMyList: (anime: AnimeItem) => void
}

const WEEKDAYS: Array<{ iso: number; short: string; full: string }> = [
  { iso: 1, short: 'Pzt', full: 'Pazartesi' },
  { iso: 2, short: 'Sal', full: 'Salı' },
  { iso: 3, short: 'Çar', full: 'Çarşamba' },
  { iso: 4, short: 'Per', full: 'Perşembe' },
  { iso: 5, short: 'Cum', full: 'Cuma' },
  { iso: 6, short: 'Cmt', full: 'Cumartesi' },
  { iso: 7, short: 'Paz', full: 'Pazar' },
]

function formatRelativeAirStatus(
  airingAt: number,
  nowSec: number,
): { label: string; aired: boolean } {
  const diffSec = airingAt - nowSec
  if (diffSec <= 0) {
    const agoHours = Math.floor(Math.abs(diffSec) / 3600)
    if (agoHours < 1) return { label: 'Az önce yayınlandı', aired: true }
    if (agoHours < 24) return { label: `${agoHours} sa önce`, aired: true }
    return { label: 'Yayınlandı', aired: true }
  }
  const mins = Math.ceil(diffSec / 60)
  if (mins < 60) return { label: `${mins} dk kaldı`, aired: false }
  const hours = Math.floor(mins / 60)
  if (hours < 24) return { label: `${hours} sa kaldı`, aired: false }
  const days = Math.floor(hours / 24)
  return { label: `${days} gün kaldı`, aired: false }
}

export const ScheduleBoard = memo(function ScheduleBoard({
  safeMode,
  myListIds,
  onOpenDetail,
  onPrefetchDetail,
  onToggleMyList,
}: ScheduleBoardProps) {
  const dayTabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [todayIso] = useState<number>(() => getTodayIstanbulWeekday())
  const [selectedDay, setSelectedDay] = useState<number>(() => getTodayIstanbulWeekday())
  const [dayDateLabels, setDayDateLabels] = useState<Record<number, string>>({})
  const [entries, setEntries] = useState<WeeklyScheduleEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [onlyMyList, setOnlyMyList] = useState(false)
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000))

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000))
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      try {
        await warmupTemporal()
        const bounds = await getIstanbulWeekBoundsSeconds()
        if (!active) return
        setDayDateLabels(bounds.dayDateLabels)
        const res = await fetchWeeklyAiringSchedule(bounds.startSec, bounds.endSec)
        if (!active) return
        setEntries(res.items)
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  const entriesByDay = useMemo(() => {
    const map: Record<number, WeeklyScheduleEntry[]> = {
      1: [],
      2: [],
      3: [],
      4: [],
      5: [],
      6: [],
      7: [],
    }
    for (const entry of entries) {
      if (onlyMyList && !myListIds.has(entry.anime.id)) continue
      const isoDay = getIstanbulWeekday(entry.airingAt)
      map[isoDay].push(entry)
    }
    return map
  }, [entries, onlyMyList, myListIds])

  const dayEntries = useMemo(
    () => entriesByDay[selectedDay] ?? [],
    [entriesByDay, selectedDay],
  )
  const activeDayMeta = WEEKDAYS.find((d) => d.iso === selectedDay) ?? WEEKDAYS[0]

  // Warm cover & banner images for the active day so thumbnails and modal headers open instantly
  useEffect(() => {
    for (const entry of dayEntries) {
      if (entry.anime.coverImage && /^https?:\/\//.test(entry.anime.coverImage)) {
        const img = new Image()
        img.decoding = 'async'
        img.src = entry.anime.coverImage
      }
      if (entry.anime.bannerImage && /^https?:\/\//.test(entry.anime.bannerImage)) {
        const b = new Image()
        b.decoding = 'async'
        b.src = entry.anime.bannerImage
      }
    }
  }, [dayEntries])

  const handleDayKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let next = idx
    if (event.key === 'ArrowRight') next = (idx + 1) % WEEKDAYS.length
    else if (event.key === 'ArrowLeft') next = (idx - 1 + WEEKDAYS.length) % WEEKDAYS.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = WEEKDAYS.length - 1
    else return

    event.preventDefault()
    const targetDay = WEEKDAYS[next]
    setSelectedDay(targetDay.iso)
    const btn = dayTabRefs.current[next]
    btn?.focus()
    btn?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Clean Single-Row Day Strip + Minimal Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div
          role="tablist"
          aria-label="Haftanın günleri"
          className="hub-tablist flex flex-1 items-center gap-1 overflow-x-auto"
        >
          {WEEKDAYS.map((day, idx) => {
            const isSelected = selectedDay === day.iso
            const isToday = todayIso === day.iso
            const count = entriesByDay[day.iso]?.length ?? 0

            return (
              <button
                key={day.iso}
                ref={(el) => {
                  dayTabRefs.current[idx] = el
                }}
                id={`sched-day-${day.iso}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onKeyDown={(e) => handleDayKeyDown(e, idx)}
                onClick={(e) => {
                  setSelectedDay(day.iso)
                  e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
                }}
                className={`hub-tab relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold fluid-transition ${
                  isSelected
                    ? 'bg-white/[0.08] text-white'
                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                }`}
              >
                <span>{day.short}</span>
                {isToday && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-rose-400"
                    title="Bugün"
                    aria-label="Bugün"
                  />
                )}
                {!loading && count > 0 && (
                  <span className="text-[10px] font-medium text-slate-500">
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          aria-pressed={onlyMyList}
          onClick={() => setOnlyMyList((prev) => !prev)}
          className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium fluid-transition ${
            onlyMyList
              ? 'border-rose-400/60 bg-rose-500/18 text-white'
              : 'border-white/10 bg-transparent text-slate-300 hover:border-white/20 hover:text-white'
          }`}
        >
          <ListChecks size={14} weight="light" aria-hidden="true" />
          <span>Listem</span>
        </button>
      </div>

      {/* Subtle Active Day Meta Line */}
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <p className="font-medium text-slate-200">
          {activeDayMeta.full}
          {dayDateLabels[selectedDay] ? ` • ${dayDateLabels[selectedDay]}` : ''}
          {selectedDay === todayIso ? ' (Bugün)' : ''}
        </p>
        <span className="text-slate-500">
          {loading ? 'Yükleniyor...' : `${dayEntries.length} bölüm • TSİ`}
        </span>
      </div>

      {/* Clean Scannable Time-Row Timetable (No Heavy Card Clutter) */}
      {loading ? (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[74px] animate-pulse rounded-xl bg-white/[0.03]"
            />
          ))}
        </div>
      ) : dayEntries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 py-10 text-center">
          <p className="text-xs text-slate-400">
            {onlyMyList
              ? 'Bu gün listendeki animelerden yeni bölüm yok.'
              : 'Bu gün için planlanmış yayın bulunamadı.'}
          </p>
          {onlyMyList && (
            <button
              type="button"
              onClick={() => setOnlyMyList(false)}
              className="mt-2.5 cursor-pointer text-xs font-semibold text-rose-300 underline underline-offset-4 hover:text-rose-200"
            >
              Tüm yayınları göster
            </button>
          )}
        </div>
      ) : (
        <div
          key={selectedDay}
          role="tabpanel"
          aria-labelledby={`sched-day-${selectedDay}`}
          className="panel-animate grid grid-cols-1 gap-2 md:grid-cols-2"
        >
          {dayEntries.map((entry) => {
            const title = getDisplayTitle(entry.anime)
            const clock = formatIstanbulClockTime(entry.airingAt)
            const rel = formatRelativeAirStatus(entry.airingAt, nowSec)
            const inList = myListIds.has(entry.anime.id)
            const shouldBlur = safeMode && entry.anime.isEcchi

            return (
              <article
                key={entry.id}
                onPointerEnter={() => onPrefetchDetail?.(entry.anime)}
                onPointerDown={() => onPrefetchDetail?.(entry.anime)}
                className="anime-card group flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5 fluid-transition hover:border-white/20 hover:bg-white/[0.05]"
              >
                {/* Clean TSİ Clock Column */}
                <div className="flex w-13 shrink-0 flex-col items-center">
                  <span className="font-mono text-sm font-bold tabular-nums text-white">
                    {clock}
                  </span>
                  <span
                    className={`mt-1 h-1.5 w-1.5 rounded-full ${
                      rel.aired ? 'bg-emerald-400/80' : 'bg-rose-400/85'
                    }`}
                    aria-hidden="true"
                  />
                </div>

                {/* Crisp Mini Poster (Immediate Load + Multi-Step Fallback) */}
                <div className="h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-900">
                  <img
                    src={
                      entry.anime.coverImage ||
                      entry.anime.bannerImage ||
                      getPosterPlaceholderSvg(title)
                    }
                    alt={title}
                    width={40}
                    height={56}
                    decoding="async"
                    onError={(e) => {
                      const img = e.currentTarget
                      const step = img.dataset.fallbackStep ?? '0'
                      if (
                        step === '0' &&
                        entry.anime.coverImage &&
                        /^https?:\/\//.test(entry.anime.coverImage)
                      ) {
                        img.dataset.fallbackStep = '1'
                        img.src = `/api/img-proxy?url=${encodeURIComponent(entry.anime.coverImage)}`
                        return
                      }
                      if (step !== '2' && entry.anime.bannerImage) {
                        img.dataset.fallbackStep = '2'
                        img.src = entry.anime.bannerImage
                        return
                      }
                      img.dataset.fallbackStep = '3'
                      img.src = getPosterPlaceholderSvg(title)
                    }}
                    className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                      shouldBlur ? 'scale-110 blur-sm' : ''
                    }`}
                  />
                </div>

                {/* Title & Episode Info */}
                <div className="min-w-0 flex-1">
                  <h3>
                    <button
                      type="button"
                      onClick={() => onOpenDetail(entry.anime)}
                      className="card-link line-clamp-1 cursor-pointer text-left text-[13px] font-semibold text-slate-100 group-hover:text-white"
                    >
                      {title}
                    </button>
                  </h3>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">
                    <span className="font-medium text-slate-300">
                      {entry.episode}. Bölüm
                    </span>
                    <span className="mx-1.5 text-slate-600">•</span>
                    <span className={rel.aired ? 'text-emerald-400/90' : 'text-slate-400'}>
                      {rel.label}
                    </span>
                  </p>
                </div>

                {/* Single Quiet List Button */}
                <button
                  type="button"
                  onClick={() => onToggleMyList(entry.anime)}
                  aria-label={inList ? `${title} listemde` : `${title} listeme ekle`}
                  title={inList ? 'Listemden çıkar' : 'Listeme ekle'}
                  className={`card-action inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border fluid-transition active:scale-95 ${
                    inList
                      ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/10 bg-transparent text-slate-400 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {inList ? (
                    <Check size={13} weight="bold" aria-hidden="true" />
                  ) : (
                    <Plus size={13} weight="bold" aria-hidden="true" />
                  )}
                </button>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
})
