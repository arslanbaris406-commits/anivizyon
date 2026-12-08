import {
  ArrowLeft,
  CalendarDots,
  CheckCircle,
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
} from '../data/turkishTaxonomy'
import type {
  AnimeItem,
  ExploreSubMode,
  HubTabId,
  WatchProgressEntry,
  WatchStatus,
} from '../types/anime'
import { CastAndOstPanel } from './CastAndOstPanel'
import { ExploreToolsPanel } from './ExploreToolsPanel'
import { ScheduleBoard } from './ScheduleBoard'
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
  onPrefetchDetail?: (anime: AnimeItem) => void
  onSelectAnimeById: (id: number) => void
  onToggleMyList: (anime: AnimeItem) => void
  onRemoveFromMyList: (animeId: number) => void
  onMoveMyList?: (index: number, direction: -1 | 1) => void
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
    label: 'Kıyasla, Rehber & Arşiv',
    shortLabel: 'Kıyasla & Arşiv',
    subtitle: '2 animeyi kıyasla, izleme sırası rehberlerini, stüdyoları ve sezon arşivini keşfet',
  },
  {
    id: 'mylist',
    label: 'Listem & Bölüm Takibi',
    shortLabel: 'Listem',
    subtitle: 'Basılı tutup sürükleyerek sırala, +1 bölüm takip et ve PNG indir',
  },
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
  onPrefetchDetail,
  onSelectAnimeById,
  onToggleMyList,
  onRemoveFromMyList,
  onReorderMyList,
  onUpdateWatchStatus,
  onStepEpisode,
  onNotify,
}: DiscoveryHubProps) {
  const hubTabRefs = useRef<Array<HTMLButtonElement | null>>([])

  // ── 2. My List & Episode Tracker + Press-and-Hold Drag-and-Drop ─────────────
  const [statusFilter, setStatusFilter] = useState<'all' | WatchStatus>('all')
  const [visitedTabs, setVisitedTabs] = useState<Partial<Record<HubTabId, true>>>(() => ({
    [activeTab]: true,
  }))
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

  const touchHoldRef = useRef<{
    timer: number
    pointerId: number
    startX: number
    startY: number
  } | null>(null)

  const cancelTouchHold = useCallback(() => {
    if (touchHoldRef.current) {
      window.clearTimeout(touchHoldRef.current.timer)
      touchHoldRef.current = null
    }
  }, [])

  const beginRowDrag = useCallback(
    (
      pointerId: number,
      clientY: number,
      animeId: number,
      filteredIdx: number,
      originalIdx: number,
      itemEl: HTMLDivElement,
    ) => {
      try {
        itemEl.setPointerCapture(pointerId)
      } catch {
        // Ignore synthetic capture failures
      }
      document.documentElement.classList.add('is-dragging-list')
      dragStateRef.current = {
        pointerId,
        animeId,
        fromFilteredIdx: filteredIdx,
        fromOriginalIdx: originalIdx,
        startClientY: clientY,
        startScrollY: window.scrollY,
        targetSlotIdx: filteredIdx,
        handleEl: itemEl,
        itemEl,
      }
      setDraggingAnimeId(animeId)
      updateDropSlotAndMarker(clientY)
    },
    [updateDropSlotAndMarker],
  )

  const handleRowPointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
    animeId: number,
    filteredIdx: number,
    originalIdx: number,
  ) => {
    if (event.button !== 0 || dragStateRef.current) return
    const targetEl = event.target as HTMLElement | null
    if (targetEl?.closest('button, a, input, select, [data-no-drag]')) return

    const itemEl = rowRefs.current.get(animeId)
    if (!itemEl) return

    const isInstantGrip = Boolean(targetEl?.closest('[data-drag-instant]'))
    if (event.pointerType !== 'touch' || isInstantGrip) {
      event.preventDefault()
      beginRowDrag(event.pointerId, event.clientY, animeId, filteredIdx, originalIdx, itemEl)
      return
    }

    // Touch on card body: short 150ms press-and-hold so normal vertical scrolling still works seamlessly
    cancelTouchHold()
    const pId = event.pointerId
    const startX = event.clientX
    const startY = event.clientY
    const timer = window.setTimeout(() => {
      touchHoldRef.current = null
      beginRowDrag(pId, startY, animeId, filteredIdx, originalIdx, itemEl)
    }, 150)
    touchHoldRef.current = { timer, pointerId: pId, startX, startY }

    const onEarlyMove = (mv: PointerEvent) => {
      if (mv.pointerId !== pId || !touchHoldRef.current) return
      if (Math.hypot(mv.clientX - startX, mv.clientY - startY) > 8) {
        cancelTouchHold()
        cleanupEarly()
      }
    }
    const onEarlyEnd = (up: PointerEvent) => {
      if (up.pointerId !== pId) return
      cancelTouchHold()
      cleanupEarly()
    }
    const cleanupEarly = () => {
      document.removeEventListener('pointermove', onEarlyMove)
      document.removeEventListener('pointerup', onEarlyEnd)
      document.removeEventListener('pointercancel', onEarlyEnd)
    }
    document.addEventListener('pointermove', onEarlyMove, { passive: true })
    document.addEventListener('pointerup', onEarlyEnd, { passive: true })
    document.addEventListener('pointercancel', onEarlyEnd, { passive: true })
  }

  const handleExportPng = async (format: 'top10' | 'collage3x3' | 'story' = 'top10') => {
    if (myList.length === 0 || exportingPng) return
    setExportingPng(true)
    try {
      const posterMod = await import('../utils/exportTop10Poster')
      const ok =
        format === 'collage3x3'
          ? await posterMod.export3x3CollagePng(myList, undefined, siteTheme)
          : format === 'story'
            ? await posterMod.exportStoryTop10Png(myList, undefined, siteTheme)
            : await posterMod.exportTop10RankingPng(myList, undefined, siteTheme)
      if (ok) {
        const label =
          format === 'collage3x3'
            ? '3×3 Kolaj PNG görselin'
            : format === 'story'
              ? '9:16 Story PNG görselin'
              : `Top ${Math.min(10, myList.length)} PNG afişin`
        onNotify(`${label} indirildi!`)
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

  const isTabMounted = (tab: HubTabId) => activeTab === tab || Boolean(visitedTabs[tab])

  const handleTabSelect = (tab: HubTabId) => {
    setVisitedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }))
    onSelectTab(tab)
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
                  handleTabSelect(tab.id)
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
          TAB PANEL 1: HAFTALIK YAYIN TAKVİMİ (SADE VE HIZLI)
      ════════════════════════════════════════════════════════════════════════ */}
      <div
        role="tabpanel"
        aria-labelledby="hub-tab-schedule"
        hidden={activeTab !== 'schedule'}
      >
        {isTabMounted('schedule') && (
          <ScheduleBoard
            safeMode={safeMode}
            myListIds={myListIds}
            onOpenDetail={onOpenDetail}
            onPrefetchDetail={onPrefetchDetail}
            onToggleMyList={onToggleMyList}
          />
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          TAB PANEL 2: "NE İZLESEM?" (RUH HALİ + SEÇTİĞİN ANİMEYE EN BENZERLER)
      ════════════════════════════════════════════════════════════════════════ */}
      <div
        role="tabpanel"
        aria-labelledby="hub-tab-picker"
        hidden={activeTab !== 'picker'}
      >
        {isTabMounted('picker') && (
          <WhatToWatchPanel
            safeMode={safeMode}
            myList={myList}
            myListIds={myListIds}
            onOpenDetail={onOpenDetail}
            onPrefetchDetail={onPrefetchDetail}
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
        {isTabMounted('cast') && (
          <CastAndOstPanel
            initialAnimeId={castInitialAnimeId}
            quickSuggestions={quickSuggestions}
            myListIds={myListIds}
            onOpenDetail={onOpenDetail}
            onSelectAnimeById={onSelectAnimeById}
            onToggleMyList={onToggleMyList}
          />
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          TAB PANEL 4: KIYASLA, STÜDYO KEŞFİ & SEZON/YIL ARŞİVİ
      ════════════════════════════════════════════════════════════════════════ */}
      <div
        role="tabpanel"
        aria-labelledby="hub-tab-explore"
        hidden={activeTab !== 'explore'}
      >
        {isTabMounted('explore') && (
          <ExploreToolsPanel
            siteTheme={siteTheme}
            initialSubMode={exploreInitialSubMode}
            initialStudioName={exploreInitialStudio}
            safeMode={safeMode}
            myListIds={myListIds}
            onOpenDetail={onOpenDetail}
            onSelectAnimeById={onSelectAnimeById}
            onToggleMyList={onToggleMyList}
            onNotify={onNotify}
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
                    <span>Kutunun herhangi bir yerinden sürükleyerek sırala</span>
                  </span>
                )}
                {myList.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={exportingPng}
                      onClick={() => void handleExportPng('top10')}
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-violet-600 px-3 text-xs font-bold text-white shadow-[0_6px_20px_rgba(244,63,94,0.3)] fluid-transition hover:brightness-110 disabled:opacity-60"
                    >
                      <DownloadSimple size={14} weight="bold" aria-hidden="true" />
                      <span>{exportingPng ? 'Hazırlanıyor...' : 'Top 10 PNG'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={exportingPng}
                      onClick={() => void handleExportPng('collage3x3')}
                      title="İlk 9 animeyi 3×3 kare kolaj olarak indir"
                      className="inline-flex h-8 cursor-pointer items-center rounded-xl border border-white/15 bg-white/[0.05] px-2.5 text-xs font-semibold text-slate-200 fluid-transition hover:border-white/30 hover:bg-white/10 hover:text-white disabled:opacity-50"
                    >
                      3×3 Kolaj
                    </button>
                    <button
                      type="button"
                      disabled={exportingPng}
                      onClick={() => void handleExportPng('story')}
                      title="Instagram ve WhatsApp için 9:16 dikey Story indir"
                      className="inline-flex h-8 cursor-pointer items-center rounded-xl border border-white/15 bg-white/[0.05] px-2.5 text-xs font-semibold text-slate-200 fluid-transition hover:border-white/30 hover:bg-white/10 hover:text-white disabled:opacity-50"
                    >
                      9:16 Story
                    </button>
                  </div>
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
                      onPointerDown={(e) =>
                        handleRowPointerDown(e, anime.id, filteredIdx, originalIndex)
                      }
                      title="Sıralamak için kutunun herhangi bir yerinden tutup sürükle"
                      className={`sortable-item flex cursor-grab select-none flex-col gap-3.5 rounded-2xl border border-white/10 bg-gradient-to-r from-[#13182b]/95 to-[#0e1222]/95 p-3.5 fluid-transition hover:border-white/20 active:cursor-grabbing sm:flex-row sm:items-center ${
                        isLifted ? 'is-lifted' : ''
                      }`}
                      style={{ touchAction: 'pan-y' }}
                    >
                      {/* Whole-card drag indicator + Rank + Poster + Title */}
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                          data-drag-instant="true"
                          aria-hidden="true"
                          className="drag-handle inline-flex h-10 w-6 shrink-0 items-center justify-center rounded-lg text-slate-500"
                        >
                          <DotsSixVertical size={17} weight="bold" />
                        </span>

                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border font-mono text-xs font-extrabold ${rankBadgeStyle}`}
                        >
                          #{originalIndex + 1}
                        </span>

                        <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-xl border border-white/12 bg-slate-900 pointer-events-none">
                          <img
                            src={anime.coverImage}
                            alt={title}
                            loading="lazy"
                            draggable={false}
                            onError={(e) => {
                              e.currentTarget.src = getPosterPlaceholderSvg(title)
                            }}
                            className={`h-full w-full object-cover ${
                              shouldBlur ? 'scale-110 blur-md' : ''
                            }`}
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-bold text-white">
                              {title}
                            </span>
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

                      {/* Controls: Status pills + Episode - / +1 + Detail + Delete (excluded from drag) */}
                      <div
                        data-no-drag="true"
                        className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end"
                      >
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
