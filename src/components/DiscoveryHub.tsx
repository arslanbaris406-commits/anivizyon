import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarDots,
  Check,
  CheckCircle,
  Clock,
  DiceFive,
  DotsSixVertical,
  DownloadSimple,
  Eye,
  ListChecks,
  MicrophoneStage,
  Minus,
  Plus,
  Scales,
  Star,
  Trash,
} from './icons'
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { SiteThemeId } from '../data/themes'
import {
  getDisplayTitle,
  getPosterPlaceholderSvg,
  translateFormat,
  translateGenre,
} from '../data/turkishTaxonomy'
import { fetchWeeklyAiringSchedule } from '../services/anilist'
import type {
  AnimeItem,
  ExploreSubMode,
  HubTabId,
  WatchProgressEntry,
  WatchStatus,
  WeeklyScheduleEntry,
} from '../types/anime'
import { exportTop10RankingPng } from '../utils/exportTop10Poster'
import {
  formatIstanbulClockTime,
  getIstanbulWeekBoundsSeconds,
  getIstanbulWeekday,
  getTodayIstanbulWeekday,
  warmupTemporal,
} from '../utils/webPlatform'
import { CastAndOstPanel } from './CastAndOstPanel'
import { ExploreToolsPanel } from './ExploreToolsPanel'
import { WhatToWatchPanel } from './WhatToWatchPanel'

interface DiscoveryHubProps {
  siteTheme: SiteThemeId
  activeTab: HubTabId
  castInitialAnimeId: number | null
  exploreInitialSubMode: ExploreSubMode
  exploreInitialStudio: string | null
  onSelectTab: (tab: HubTabId) => void
  onBackHome: () => void
  safeMode: boolean
  myList: AnimeItem[]
  myListIds: Set<number>
  watchProgress: Record<number, WatchProgressEntry>
  quickSuggestions: AnimeItem[]
  onOpenDetail: (anime: AnimeItem) => void
  onSelectAnimeById: (id: number) => void
  onToggleMyList: (anime: AnimeItem) => void
  onRemoveFromMyList: (animeId: number) => void
  onMoveMyList: (index: number, direction: -1 | 1) => void
  onReorderMyList: (fromIndex: number, toIndex: number) => void
  onUpdateWatchStatus: (anime: AnimeItem, status: WatchStatus) => void
  onStepEpisode: (anime: AnimeItem, delta: number) => void
  onNotify: (msg: string) => void
}

const HUB_TABS: Array<{
  id: HubTabId
  label: string
  shortLabel: string
  subtitle: string
}> = [
  {
    id: 'schedule',
    label: 'Haftalık Yayın Takvimi',
    shortLabel: 'Yayın Takvimi',
    subtitle: 'Türkiye saatiyle (TSİ) saat saat yeni bölümler',
  },
  {
    id: 'picker',
    label: 'Ne İzlesem?',
    shortLabel: 'Ne İzlesem?',
    subtitle: 'Tarz & atmosfere veya izlediğin animeye en benzer serileri keşfet',
  },
  {
    id: 'cast',
    label: 'Kadro & Opening Müzikleri',
    shortLabel: 'Kadro & OST',
    subtitle: 'Anime seç, ana kadro seslendirmenlerini ve OP/ED listesini gör',
  },
  {
    id: 'explore',
    label: 'Kıyasla, Stüdyo & Arşiv',
    shortLabel: 'Kıyasla & Arşiv',
    subtitle: '2 animeyi yan yana kıyasla, stüdyoları ve sezon arşivini keşfet',
  },
  {
    id: 'mylist',
    label: 'Listem & Bölüm Takibi',
    shortLabel: 'Listem',
    subtitle: 'Basılı tutup sürükleyerek sırala, +1 bölüm takip et ve PNG indir',
  },
]

const WEEKDAYS: Array<{ iso: number; short: string; full: string }> = [
  { iso: 1, short: 'Pzt', full: 'Pazartesi' },
  { iso: 2, short: 'Sal', full: 'Salı' },
  { iso: 3, short: 'Çar', full: 'Çarşamba' },
  { iso: 4, short: 'Per', full: 'Perşembe' },
  { iso: 5, short: 'Cum', full: 'Cuma' },
  { iso: 6, short: 'Cmt', full: 'Cumartesi' },
  { iso: 7, short: 'Paz', full: 'Pazar' },
]

const STATUS_META: Record<
  WatchStatus,
  { label: string; activeClass: string; badgeClass: string }
> = {
  watching: {
    label: 'İzliyorum',
    activeClass: 'border-rose-400/75 bg-rose-500/25 text-white',
    badgeClass: 'border-rose-400/35 bg-rose-500/15 text-rose-200',
  },
  plan: {
    label: 'İzleyeceğim',
    activeClass: 'border-sky-400/75 bg-sky-500/25 text-white',
    badgeClass: 'border-sky-400/35 bg-sky-500/15 text-sky-200',
  },
  completed: {
    label: 'Tamamladım',
    activeClass: 'border-emerald-400/75 bg-emerald-500/25 text-white',
    badgeClass: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
  },
}

