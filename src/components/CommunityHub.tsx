import {
  Check,
  Copy,
  Crown,
  DotsSixVertical,
  DownloadSimple,
  Eye,
  Flame,
  ListPlus,
  MagnifyingGlass,
  Star,
  Trash,
  UsersThree,
  X,
} from './icons'
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { SiteThemeId } from '../data/themes'
import { getDisplayTitle, getPosterPlaceholderSvg, translateGenre } from '../data/turkishTaxonomy'
import { searchAniListAnime, searchLocalIndexInstant } from '../services/anilist'
import type { AnimeItem } from '../types/anime'
import { isImeComposing } from '../utils/webPlatform'
import { RevealOnScroll } from './RevealOnScroll'

interface CommunityHubProps {
  siteTheme: SiteThemeId
  pollCandidates: Array<{ anime: AnimeItem; baseVotes: number }>
  userVotes: Record<number, boolean>
  lastVotedAnimeId?: number | null
  onToggleVote: (animeId: number, anime?: AnimeItem) => void
  myList: AnimeItem[]
  onMoveMyList?: (index: number, direction: -1 | 1) => void
  onReorderMyList: (fromIndex: number, toIndex: number) => void
  onRemoveFromMyList: (animeId: number) => void
  onAddQuickAnime: (anime: AnimeItem) => void
  quickSuggestions: AnimeItem[]
  onOpenDetail: (anime: AnimeItem) => void
  onPrefetchDetail?: (anime: AnimeItem) => void
  onNotify: (msg: string) => void
}