function formatRelativeAirStatus(airingAt: number, nowSec: number): {
  label: string
  aired: boolean
} {
  const diffSec = airingAt - nowSec
  if (diffSec <= 0) {
    const agoMin = Math.floor(Math.abs(diffSec) / 60)
    if (agoMin < 60) return { label: `${Math.max(1, agoMin)} dk önce yayınlandı`, aired: true }
    const agoHours = Math.floor(agoMin / 60)
    if (agoHours < 24) return { label: `${agoHours} sa önce yayınlandı`, aired: true }
    return { label: 'Bu hafta yayınlandı', aired: true }
  }
  const mins = Math.ceil(diffSec / 60)
  if (mins < 60) return { label: `${mins} dk kaldı`, aired: false }
  const hours = Math.floor(mins / 60)
  const remMins = mins % 60
  if (hours < 24) {
    return {
      label: remMins > 0 ? `${hours} sa ${remMins} dk kaldı` : `${hours} sa kaldı`,
      aired: false,
    }
  }
  const days = Math.floor(hours / 24)
  const remHours = hours % 24
  return {
    label: remHours > 0 ? `${days} gün ${remHours} sa kaldı` : `${days} gün kaldı`,
    aired: false,
  }
}

export const DiscoveryHub = memo(function DiscoveryHub({
  siteTheme,
  activeTab,
  castInitialAnimeId,
  exploreInitialSubMode,
  exploreInitialStudio,
  onSelectTab,
  onBackHome,
  safeMode,
  myList,
  myListIds,
  watchProgress,
  quickSuggestions,
  onOpenDetail,
  onSelectAnimeById,
  onToggleMyList,
  onRemoveFromMyList,
  onMoveMyList,
  onReorderMyList,
  onUpdateWatchStatus,
  onStepEpisode,
  onNotify,
}: DiscoveryHubProps) {
  const hubTabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const dayTabRefs = useRef<Array<HTMLButtonElement | null>>([])

  // ── 1. Weekly Airing Schedule state ──────────────────────────────────────────
  const [todayIso] = useState<number>(() => getTodayIstanbulWeekday())
  const [selectedDay, setSelectedDay] = useState<number>(() => getTodayIstanbulWeekday())
  const [dayDateLabels, setDayDateLabels] = useState<Record<number, string>>({})
  const [scheduleEntries, setScheduleEntries] = useState<WeeklyScheduleEntry[]>([])
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [scheduleLoaded, setScheduleLoaded] = useState(false)
  const [onlyMyListSchedule, setOnlyMyListSchedule] = useState(false)
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000))

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000))
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (activeTab !== 'schedule' || scheduleLoaded) return
    let active = true

    const loadSchedule = async () => {
      setScheduleLoading(true)
      try {
        await warmupTemporal()
        const bounds = await getIstanbulWeekBoundsSeconds()
        if (!active) return
        setDayDateLabels(bounds.dayDateLabels)
        const res = await fetchWeeklyAiringSchedule(bounds.startSec, bounds.endSec)
        if (!active) return
        setScheduleEntries(res.items)
        setScheduleLoaded(true)
      } finally {
        if (active) setScheduleLoading(false)
      }
    }

    void loadSchedule()
    return () => {
      active = false
    }
  }, [activeTab, scheduleLoaded])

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
    for (const entry of scheduleEntries) {
      if (onlyMyListSchedule && !myListIds.has(entry.anime.id)) continue
      const isoDay = getIstanbulWeekday(entry.airingAt)
      map[isoDay].push(entry)
    }
    return map
  }, [scheduleEntries, onlyMyListSchedule, myListIds])

  const currentDayEntries = useMemo(
    () => entriesByDay[selectedDay] ?? [],
    [entriesByDay, selectedDay],
  )

  // Group active day's schedule by Istanbul broadcast time slot (HH:mm) for cleaner Broadcast Timeline UI
  const timeGroupedEntries = useMemo(() => {
    const groups: Array<{ time: string; items: WeeklyScheduleEntry[] }> = []
    const byTime = new Map<string, WeeklyScheduleEntry[]>()
    for (const entry of currentDayEntries) {
      const clock = formatIstanbulClockTime(entry.airingAt)
      let bucket = byTime.get(clock)
      if (!bucket) {
        bucket = []
        byTime.set(clock, bucket)
        groups.push({ time: clock, items: bucket })
      }
      bucket.push(entry)
    }
    return groups
  }, [currentDayEntries])

  // ── 2. My List & Episode Tracker + Press-and-Hold Drag-and-Drop ─────────────
  const [statusFilter, setStatusFilter] = useState<'all' | WatchStatus>('all')
  const [exportingPng, setExportingPng] = useState(false)
  const [liveAnnouncement, setLiveAnnouncement] = useState('')

  const listStats = useMemo(() => {
    let watching = 0
    let plan = 0
    let completed = 0
    let totalEpisodes = 0
    for (const item of myList) {
      const entry = watchProgress[item.id]
      const status: WatchStatus = entry?.status ?? 'watching'
      if (status === 'watching') watching += 1
      else if (status === 'plan') plan += 1
      else completed += 1
      totalEpisodes += entry?.watchedEpisodes ?? 0
    }
    return { total: myList.length, watching, plan, completed, totalEpisodes }
  }, [myList, watchProgress])

  const filteredMyList = useMemo(() => {
    return myList
      .map((anime, originalIndex) => ({
        anime,
        originalIndex,
        progress: watchProgress[anime.id] ?? {
          status: 'watching' as WatchStatus,
          watchedEpisodes: 0,
          updatedAt: 0,
        },
      }))
      .filter((row) =>
        statusFilter === 'all' ? true : row.progress.status === statusFilter,
      )
  }, [myList, watchProgress, statusFilter])

  // Press-and-hold pointer drag-and-drop (per drag-and-drop guide: pointer capture, layout midpoints, data-drop marker, FLIP)
  const sortableListRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef<Map<number, HTMLDivElement>>(new Map())
  const [draggingAnimeId, setDraggingAnimeId] = useState<number | null>(null)
  const dragStateRef = useRef<{
    pointerId: number
    animeId: number
    fromFilteredIdx: number
    fromOriginalIdx: number
    startClientY: number
    startScrollY: number
    targetSlotIdx: number
    handleEl: HTMLElement
    itemEl: HTMLDivElement
  } | null>(null)
  const pendingFlipRectsRef = useRef<Map<number, DOMRect> | null>(null)

  const clearDropMarker = useCallback(() => {
    const listEl = sortableListRef.current
    if (!listEl) return
    listEl.removeAttribute('data-drop')
    listEl.style.removeProperty('--drop-x')
    listEl.style.removeProperty('--drop-y')
    listEl.style.removeProperty('--drop-w')
    listEl.style.removeProperty('--drop-h')
  }, [])

  const updateDropSlotAndMarker = useCallback(
    (clientY: number) => {
      const drag = dragStateRef.current
      const listEl = sortableListRef.current
      if (!drag || !listEl) return

      const listRect = listEl.getBoundingClientRect()
      const clampedY = Math.max(listRect.top, Math.min(listRect.bottom, clientY))
      const relY = clampedY - listRect.top - listEl.clientTop + listEl.scrollTop

      const rowEls = filteredMyList
        .map((r) => rowRefs.current.get(r.anime.id))
        .filter((el): el is HTMLDivElement => Boolean(el))

      let slotIdx = rowEls.length
      for (let i = 0; i < rowEls.length; i++) {
        const el = rowEls[i]
        const midpoint = el.offsetTop + el.offsetHeight / 2
        if (relY < midpoint) {
          slotIdx = i
          break
        }
      }

      drag.targetSlotIdx = slotIdx

      // Skip no-op drops (item's own current slot or immediately after itself)
      if (slotIdx === drag.fromFilteredIdx || slotIdx === drag.fromFilteredIdx + 1) {
        clearDropMarker()
        return
      }

      // Compute exact fixed drop line coordinates centered in the gap between neighbors
      let lineY = listRect.top
      if (slotIdx === 0 && rowEls[0]) {
        lineY = rowEls[0].getBoundingClientRect().top - 6
      } else if (slotIdx >= rowEls.length && rowEls[rowEls.length - 1]) {
        lineY = rowEls[rowEls.length - 1].getBoundingClientRect().bottom + 6
      } else if (rowEls[slotIdx - 1] && rowEls[slotIdx]) {
        const prevBottom = rowEls[slotIdx - 1].getBoundingClientRect().bottom
        const nextTop = rowEls[slotIdx].getBoundingClientRect().top
        lineY = (prevBottom + nextTop) / 2
      }

      listEl.setAttribute('data-drop', 'true')
      listEl.style.setProperty('--drop-x', `${listRect.left + 8}px`)
      listEl.style.setProperty('--drop-y', `${lineY}px`)
      listEl.style.setProperty('--drop-w', `${Math.max(0, listRect.width - 16)}px`)
      listEl.style.setProperty('--drop-h', '3px')
    },
    [filteredMyList, clearDropMarker],
  )

  const finishDrag = useCallback(
    (commit: boolean) => {
      const drag = dragStateRef.current
      if (!drag) return
      dragStateRef.current = null
      document.documentElement.classList.remove('is-dragging-list')
      clearDropMarker()

      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

      if (!commit) {
        const releasedRect = drag.itemEl.getBoundingClientRect()
        drag.itemEl.style.translate = ''
        setDraggingAnimeId(null)
        if (!prefersReduced) {
          const finalRect = drag.itemEl.getBoundingClientRect()
          const dx = releasedRect.left - finalRect.left
          const dy = releasedRect.top - finalRect.top
          if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
            drag.itemEl.animate(
              [{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }],
              { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
            )
          }
        }
        setLiveAnnouncement('Sıralama iptal edildi.')
        return
      }

      const { fromFilteredIdx, fromOriginalIdx, targetSlotIdx } = drag
      const isNoOp =
        targetSlotIdx === fromFilteredIdx || targetSlotIdx === fromFilteredIdx + 1

      if (isNoOp) {
        drag.itemEl.style.translate = ''
        setDraggingAnimeId(null)
        return
      }

      // Record rects before DOM reorder for FLIP animation
      if (!prefersReduced) {
        const rects = new Map<number, DOMRect>()
        for (const [id, el] of rowRefs.current.entries()) {
          rects.set(id, el.getBoundingClientRect())
        }
        pendingFlipRectsRef.current = rects
      }

      drag.itemEl.style.translate = ''
      setDraggingAnimeId(null)

      // Map filtered targetSlotIdx back to original myList index
      const destFilteredIdx =
        targetSlotIdx > fromFilteredIdx ? targetSlotIdx - 1 : targetSlotIdx
      const destRow = filteredMyList[destFilteredIdx]
      const toOriginalIdx = destRow ? destRow.originalIndex : myList.length - 1

      if (toOriginalIdx !== fromOriginalIdx) {
        onReorderMyList(fromOriginalIdx, toOriginalIdx)
        const movedAnime = filteredMyList[fromFilteredIdx]?.anime
        if (movedAnime) {
          setLiveAnnouncement(
            `${getDisplayTitle(movedAnime)} ${toOriginalIdx + 1}. sıraya taşındı.`,
          )
        }
      }
    },
    [clearDropMarker, filteredMyList, myList.length, onReorderMyList],
  )

  // FLIP animation right after myList order commits
  useEffect(() => {
    const prevRects = pendingFlipRectsRef.current
    if (!prevRects) return
    pendingFlipRectsRef.current = null

    for (const [id, prevRect] of prevRects.entries()) {
      const el = rowRefs.current.get(id)
      if (!el) continue
      el.getAnimations().forEach((a) => a.finish())
      const nextRect = el.getBoundingClientRect()
      const dx = prevRect.left - nextRect.left
      const dy = prevRect.top - nextRect.top
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], {
          duration: 260,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        })
      }
    }
  }, [myList])

  // Global document listeners during active drag (single pointerId + Escape cancel)
  useEffect(() => {
    if (draggingAnimeId === null) return

    const onPointerMove = (event: PointerEvent) => {
      const drag = dragStateRef.current
      if (!drag || event.pointerId !== drag.pointerId) return
      const scrollDeltaY = window.scrollY - drag.startScrollY
      const dy = event.clientY - drag.startClientY + scrollDeltaY
      drag.itemEl.style.translate = `0px ${dy}px`
      updateDropSlotAndMarker(event.clientY)
    }

    const onPointerUp = (event: PointerEvent) => {
      const drag = dragStateRef.current
      if (!drag || event.pointerId !== drag.pointerId) return
      finishDrag(true)
    }

    const onPointerCancel = (event: PointerEvent) => {
      const drag = dragStateRef.current
      if (!drag || event.pointerId !== drag.pointerId) return
      finishDrag(false)
    }

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        finishDrag(false)
      }
    }

    document.addEventListener('pointermove', onPointerMove)
    document.addEventListener('pointerup', onPointerUp)
    document.addEventListener('pointercancel', onPointerCancel)
    window.addEventListener('keydown', onKeyDown)

    return () => {
      document.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('pointerup', onPointerUp)
      document.removeEventListener('pointercancel', onPointerCancel)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [draggingAnimeId, updateDropSlotAndMarker, finishDrag])

  const handleDragPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    animeId: number,
    filteredIdx: number,
    originalIdx: number,
  ) => {
    if (event.button !== 0 || dragStateRef.current) return
    const itemEl = rowRefs.current.get(animeId)
    if (!itemEl) return

    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    document.documentElement.classList.add('is-dragging-list')

    dragStateRef.current = {
      pointerId: event.pointerId,
      animeId,
      fromFilteredIdx: filteredIdx,
      fromOriginalIdx: originalIdx,
      startClientY: event.clientY,
      startScrollY: window.scrollY,
      targetSlotIdx: filteredIdx,
      handleEl: event.currentTarget,
      itemEl,
    }
    setDraggingAnimeId(animeId)
    updateDropSlotAndMarker(event.clientY)
  }

  const handleExportPng = async () => {
    if (myList.length === 0 || exportingPng) return
    setExportingPng(true)
    try {
      const ok = await exportTop10RankingPng(myList, undefined, siteTheme)
      if (ok) {
        onNotify(`Top ${Math.min(10, myList.length)} PNG afişin indirildi!`)
      } else {
        onNotify('PNG oluşturulamadı, tekrar dene.')
      }
    } finally {
      setExportingPng(false)
    }
  }

  // ── Accessible keyboard navigation for both tablists (per tabs guide) ───────
  const handleHubTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let next = idx
    if (event.key === 'ArrowRight') next = (idx + 1) % HUB_TABS.length
    else if (event.key === 'ArrowLeft') next = (idx - 1 + HUB_TABS.length) % HUB_TABS.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = HUB_TABS.length - 1
    else return

    event.preventDefault()
    const target = HUB_TABS[next]
    onSelectTab(target.id)
    const btn = hubTabRefs.current[next]
    btn?.focus()
    btn?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  const handleDayTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number) => {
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

  const activeHubMeta = HUB_TABS.find((t) => t.id === activeTab) ?? HUB_TABS[0]

  return (
    <section
      aria-label="Keşif ve Takip Merkezi"
      className="mx-auto min-h-[calc(100dvh-140px)] max-w-6xl px-4 pb-16 pt-6"
    >
      {/* Polite screen-reader live region for reorder announcements */}
      <div className="sr-only" aria-live="polite" role="status">
        {liveAnnouncement}
      </div>

      {/* Top Bar: Back to Home + Heading + 4 Hub Tabs */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3.5 text-xs font-semibold text-slate-200 fluid-transition hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-white"
          >
            <ArrowLeft size={14} weight="bold" aria-hidden="true" />
            <span>Ana Sayfa</span>
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-white md:text-3xl">
              {activeHubMeta.label}
            </h1>
            <p className="text-xs text-slate-400">{activeHubMeta.subtitle}</p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Keşif Merkezi sekmeleri"
          className="hub-tablist flex items-center gap-1 overflow-x-auto rounded-2xl border border-white/12 bg-white/[0.035] p-1"
        >
          {HUB_TABS.map((tab, idx) => {
            const isSelected = tab.id === activeTab
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  hubTabRefs.current[idx] = el
                }}
                id={`hub-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onKeyDown={(e) => handleHubTabKeyDown(e, idx)}
                onClick={(e) => {
                  onSelectTab(tab.id)
                  e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
                }}
                className={`hub-tab relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold fluid-transition ${
                  isSelected
                    ? 'bg-rose-500/18 text-white'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                {tab.id === 'schedule' && (
                  <CalendarDots size={15} weight="light" aria-hidden="true" />
                )}
                {tab.id === 'picker' && (
                  <DiceFive size={15} weight="light" aria-hidden="true" />
                )}
                {tab.id === 'cast' && (
                  <MicrophoneStage size={15} weight="light" aria-hidden="true" />
                )}
                {tab.id === 'explore' && (
                  <Scales size={15} weight="light" aria-hidden="true" />
                )}
                {tab.id === 'mylist' && (
                  <ListChecks size={15} weight="light" aria-hidden="true" />
                )}
                <span>{tab.shortLabel}</span>
                {tab.id === 'mylist' && myList.length > 0 && (
                  <span className="rounded-md bg-violet-500/30 px-1.5 py-0.5 text-[10px] font-bold text-violet-100">
                    {myList.length}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          TAB PANEL 1: HAFTALIK YAYIN TAKVİMİ (SAAT AKIŞLI YENİ TASARIM)
      ════════════════════════════════════════════════════════════════════════ */}
      <div
        role="tabpanel"
        aria-labelledby="hub-tab-schedule"
        hidden={activeTab !== 'schedule'}
      >
        <div className="bezel-outer">
          <div className="bezel-inner p-4 sm:p-6">
            {/* Weekday Tablist + Only My List toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div
                role="tablist"
                aria-label="Haftanın günleri (Türkiye saati)"
                className="hub-tablist flex flex-1 items-center gap-1.5 overflow-x-auto pb-1"
              >
                {WEEKDAYS.map((day, idx) => {
                  const isSelected = selectedDay === day.iso
                  const isToday = todayIso === day.iso
                  const count = entriesByDay[day.iso]?.length ?? 0
                  const dateLabel = dayDateLabels[day.iso]

                  return (
                    <button
                      key={day.iso}
                      ref={(el) => {
                        dayTabRefs.current[idx] = el
                      }}
                      id={`day-tab-${day.iso}`}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      tabIndex={isSelected ? 0 : -1}
                      onKeyDown={(e) => handleDayTabKeyDown(e, idx)}
                      onClick={(e) => {
                        setSelectedDay(day.iso)
                        e.currentTarget.scrollIntoView({
                          block: 'nearest',
                          inline: 'nearest',
                        })
                      }}
                      className={`hub-tab relative flex min-w-[88px] shrink-0 cursor-pointer flex-col items-center rounded-xl border px-3 py-2 text-center fluid-transition ${
                        isSelected
                          ? 'border-rose-400/65 bg-rose-500/20 text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:bg-white/[0.07] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold">{day.short}</span>
                        {isToday && (
                          <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-emerald-200">
                            Bugün
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                        {dateLabel && <span>{dateLabel}</span>}
                        {!scheduleLoading && (
                          <span className="rounded bg-white/10 px-1 text-[9px] font-semibold text-slate-200">
                            {count}
                          </span>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                aria-pressed={onlyMyListSchedule}
                onClick={() => setOnlyMyListSchedule((prev) => !prev)}
                className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold fluid-transition ${
                  onlyMyListSchedule
                    ? 'border-violet-400/65 bg-violet-500/25 text-white'
                    : 'border-white/12 bg-white/[0.04] text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                <ListChecks size={14} weight="light" aria-hidden="true" />
                <span>Sadece Listem</span>
              </button>
            </div>

            {/* Active Day Header */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock size={16} weight="light" className="text-rose-400" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-white">
                  {WEEKDAYS.find((d) => d.iso === selectedDay)?.full} Yayın Akışı
                  {dayDateLabels[selectedDay] ? ` • ${dayDateLabels[selectedDay]}` : ''}
                </h2>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                  Türkiye Saati (TSİ / UTC+3)
                </span>
              </div>
              <span className="text-xs font-medium text-slate-400">
                {currentDayEntries.length} bölüm • {timeGroupedEntries.length} yayın saati
              </span>
            </div>

            {/* Redesigned Time-Grouped Broadcast Timeline */}
            {scheduleLoading ? (
              <div className="mt-5 flex flex-col gap-3">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-24 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]"
                  />
                ))}
              </div>
            ) : timeGroupedEntries.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-10 text-center">
                <p className="text-sm font-medium text-slate-200">
                  {onlyMyListSchedule
                    ? 'Bu gün listendeki animelerden yeni bölüm görünmüyor.'
                    : 'Bu gün için planlanmış popüler yayın bulunamadı.'}
                </p>
                {onlyMyListSchedule && (
                  <button
                    type="button"
                    onClick={() => setOnlyMyListSchedule(false)}
                    className="mt-3 cursor-pointer rounded-xl border border-rose-400/50 bg-rose-500/20 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-500/30"
                  >
                    Tüm Yayınları Göster
                  </button>
                )}
              </div>
            ) : (
              <div className="relative mt-5 flex flex-col gap-5">
                {/* Vertical Timeline Spine */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-3 left-[46px] top-3 hidden w-px bg-gradient-to-b from-rose-500/60 via-violet-500/35 to-white/5 sm:block"
                />

                {timeGroupedEntries.map((slot) => (
                  <div
                    key={slot.time}
                    className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-5"
                  >
                    {/* Left Time Column */}
                    <div className="relative flex shrink-0 items-center gap-2.5 sm:w-[92px] sm:flex-col sm:items-center sm:pt-2">
                      <span className="inline-flex items-center justify-center rounded-xl border border-rose-400/45 bg-[#151326] px-2.5 py-1 font-mono text-xs font-extrabold tabular-nums text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.2)]">
                        {slot.time}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400">
                        {slot.items.length} yayın
                      </span>
                    </div>

                    {/* Right Broadcast Cards for this hour */}
                    <div className="grid flex-1 gap-2.5 md:grid-cols-2">
                      {slot.items.map((entry) => {
                        const title = getDisplayTitle(entry.anime)
                        const rel = formatRelativeAirStatus(entry.airingAt, nowSec)
                        const inList = myListIds.has(entry.anime.id)
                        const shouldBlur = safeMode && entry.anime.isEcchi

                        return (
                          <article
                            key={entry.id}
                            className="anime-card group flex items-center gap-3.5 rounded-2xl border border-white/10 bg-gradient-to-r from-[#13182b]/95 to-[#0e1222]/95 p-3 fluid-transition"
                          >
                            <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-xl border border-white/12 bg-slate-900">
                              <img
                                src={entry.anime.coverImage}
                                alt={title}
                                loading="lazy"
                                decoding="async"
                                onError={(e) => {
                                  e.currentTarget.src = getPosterPlaceholderSvg(title)
                                }}
                                className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                                  shouldBlur ? 'scale-110 blur-md' : ''
                                }`}
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                                  {entry.episode}. Bölüm
                                </span>
                                {entry.anime.averageScore && (
                                  <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                    <Star size={10} weight="fill" aria-hidden="true" />
                                    %{entry.anime.averageScore}
                                  </span>
                                )}
                                <span
                                  className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                    rel.aired
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : 'bg-sky-500/15 text-sky-200'
                                  }`}
                                >
                                  {rel.label}
                                </span>
                              </div>

                              <h3 className="mt-1 truncate text-sm font-bold text-white">
                                <button
                                  type="button"
                                  onClick={() => onOpenDetail(entry.anime)}
                                  className="card-link cursor-pointer text-left hover:text-rose-200"
                                >
                                  {title}
                                </button>
                              </h3>

                              <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                                <span className="truncate">
                                  {entry.anime.studios[0] ?? translateFormat(entry.anime.format)}
                                </span>
                                {entry.anime.genres[0] && (
                                  <>
                                    <span className="opacity-40">•</span>
                                    <span className="truncate">
                                      {entry.anime.genres
                                        .slice(0, 2)
                                        .map(translateGenre)
                                        .join(', ')}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => onToggleMyList(entry.anime)}
                              aria-label={inList ? `${title} listemde` : `${title} listeme ekle`}
                              title={inList ? 'Listemden çıkar' : 'Listeme ekle'}
                              className={`card-action inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border fluid-transition ${
                                inList
                                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                                  : 'border-white/15 bg-white/[0.06] text-slate-200 hover:border-rose-400/60 hover:bg-rose-500/20 hover:text-white'
                              }`}
                            >
                              {inList ? (
                                <Check size={14} weight="bold" aria-hidden="true" />
                              ) : (
                                <Plus size={14} weight="bold" aria-hidden="true" />
                              )}
                            </button>
                          </article>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          TAB PANEL 2: "NE İZLESEM?" (RUH HALİ + SEÇTİĞİN ANİMEYE EN BENZERLER)
      ════════════════════════════════════════════════════════════════════════ */}
      <div
        role="tabpanel"
        aria-labelledby="hub-tab-picker"
        hidden={activeTab !== 'picker'}
      >
        {activeTab === 'picker' && (
          <WhatToWatchPanel
            safeMode={safeMode}
            myList={myList}
            myListIds={myListIds}
            onOpenDetail={onOpenDetail}
            onToggleMyList={onToggleMyList}
          />
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          TAB PANEL 3: KADRO & OPENING / ENDING MÜZİKLERİ (AYRI SEKME)
      ════════════════════════════════════════════════════════════════════════ */}
      <div
        role="tabpanel"
        aria-labelledby="hub-tab-cast"
        hidden={activeTab !== 'cast'}
      >
        <CastAndOstPanel
          initialAnimeId={castInitialAnimeId}
          quickSuggestions={quickSuggestions}
          myListIds={myListIds}
          onOpenDetail={onOpenDetail}
          onSelectAnimeById={onSelectAnimeById}
          onToggleMyList={onToggleMyList}
        />
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          TAB PANEL 4: KIYASLA, STÜDYO KEŞFİ & SEZON/YIL ARŞİVİ
      ════════════════════════════════════════════════════════════════════════ */}
      <div
        role="tabpanel"
        aria-labelledby="hub-tab-explore"
        hidden={activeTab !== 'explore'}
      >
        {activeTab === 'explore' && (
          <ExploreToolsPanel
            initialSubMode={exploreInitialSubMode}
            initialStudioName={exploreInitialStudio}
            safeMode={safeMode}
            myListIds={myListIds}
            onOpenDetail={onOpenDetail}
            onToggleMyList={onToggleMyList}
          />
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          TAB PANEL 5: GELİŞMİŞ LİSTEM & BÖLÜM TAKİBİ (SÜRÜKLE-BIRAK + PNG İNDİR)
      ════════════════════════════════════════════════════════════════════════ */}
      <div
        role="tabpanel"
        aria-labelledby="hub-tab-mylist"
        hidden={activeTab !== 'mylist'}
      >
        {/* Summary Stats */}
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="text-[11px] font-medium text-slate-400">İzliyorum</p>
            <p className="mt-0.5 font-display text-2xl font-extrabold text-rose-300">
              {listStats.watching}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="text-[11px] font-medium text-slate-400">İzleyeceğim</p>
            <p className="mt-0.5 font-display text-2xl font-extrabold text-sky-300">
              {listStats.plan}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="text-[11px] font-medium text-slate-400">Tamamladım</p>
            <p className="mt-0.5 font-display text-2xl font-extrabold text-emerald-300">
              {listStats.completed}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="text-[11px] font-medium text-slate-400">İzlenen Bölüm</p>
            <p className="mt-0.5 font-display text-2xl font-extrabold text-violet-300">
              {listStats.totalEpisodes}
            </p>
          </div>
        </div>

        <div className="bezel-outer">
          <div className="bezel-inner p-4 sm:p-6">
            {/* Status Filter Pills + Drag Hint + PNG Export */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `Tümü (${listStats.total})` },
                    { id: 'watching', label: `İzliyorum (${listStats.watching})` },
                    { id: 'plan', label: `İzleyeceğim (${listStats.plan})` },
                    { id: 'completed', label: `Tamamladım (${listStats.completed})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={statusFilter === item.id}
                    onClick={() => setStatusFilter(item.id)}
                    className={`cursor-pointer rounded-xl border px-3.5 py-1.5 text-xs font-semibold fluid-transition ${
                      statusFilter === item.id
                        ? 'border-rose-400/70 bg-rose-500/20 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {myList.length > 1 && (
                  <span className="hidden items-center gap-1 text-[11px] text-slate-400 md:inline-flex">
                    <DotsSixVertical size={13} weight="bold" aria-hidden="true" />
                    <span>Tut &amp; sürükle ile sırala</span>
                  </span>
                )}
                {myList.length > 0 && (
                  <button
                    type="button"
                    disabled={exportingPng}
                    onClick={() => void handleExportPng()}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-violet-600 px-3.5 text-xs font-bold text-white shadow-[0_6px_20px_rgba(244,63,94,0.3)] fluid-transition hover:brightness-110 disabled:opacity-60"
                  >
                    <DownloadSimple size={14} weight="bold" aria-hidden="true" />
                    <span>
                      {exportingPng ? 'PNG Hazırlanıyor...' : 'Top 10 PNG İndir'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {filteredMyList.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-semibold text-white">
                  {myList.length === 0
                    ? 'Listende henüz anime yok.'
                    : 'Bu durumda kayıtlı anime bulunmuyor.'}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {myList.length === 0
                    ? 'Aşağıdaki popüler serilerden tek tıkla ekleyip bölüm takibine başlayabilirsin.'
                    : 'Başka bir durum filtresi seçebilir veya yeni anime ekleyebilirsin.'}
                </p>

                {myList.length === 0 && quickSuggestions.length > 0 && (
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {quickSuggestions.slice(0, 6).map((anime) => (
                      <button
                        key={anime.id}
                        type="button"
                        onClick={() => onToggleMyList(anime)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-slate-200 fluid-transition hover:border-rose-400/60 hover:bg-rose-500/15 hover:text-white"
                      >
                        <Plus size={13} weight="bold" aria-hidden="true" />
                        <span>{getDisplayTitle(anime)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div
                ref={sortableListRef}
                className="sortable-list mt-4 flex flex-col gap-3"
              >
                {filteredMyList.map(({ anime, originalIndex, progress }, filteredIdx) => {
                  const title = getDisplayTitle(anime)
                  const totalEps = anime.episodes
                  const watched = progress.watchedEpisodes
                  const pct =
                    totalEps && totalEps > 0
                      ? Math.min(100, Math.round((watched / totalEps) * 100))
                      : watched > 0
                        ? 35
                        : 0
                  const shouldBlur = safeMode && anime.isEcchi
                  const isLifted = draggingAnimeId === anime.id

                  const rankBadgeStyle =
                    originalIndex === 0
                      ? 'border-amber-400/65 bg-amber-500/20 text-amber-200'
                      : originalIndex === 1
                        ? 'border-slate-300/45 bg-slate-300/15 text-slate-100'
                        : originalIndex === 2
                          ? 'border-orange-400/50 bg-orange-500/20 text-orange-200'
                          : 'border-white/12 bg-white/[0.05] text-slate-300'

                  return (
                    <div
                      key={anime.id}
                      ref={(el) => {
                        if (el) rowRefs.current.set(anime.id, el)
                        else rowRefs.current.delete(anime.id)
                      }}
                      className={`sortable-item flex flex-col gap-3.5 rounded-2xl border border-white/10 bg-gradient-to-r from-[#13182b]/95 to-[#0e1222]/95 p-3.5 sm:flex-row sm:items-center ${
                        isLifted ? 'is-lifted' : ''
                      }`}
                    >
                      {/* Drag Handle + Rank + Poster + Title */}
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <button
                          type="button"
                          onPointerDown={(e) =>
                            handleDragPointerDown(e, anime.id, filteredIdx, originalIndex)
                          }
                          aria-label={`${title} sıralamasını taşımak için basılı tut ve sürükle`}
                          title="Basılı tutup yukarı veya aşağı sürükle"
                          className="drag-handle inline-flex h-10 w-7 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-400"
                        >
                          <DotsSixVertical size={17} weight="bold" aria-hidden="true" />
                        </button>

                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border font-mono text-xs font-extrabold ${rankBadgeStyle}`}
                        >
                          #{originalIndex + 1}
                        </span>

                        <button
                          type="button"
                          onClick={() => onOpenDetail(anime)}
                          className="relative h-20 w-14 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-white/12 bg-slate-900"
                        >
                          <img
                            src={anime.coverImage}
                            alt={title}
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.src = getPosterPlaceholderSvg(title)
                            }}
                            className={`h-full w-full object-cover ${
                              shouldBlur ? 'scale-110 blur-md' : ''
                            }`}
                          />
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenDetail(anime)}
                              className="cursor-pointer truncate text-left text-sm font-bold text-white hover:text-rose-300"
                            >
                              {title}
                            </button>
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${STATUS_META[progress.status].badgeClass}`}
                            >
                              {STATUS_META[progress.status].label}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            <span>{translateFormat(anime.format)}</span>
                            {anime.averageScore && (
                              <span className="inline-flex items-center gap-0.5 text-amber-300">
                                <Star size={11} weight="fill" aria-hidden="true" />
                                %{anime.averageScore}
                              </span>
                            )}
                            <span className="font-semibold text-slate-200">
                              {totalEps
                                ? `${watched} / ${totalEps} Bölüm`
                                : `${watched}. Bölüm`}
                            </span>
                          </div>

                          <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/10">
                            <div
                              className={`h-full rounded-full transition-[width] duration-300 ${
                                progress.status === 'completed'
                                  ? 'bg-emerald-400'
                                  : progress.status === 'plan'
                                    ? 'bg-sky-400'
                                    : 'bg-gradient-to-r from-rose-500 to-violet-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Controls: Status pills + Episode - / +1 + Keyboard Reorder + Delete */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
                        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
                          {(['watching', 'plan', 'completed'] as WatchStatus[]).map(
                            (st) => (
                              <button
                                key={st}
                                type="button"
                                aria-pressed={progress.status === st}
                                onClick={() => onUpdateWatchStatus(anime, st)}
                                className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold fluid-transition ${
                                  progress.status === st
                                    ? STATUS_META[st].activeClass
                                    : 'border-transparent text-slate-400 hover:text-white'
                                }`}
                              >
                                {STATUS_META[st].label}
                              </button>
                            ),
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={watched <= 0}
                            onClick={() => onStepEpisode(anime, -1)}
                            aria-label={`${title} bölüm azalt`}
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/12 bg-white/[0.05] text-slate-200 hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Minus size={13} weight="bold" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(totalEps && watched >= totalEps)}
                            onClick={() => onStepEpisode(anime, 1)}
                            aria-label={`${title} 1 bölüm ekle`}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-400/50 bg-rose-500/20 px-2.5 text-xs font-bold text-white fluid-transition hover:bg-rose-500/35 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {totalEps && watched >= totalEps ? (
                              <>
                                <CheckCircle size={13} weight="fill" aria-hidden="true" />
                                <span>Bitti</span>
                              </>
                            ) : (
                              <>
                                <Plus size={12} weight="bold" aria-hidden="true" />
                                <span>1 Böl</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={originalIndex === 0}
                            onClick={() => onMoveMyList(originalIndex, -1)}
                            aria-label="Yukarı taşı"
                            title="Yukarı taşı"
                            className="inline-flex h-8 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-35"
                          >
                            <ArrowUp size={13} weight="bold" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={originalIndex === myList.length - 1}
                            onClick={() => onMoveMyList(originalIndex, 1)}
                            aria-label="Aşağı taşı"
                            title="Aşağı taşı"
                            className="inline-flex h-8 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-35"
                          >
                            <ArrowDown size={13} weight="bold" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDetail(anime)}
                            aria-label={`${title} detayını aç`}
                            title="Detay"
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 hover:border-sky-400/50 hover:bg-sky-500/15 hover:text-white"
                          >
                            <Eye size={14} weight="light" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveFromMyList(anime.id)}
                            aria-label={`${title} listeden çıkar`}
                            title="Listeden çıkar"
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-rose-500/25 bg-rose-500/10 text-rose-300 hover:bg-rose-600 hover:text-white"
                          >
                            <Trash size={14} weight="light" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
})

export default DiscoveryHub