export const CommunityHub = memo(function CommunityHub({
  siteTheme,
  pollCandidates,
  userVotes,
  lastVotedAnimeId = null,
  onToggleVote,
  myList,
  onReorderMyList,
  onRemoveFromMyList,
  onAddQuickAnime,
  quickSuggestions,
  onOpenDetail,
  onPrefetchDetail,
  onNotify,
}: CommunityHubProps) {
  const [listTitle, setListTitle] = useState(() => {
    try {
      return (
        localStorage.getItem('anivizyon_list_title_v1') ||
        'Benim En İyi 10 Anime Listem'
      )
    } catch {
      return 'Benim En İyi 10 Anime Listem'
    }
  })
  const [copied, setCopied] = useState(false)
  const [exportingPng, setExportingPng] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')

  const handleListTitleChange = (value: string) => {
    setListTitle(value)
    try {
      localStorage.setItem('anivizyon_list_title_v1', value)
    } catch {
      // Ignore storage error
    }
  }

  // Mini poll search ("İstediğin animeyi ara ve oy ver")
  const [pollQuery, setPollQuery] = useState('')
  const [pollDropdownOpen, setPollDropdownOpen] = useState(false)
  const [pollRemoteResults, setPollRemoteResults] = useState<AnimeItem[]>([])
  const [pollSearching, setPollSearching] = useState(false)
  const pollSearchWrapRef = useRef<HTMLDivElement>(null)
  const pollSearchAbortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!pollDropdownOpen) return
    const onDown = (e: PointerEvent) => {
      if (
        pollSearchWrapRef.current &&
        !pollSearchWrapRef.current.contains(e.target as Node)
      ) {
        setPollDropdownOpen(false)
      }
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [pollDropdownOpen])

  const pollInstantResults = useMemo(() => {
    const trimmed = pollQuery.trim()
    if (!trimmed) return []
    return searchLocalIndexInstant(trimmed, '').slice(0, 6)
  }, [pollQuery])

  useEffect(() => {
    const trimmed = pollQuery.trim()
    if (!trimmed) {
      pollSearchAbortRef.current?.abort()
      return
    }
    const timer = window.setTimeout(() => {
      pollSearchAbortRef.current?.abort()
      const ctrl = new AbortController()
      pollSearchAbortRef.current = ctrl
      setPollSearching(true)
      void searchAniListAnime(trimmed, '', ctrl.signal)
        .then((res) => {
          if (!ctrl.signal.aborted) {
            setPollRemoteResults(res.items.slice(0, 6))
          }
        })
        .catch(() => {
          // Ignore aborts
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setPollSearching(false)
        })
    }, 100)

    return () => window.clearTimeout(timer)
  }, [pollQuery])

  const pollSearchList = useMemo(() => {
    if (!pollQuery.trim()) return []
    const merged = new Map<number, AnimeItem>()
    for (const item of pollInstantResults) merged.set(item.id, item)
    for (const item of pollRemoteResults) {
      if (!merged.has(item.id)) merged.set(item.id, item)
    }
    return Array.from(merged.values()).slice(0, 6)
  }, [pollQuery, pollInstantResults, pollRemoteResults])

  // Full ranked leaderboard across ALL candidates (Top 10 + custom voted anime)
  const fullRankedPoll = useMemo(() => {
    const withTotals = pollCandidates.map(({ anime, baseVotes }) => {
      const voted = Boolean(userVotes[anime.id])
      return {
        anime,
        voted,
        votes: baseVotes + (voted ? 1 : 0),
      }
    })
    return withTotals
      .sort(
        (a, b) =>
          b.votes - a.votes ||
          (b.anime.averageScore ?? 0) - (a.anime.averageScore ?? 0) ||
          b.anime.popularity - a.anime.popularity,
      )
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }))
  }, [pollCandidates, userVotes])

  const rankedTop10 = useMemo(() => fullRankedPoll.slice(0, 10), [fullRankedPoll])

  // If user voted for an anime whose true rank is > 10 (fewer votes than #10), pin it at slot 11 with its true rank!
  const overflowUserVoteEntry = useMemo(() => {
    const outsideTop10Voted = fullRankedPoll.filter(
      (entry) => entry.rank > 10 && entry.voted,
    )
    if (outsideTop10Voted.length === 0) return null
    if (lastVotedAnimeId !== null) {
      const exact = outsideTop10Voted.find((e) => e.anime.id === lastVotedAnimeId)
      if (exact) return exact
    }
    return outsideTop10Voted[0]
  }, [fullRankedPoll, lastVotedAnimeId])

  const maxVotes = Math.max(0, ...fullRankedPoll.map((entry) => entry.votes))
  const totalPollVotes = fullRankedPoll.reduce((sum, entry) => sum + entry.votes, 0)

  const handleVoteClick = (anime: AnimeItem, alreadyVoted: boolean) => {
    onToggleVote(anime.id, anime)
    const msg = alreadyVoted
      ? `${getDisplayTitle(anime)} için oyun geri alındı.`
      : `${getDisplayTitle(anime)} için oyun kaydedildi!`
    setStatusMessage(msg)
    onNotify(msg)
  }

  const handlePickFromPollSearch = (anime: AnimeItem) => {
    const alreadyVoted = Boolean(userVotes[anime.id])
    if (!alreadyVoted) {
      onToggleVote(anime.id, anime)
      const msg = `${getDisplayTitle(anime)} oylamaya eklendi ve oyun kaydedildi!`
      setStatusMessage(msg)
      onNotify(msg)
    } else {
      onNotify(`${getDisplayTitle(anime)} zaten oyladığın seriler arasında.`)
    }
    setPollQuery('')
    setPollRemoteResults([])
    setPollDropdownOpen(false)
  }

  const handlePollSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (pollSearchList.length > 0) {
      handlePickFromPollSearch(pollSearchList[0])
    }
  }

  const top10List = useMemo(() => myList.slice(0, 10), [myList])

  // Press-and-hold vertical drag-and-drop reordering for Homepage Top 10 List
  const sortableListRef = useRef<HTMLOListElement>(null)
  const rowRefs = useRef<Map<number, HTMLLIElement>>(new Map())
  const [draggingAnimeId, setDraggingAnimeId] = useState<number | null>(null)
  const dragStateRef = useRef<{
    pointerId: number
    animeId: number
    fromIdx: number
    startClientY: number
    startScrollY: number
    targetSlotIdx: number
    itemEl: HTMLLIElement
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

      const rowEls = top10List
        .map((a) => rowRefs.current.get(a.id))
        .filter((el): el is HTMLLIElement => Boolean(el))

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

      if (slotIdx === drag.fromIdx || slotIdx === drag.fromIdx + 1) {
        clearDropMarker()
        return
      }

      let lineY = listRect.top
      if (slotIdx === 0 && rowEls[0]) {
        lineY = rowEls[0].getBoundingClientRect().top - 4
      } else if (slotIdx >= rowEls.length && rowEls[rowEls.length - 1]) {
        lineY = rowEls[rowEls.length - 1].getBoundingClientRect().bottom + 4
      } else if (rowEls[slotIdx - 1] && rowEls[slotIdx]) {
        lineY =
          (rowEls[slotIdx - 1].getBoundingClientRect().bottom +
            rowEls[slotIdx].getBoundingClientRect().top) /
          2
      }

      listEl.setAttribute('data-drop', 'true')
      listEl.style.setProperty('--drop-x', `${listRect.left + 6}px`)
      listEl.style.setProperty('--drop-y', `${lineY}px`)
      listEl.style.setProperty('--drop-w', `${Math.max(0, listRect.width - 12)}px`)
      listEl.style.setProperty('--drop-h', '3px')
    },
    [top10List, clearDropMarker],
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
          const dy = releasedRect.top - finalRect.top
          if (Math.abs(dy) > 1) {
            drag.itemEl.animate(
              [{ translate: `0px ${dy}px` }, { translate: '0px 0px' }],
              { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
            )
          }
        }
        setStatusMessage('Sıralama iptal edildi.')
        return
      }

      const { fromIdx, targetSlotIdx } = drag
      if (targetSlotIdx === fromIdx || targetSlotIdx === fromIdx + 1) {
        drag.itemEl.style.translate = ''
        setDraggingAnimeId(null)
        return
      }

      if (!prefersReduced) {
        const rects = new Map<number, DOMRect>()
        for (const [id, el] of rowRefs.current.entries()) {
          rects.set(id, el.getBoundingClientRect())
        }
        pendingFlipRectsRef.current = rects
      }

      drag.itemEl.style.translate = ''
      setDraggingAnimeId(null)

      const toIdx = targetSlotIdx > fromIdx ? targetSlotIdx - 1 : targetSlotIdx
      if (toIdx !== fromIdx) {
        onReorderMyList(fromIdx, toIdx)
        const moved = top10List[fromIdx]
        if (moved) {
          setStatusMessage(`${getDisplayTitle(moved)} ${toIdx + 1}. sıraya taşındı.`)
        }
      }
    },
    [clearDropMarker, onReorderMyList, top10List],
  )

  useEffect(() => {
    const prevRects = pendingFlipRectsRef.current
    if (!prevRects) return
    pendingFlipRectsRef.current = null
    for (const [id, prevRect] of prevRects.entries()) {
      const el = rowRefs.current.get(id)
      if (!el) continue
      el.getAnimations().forEach((a) => a.finish())
      const nextRect = el.getBoundingClientRect()
      const dy = prevRect.top - nextRect.top
      if (Math.abs(dy) > 1) {
        el.animate([{ translate: `0px ${dy}px` }, { translate: '0px 0px' }], {
          duration: 240,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        })
      }
    }
  }, [top10List])

  useEffect(() => {
    if (draggingAnimeId === null) return
    const onMove = (e: PointerEvent) => {
      const drag = dragStateRef.current
      if (!drag || e.pointerId !== drag.pointerId) return
      const dy = e.clientY - drag.startClientY + (window.scrollY - drag.startScrollY)
      drag.itemEl.style.translate = `0px ${dy}px`
      updateDropSlotAndMarker(e.clientY)
    }
    const onUp = (e: PointerEvent) => {
      const drag = dragStateRef.current
      if (!drag || e.pointerId !== drag.pointerId) return
      finishDrag(true)
    }
    const onCancel = (e: PointerEvent) => {
      const drag = dragStateRef.current
      if (!drag || e.pointerId !== drag.pointerId) return
      finishDrag(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        finishDrag(false)
      }
    }
    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
    document.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('keydown', onKey)
    }
  }, [draggingAnimeId, updateDropSlotAndMarker, finishDrag])

  const touchHoldRef = useRef<{ timer: number; pointerId: number } | null>(null)

  const beginRowDrag = useCallback(
    (pointerId: number, clientY: number, animeId: number, index: number, itemEl: HTMLLIElement) => {
      try {
        itemEl.setPointerCapture(pointerId)
      } catch {
        // Ignore synthetic capture failures
      }
      document.documentElement.classList.add('is-dragging-list')
      dragStateRef.current = {
        pointerId,
        animeId,
        fromIdx: index,
        startClientY: clientY,
        startScrollY: window.scrollY,
        targetSlotIdx: index,
        itemEl,
      }
      setDraggingAnimeId(animeId)
      updateDropSlotAndMarker(clientY)
    },
    [updateDropSlotAndMarker],
  )

  const handleRowPointerDown = (
    event: ReactPointerEvent<HTMLLIElement>,
    animeId: number,
    index: number,
  ) => {
    if (event.button !== 0 || dragStateRef.current) return
    const targetEl = event.target as HTMLElement | null
    // Exclude buttons/links/inputs so clicking Detay or Sil never triggers drag
    if (targetEl?.closest('button, a, input, select, [data-no-drag]')) return

    const itemEl = rowRefs.current.get(animeId)
    if (!itemEl) return

    const isInstantGrip = Boolean(targetEl?.closest('[data-drag-instant]'))
    if (event.pointerType !== 'touch' || isInstantGrip) {
      event.preventDefault()
      beginRowDrag(event.pointerId, event.clientY, animeId, index, itemEl)
      return
    }

    // Touch on row body: 150ms press-and-hold so vertical scrolling stays 100% fluid
    if (touchHoldRef.current) window.clearTimeout(touchHoldRef.current.timer)
    const pId = event.pointerId
    const startX = event.clientX
    const startY = event.clientY
    const timer = window.setTimeout(() => {
      touchHoldRef.current = null
      beginRowDrag(pId, startY, animeId, index, itemEl)
    }, 150)
    touchHoldRef.current = { timer, pointerId: pId }

    const cancelEarly = () => {
      if (touchHoldRef.current) {
        window.clearTimeout(touchHoldRef.current.timer)
        touchHoldRef.current = null
      }
      document.removeEventListener('pointermove', onEarlyMove)
      document.removeEventListener('pointerup', onEarlyEnd)
      document.removeEventListener('pointercancel', onEarlyEnd)
    }
    const onEarlyMove = (mv: PointerEvent) => {
      if (mv.pointerId === pId && Math.hypot(mv.clientX - startX, mv.clientY - startY) > 8) {
        cancelEarly()
      }
    }
    const onEarlyEnd = (up: PointerEvent) => {
      if (up.pointerId === pId) cancelEarly()
    }
    document.addEventListener('pointermove', onEarlyMove, { passive: true })
    document.addEventListener('pointerup', onEarlyEnd, { passive: true })
    document.addEventListener('pointercancel', onEarlyEnd, { passive: true })
  }

  const handleDownloadPng = async (format: 'top10' | 'collage3x3' | 'story' = 'top10') => {
    if (top10List.length === 0 || exportingPng) return
    setExportingPng(true)
    try {
      const posterMod = await import('../utils/exportTop10Poster')
      const ok =
        format === 'collage3x3'
          ? await posterMod.export3x3CollagePng(top10List, listTitle, siteTheme)
          : format === 'story'
            ? await posterMod.exportStoryTop10Png(top10List, listTitle, siteTheme)
            : await posterMod.exportTop10RankingPng(top10List, listTitle, siteTheme)
      if (ok) {
        const msg =
          format === 'collage3x3'
            ? '3×3 Kolaj PNG görselin indirildi!'
            : format === 'story'
              ? '9:16 Story PNG görselin indirildi!'
              : `Top ${top10List.length} PNG afişin indirildi!`
        setStatusMessage(msg)
        onNotify(msg)
      } else {
        onNotify('PNG oluşturulamadı, tekrar dene.')
      }
    } finally {
      setExportingPng(false)
    }
  }

  const handleCopyList = async () => {
    if (myList.length === 0) return
    const lines = myList.map(
      (item, idx) =>
        `${idx + 1}. ${getDisplayTitle(item)}${item.averageScore ? ` (%${item.averageScore})` : ''}`,
    )
    const shareText = `${listTitle}\n— AniVizyon Topluluk Listem —\n\n${lines.join('\n')}`

    try {
      await navigator.clipboard.writeText(shareText)
      setCopied(true)
      setStatusMessage('Top 10 listen panoya kopyalandı.')
      window.setTimeout(() => setCopied(false), 2400)
    } catch {
      setStatusMessage('Pano erişimi engellendi; listeni manuel seçebilirsin.')
    }
  }

  const availableQuickAdds = quickSuggestions
    .filter((item) => !myList.some((m) => m.id === item.id))
    .slice(0, 4)

  return (
    <section
      id="topluluk"
      className="cv-section deferred-section relative z-10 mx-auto max-w-6xl scroll-mt-20 px-4 py-9 sm:py-12 md:py-14"
    >
      <RevealOnScroll>
        <div className="mb-7">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-3 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200">
            <UsersThree size={12} weight="light" aria-hidden="true" />
            Topluluk Etkileşimi
          </span>
          <h2 className="font-display mt-2.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Haftanın Oylaması &amp; Kendi Top 10’un
          </h2>
          <p className="mt-1.5 max-w-2xl text-xs text-slate-300 sm:text-sm">
            Haftanın öne çıkan serilerine oy ver, sıralamayı canlı değiştir ve kendi Top 10 listeni oluşturup tek tıkla paylaş.
          </p>
        </div>
      </RevealOnScroll>

      <div role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Weekly Community Poll — Redesigned Cinema Leaderboard + Mini Search + #11 Pin */}
        <div className="bezel-outer lg:col-span-6">
          <div className="bezel-inner flex h-full flex-col p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/35 bg-rose-500/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-rose-300">
                  <Flame size={12} weight="fill" aria-hidden="true" />
                  Canlı Topluluk Oylaması
                </span>
                <h3 className="font-display mt-1.5 text-xl font-extrabold tracking-tight text-white">
                  Haftanın En İyi 10 Animesi
                </h3>
              </div>

              <div className="flex flex-col items-end gap-1">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/12 px-3 py-1 text-xs font-bold text-amber-200 whitespace-nowrap">
                  <Crown size={13} weight="fill" aria-hidden="true" />
                  {totalPollVotes === 0
                    ? 'İlk oyu sen ver'
                    : `${totalPollVotes} Toplam Oy`}
                </span>
                <span className="text-[10px] text-slate-400">
                  {fullRankedPoll.length} aday yarışıyor
                </span>
              </div>
            </div>

            {/* Compact Mini Search to Vote ANY Anime */}
            <div ref={pollSearchWrapRef} className="relative mt-4">
              <form onSubmit={handlePollSearchSubmit} className="relative flex items-center">
                <MagnifyingGlass
                  size={14}
                  weight="light"
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 text-rose-300"
                />
                <input
                  type="search"
                  value={pollQuery}
                  onFocus={() => {
                    if (pollQuery.trim()) setPollDropdownOpen(true)
                  }}
                  onChange={(e) => {
                    const val = e.target.value
                    setPollQuery(val)
                    setPollDropdownOpen(Boolean(val.trim()))
                    if (!val.trim()) setPollRemoteResults([])
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && isImeComposing(e)) e.preventDefault()
                    if (e.key === 'Escape') setPollDropdownOpen(false)
                  }}
                  placeholder="İstediğin animeyi ara ve hemen oy ver (örn: Bleach, Frieren, Gintama)..."
                  aria-label="Oylamak için anime ara"
                  className="h-9 w-full rounded-xl border border-white/15 bg-black/55 pl-8 pr-8 text-xs text-white placeholder:text-slate-400 fluid-transition focus:border-rose-400/70 focus:outline-none"
                />
                {pollQuery && (
                  <button
                    type="button"
                    aria-label="Aramayı temizle"
                    onClick={() => {
                      setPollQuery('')
                      setPollRemoteResults([])
                      setPollDropdownOpen(false)
                    }}
                    className="absolute right-2 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    <X size={12} weight="bold" aria-hidden="true" />
                  </button>
                )}
              </form>

              {pollDropdownOpen && pollQuery.trim().length > 0 && (
                <div className="absolute inset-x-0 top-10 z-30 overflow-hidden rounded-xl border border-rose-400/35 bg-[#0c0f1a]/98 p-1.5 shadow-[0_22px_50px_rgba(0,0,0,0.9)] backdrop-blur-md">
                  {pollSearchList.length === 0 ? (
                    <p className="px-3 py-2.5 text-center text-[11px] text-slate-400">
                      {pollSearching ? 'Anime aranıyor...' : 'Eşleşen anime bulunamadı.'}
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {pollSearchList.map((item) => {
                        const alreadyVoted = Boolean(userVotes[item.id])
                        const itemTitle = getDisplayTitle(item)
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => handlePickFromPollSearch(item)}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left fluid-transition hover:bg-white/[0.08]"
                            >
                              <img
                                src={item.coverImage || getPosterPlaceholderSvg(itemTitle)}
                                alt=""
                                className="h-10 w-7 shrink-0 rounded object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-white">
                                  {itemTitle}
                                </p>
                                <p className="truncate text-[10px] text-slate-400">
                                  {item.seasonYear ?? '—'}
                                  {item.averageScore ? ` • ★%${item.averageScore}` : ''}
                                  {item.genres[0] ? ` • ${translateGenre(item.genres[0])}` : ''}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                                  alreadyVoted
                                    ? 'bg-emerald-500/20 text-emerald-200'
                                    : 'bg-rose-600 text-white'
                                }`}
                              >
                                {alreadyVoted ? 'Oylandı' : '+ Oy Ver'}
                              </span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Ranked Top 10 Leaderboard */}
            <div className="mt-4 flex flex-col gap-2">
              {rankedTop10.map(({ anime, votes, voted, rank }) => {
                const widthPct =
                  maxVotes > 0 ? Math.max(4, Math.round((votes / maxVotes) * 100)) : 0
                const sharePct =
                  totalPollVotes > 0 ? Math.round((votes / totalPollVotes) * 100) : 0
                const title = getDisplayTitle(anime)
                const isGold = rank === 1
                const isSilver = rank === 2
                const isBronze = rank === 3

                const rankBadgeClass = isGold
                  ? 'border-amber-400/60 bg-gradient-to-br from-amber-400/30 to-amber-600/20 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.22)]'
                  : isSilver
                    ? 'border-slate-300/45 bg-slate-300/15 text-slate-100'
                    : isBronze
                      ? 'border-orange-400/45 bg-orange-500/15 text-orange-200'
                      : 'border-white/10 bg-white/[0.04] text-slate-400'

                const rowAccentBorder = voted
                  ? 'border-rose-400/55 bg-rose-500/[0.07]'
                  : isGold
                    ? 'border-amber-400/30 bg-amber-500/[0.04]'
                    : 'border-white/8 bg-white/[0.025] hover:border-white/18'

                return (
                  <div
                    key={anime.id}
                    className={`group relative overflow-hidden rounded-2xl border p-2.5 fluid-transition ${rowAccentBorder}`}
                  >
                    {votes > 0 && (
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-y-0 left-0 fluid-transition ${
                          isGold
                            ? 'bg-gradient-to-r from-amber-500/22 via-amber-500/10 to-transparent'
                            : 'bg-gradient-to-r from-rose-500/20 via-rose-500/8 to-transparent'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    )}
                    <div className="relative z-10 flex items-center gap-2.5">
                      <span
                        className={`font-display inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-xs font-extrabold ${rankBadgeClass}`}
                      >
                        {isGold ? (
                          <Crown size={14} weight="fill" aria-hidden="true" />
                        ) : (
                          `#${rank}`
                        )}
                      </span>

                      <button
                        type="button"
                        onPointerEnter={() => onPrefetchDetail?.(anime)}
                        onPointerDown={() => onPrefetchDetail?.(anime)}
                        onClick={() => onOpenDetail(anime)}
                        className="relative h-11 w-8 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-white/12 bg-black"
                      >
                        <img
                          src={anime.coverImage || getPosterPlaceholderSvg(title)}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </button>

                      <button
                        type="button"
                        onPointerEnter={() => onPrefetchDetail?.(anime)}
                        onPointerDown={() => onPrefetchDetail?.(anime)}
                        onClick={() => onOpenDetail(anime)}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-white group-hover:text-rose-200 fluid-transition">
                            {title}
                          </p>
                          {voted && (
                            <span className="shrink-0 rounded bg-rose-500/25 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-rose-200">
                              Oyun
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                          <span className="truncate">
                            {anime.genres.slice(0, 2).map(translateGenre).join(' • ') || 'Anime'}
                          </span>
                          <span className="shrink-0 font-semibold text-slate-200">
                            {votes} oy{totalPollVotes > 0 ? ` (%${sharePct})` : ''}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleVoteClick(anime, voted)}
                        aria-pressed={voted}
                        className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-xl border px-3 text-xs font-bold fluid-transition whitespace-nowrap ${
                          voted
                            ? 'border-rose-400/75 bg-rose-600 text-white shadow-sm'
                            : 'border-white/15 bg-black/55 text-slate-200 hover:border-rose-400/60 hover:bg-rose-500/20 hover:text-white'
                        }`}
                      >
                        {voted && <Check size={12} weight="bold" aria-hidden="true" />}
                        <span>{voted ? 'Oylandı' : 'Oy Ver'}</span>
                      </button>
                    </div>
                  </div>
                )
              })}

              {/* Slot #11: Pinned Overflow Row when User's Voted Anime is Outside Top 10 */}
              {overflowUserVoteEntry && (() => {
                const { anime, votes, voted, rank } = overflowUserVoteEntry
                const title = getDisplayTitle(anime)
                const sharePct =
                  totalPollVotes > 0 ? Math.round((votes / totalPollVotes) * 100) : 0
                return (
                  <div className="mt-1">
                    <div className="mb-1.5 flex items-center gap-2 px-1">
                      <span className="h-px flex-1 border-t border-dashed border-amber-400/35" />
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        <Star size={10} weight="fill" aria-hidden="true" />
                        11. Sıra Gösterimi • Gerçek Sıran #{rank}
                      </span>
                      <span className="h-px flex-1 border-t border-dashed border-amber-400/35" />
                    </div>

                    <div className="relative overflow-hidden rounded-2xl border border-amber-400/50 bg-gradient-to-r from-amber-500/12 via-rose-500/10 to-white/[0.03] p-2.5 shadow-[0_0_24px_-8px_rgba(251,191,36,0.35)]">
                      <div className="relative z-10 flex items-center gap-2.5">
                        <div className="flex shrink-0 flex-col items-center justify-center rounded-xl border border-amber-400/55 bg-black/60 px-2 py-1 text-center">
                          <span className="font-display text-xs font-extrabold leading-none text-amber-300">
                            #{rank}
                          </span>
                          <span className="mt-0.5 text-[8px] font-bold uppercase tracking-wider text-slate-400">
                            Slot 11
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenDetail(anime)}
                          className="relative h-11 w-8 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-amber-400/35 bg-black"
                        >
                          <img
                            src={anime.coverImage || getPosterPlaceholderSvg(title)}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenDetail(anime)}
                          className="min-w-0 flex-1 cursor-pointer text-left"
                        >
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-bold text-white hover:text-amber-200 fluid-transition">
                              {title}
                            </p>
                            <span className="shrink-0 rounded bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-amber-200">
                              Senin Oyun
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-slate-300">
                            Gerçek Sıra <strong className="text-amber-300">#{rank}</strong> •{' '}
                            {votes} oy{totalPollVotes > 0 ? ` (%${sharePct})` : ''}
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleVoteClick(anime, voted)}
                          aria-pressed={voted}
                          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-rose-400/75 bg-rose-600 px-3 text-xs font-bold text-white fluid-transition hover:bg-rose-500"
                        >
                          <Check size={12} weight="bold" aria-hidden="true" />
                          <span>Oylandı</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })()}
            </div>
          </div>
        </div>

        {/* Custom Top 10 List Builder */}
        <div className="bezel-outer lg:col-span-6">
          <div className="bezel-inner flex h-full flex-col p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-300">
                  <ListPlus size={14} weight="light" aria-hidden="true" />
                  Kişisel Liste Stüdyosu
                </span>
                <h3 className="font-display mt-1 text-xl font-bold text-white">
                  Kendi Top 10 Listeni Kur ({top10List.length}/10)
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={top10List.length === 0 || exportingPng}
                  onClick={() => void handleDownloadPng('top10')}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-rose-500 to-violet-600 px-3.5 py-2 text-xs font-bold text-white shadow-[0_8px_22px_rgba(244,63,94,0.34)] fluid-transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <DownloadSimple size={14} weight="bold" aria-hidden="true" />
                  <span>{exportingPng ? 'Hazırlanıyor...' : 'Top 10 PNG'}</span>
                </button>

                <button
                  type="button"
                  disabled={top10List.length === 0 || exportingPng}
                  onClick={() => void handleDownloadPng('collage3x3')}
                  title="İlk 9 animeyi 3×3 kare kolaj olarak indir"
                  className="inline-flex min-h-[38px] cursor-pointer items-center rounded-full border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-slate-200 fluid-transition hover:bg-white/12 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  3×3 Kolaj
                </button>

                <button
                  type="button"
                  disabled={top10List.length === 0 || exportingPng}
                  onClick={() => void handleDownloadPng('story')}
                  title="Instagram / WhatsApp için 9:16 dikey Story indir"
                  className="inline-flex min-h-[38px] cursor-pointer items-center rounded-full border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-slate-200 fluid-transition hover:bg-white/12 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  9:16 Story
                </button>

                <button
                  type="button"
                  disabled={top10List.length === 0}
                  onClick={handleCopyList}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-2 text-xs font-semibold text-white fluid-transition hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {copied ? (
                    <Check size={14} weight="bold" aria-hidden="true" />
                  ) : (
                    <Copy size={14} weight="light" aria-hidden="true" />
                  )}
                  <span>{copied ? 'Kopyalandı!' : 'Kopyala'}</span>
                </button>
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="custom-list-title"
                className="block text-xs font-medium text-slate-400"
              >
                Liste Başlığın
              </label>
              <input
                id="custom-list-title"
                type="text"
                maxLength={64}
                value={listTitle}
                onChange={(e) => handleListTitleChange(e.target.value)}
                placeholder="Örn: En Sevdiğim 10 Isekai Animesi"
                className="mt-1.5 w-full rounded-2xl border border-white/12 bg-white/[0.04] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-400 focus:outline-none"
              />
            </div>

            <div className="mt-4 flex-1">
              {myList.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-5 py-10 text-center">
                  <p className="text-sm font-medium text-slate-200">
                    Listen şu an boş.
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-slate-400">
                    Kartlardaki <strong className="text-white">+</strong> butonuna tıklayarak veya aşağıdaki önerilerden seçerek kendi Top 10’unu oluşturabilirsin.
                  </p>
                </div>
              ) : (
                <>
                  {top10List.length > 1 && (
                    <p className="mb-2 inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <DotsSixVertical size={13} weight="bold" aria-hidden="true" />
                      <span>Kutunun herhangi bir yerinden tutup yukarı-aşağı sürükleyerek sırala</span>
                    </p>
                  )}
                  <ol ref={sortableListRef} className="sortable-list flex flex-col gap-2">
                    {top10List.map((anime, index) => {
                      const title = getDisplayTitle(anime)
                      const isLifted = draggingAnimeId === anime.id
                      const rankClass =
                        index === 0
                          ? 'text-amber-300'
                          : index === 1
                            ? 'text-slate-200'
                            : index === 2
                              ? 'text-orange-300'
                              : 'text-rose-400'
                      return (
                        <li
                          key={anime.id}
                          ref={(el) => {
                            if (el) rowRefs.current.set(anime.id, el)
                            else rowRefs.current.delete(anime.id)
                          }}
                          onPointerDown={(e) => handleRowPointerDown(e, anime.id, index)}
                          title="Sıralamak için kutuyu tutup sürükle"
                          className={`sortable-item flex cursor-grab select-none items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2 fluid-transition hover:border-white/20 active:cursor-grabbing ${
                            isLifted ? 'is-lifted' : ''
                          }`}
                          style={{ touchAction: 'pan-y' }}
                        >
                          <span
                            data-drag-instant="true"
                            aria-hidden="true"
                            className="drag-handle inline-flex h-8 w-5 shrink-0 items-center justify-center text-slate-500"
                          >
                            <DotsSixVertical size={15} weight="bold" />
                          </span>
                          <span className={`font-display w-5 shrink-0 text-sm font-bold ${rankClass}`}>
                            {index + 1}.
                          </span>
                          <img
                            src={anime.coverImage || getPosterPlaceholderSvg(title)}
                            alt=""
                            draggable={false}
                            className="h-10 w-8 shrink-0 rounded-lg object-cover pointer-events-none"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-white">
                              {title}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {anime.averageScore ? `%${anime.averageScore} Puan` : 'Anime'}
                            </p>
                          </div>

                          <div className="flex items-center gap-1" data-no-drag>
                            <button
                              type="button"
                              onClick={() => onOpenDetail(anime)}
                              aria-label={`${title} detayını aç`}
                              title="Detay"
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-300 fluid-transition hover:border-sky-400/50 hover:bg-sky-500/15 hover:text-white"
                            >
                              <Eye size={14} weight="light" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveFromMyList(anime.id)}
                              aria-label={`${title} listeden kaldır`}
                              title="Listeden çıkar"
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-rose-500/20 bg-rose-500/10 text-rose-300 fluid-transition hover:bg-rose-500/25"
                            >
                              <Trash size={14} weight="light" aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                </>
              )}
            </div>

            {availableQuickAdds.length > 0 && myList.length < 10 && (
              <div className="mt-5 border-t border-white/10 pt-4">
                <p className="mb-2 text-xs font-medium text-slate-400">
                  Hızlı Ekle (Popüler Öneriler):
                </p>
                <div className="flex flex-wrap gap-2">
                  {availableQuickAdds.map((anime) => (
                    <button
                      key={anime.id}
                      type="button"
                      onClick={() => onAddQuickAnime(anime)}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-white/5 px-3 py-1 text-xs text-slate-200 fluid-transition hover:border-blue-400/50 hover:bg-blue-500/15"
                    >
                      <span>+ {getDisplayTitle(anime)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
})
