import {
  CaretLeft,
  CaretRight,
  Check,
  MagnifyingGlass,
  Plus,
  Shuffle,
  Star,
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
} from 'react'
import {
  getDisplayTitle,
  getPosterPlaceholderSvg,
  translateGenre,
} from '../data/turkishTaxonomy'
import {
  fetchMoodRecommendations,
  fetchSimilarAnimeByVibe,
  searchAniListAnime,
  searchLocalIndexInstant,
} from '../services/anilist'
import type {
  AnimeItem,
  LengthPresetId,
  MoodPresetId,
  MoodRecommendationItem,
  SimilarAnimeMatch,
} from '../types/anime'
import { isImeComposing } from '../utils/webPlatform'

interface WhatToWatchPanelProps {
  safeMode: boolean
  myList: AnimeItem[]
  myListIds: Set<number>
  onOpenDetail: (anime: AnimeItem) => void
  onPrefetchDetail?: (anime: AnimeItem) => void
  onToggleMyList: (anime: AnimeItem) => void
}

type PickerSubMode = 'mood' | 'similar'

const MOOD_OPTIONS: Array<{ id: MoodPresetId; label: string }> = [
  { id: 'all', label: 'Karışık' },
  { id: 'action', label: 'Aksiyon' },
  { id: 'dark', label: 'Karanlık' },
  { id: 'comedy', label: 'Komedi' },
  { id: 'romance', label: 'Romantik' },
  { id: 'fantasy', label: 'Fantastik' },
  { id: 'scifi', label: 'Bilim Kurgu' },
  { id: 'ecchi', label: '16+' },
]

const LENGTH_PRESETS: Array<{ id: LengthPresetId; label: string }> = [
  { id: 'any', label: 'Tümü' },
  { id: 'short', label: 'Kısa (12)' },
  { id: 'medium', label: 'Orta (24)' },
  { id: 'long', label: 'Uzun (25+)' },
]

const POPULAR_SIMILAR_SEEDS: Array<{ id: number; label: string }> = [
  { id: 16498, label: 'Attack on Titan' },
  { id: 1535, label: 'Death Note' },
  { id: 113415, label: 'Jujutsu Kaisen' },
  { id: 154587, label: 'Frieren' },
  { id: 9253, label: 'Steins;Gate' },
]

const PAGE_SIZE = 4

export const WhatToWatchPanel = memo(function WhatToWatchPanel({
  safeMode,
  myList,
  myListIds,
  onOpenDetail,
  onPrefetchDetail,
  onToggleMyList,
}: WhatToWatchPanelProps) {
  const [subMode, setSubMode] = useState<PickerSubMode>('mood')

  // Mode 1: Mood Picker
  const [mood, setMood] = useState<MoodPresetId>('all')
  const [lengthPreset, setLengthPreset] = useState<LengthPresetId>('any')
  const [finishedOnly, setFinishedOnly] = useState<boolean>(false)
  const [pickerPool, setPickerPool] = useState<MoodRecommendationItem[]>([])
  const [pageIndex, setPageIndex] = useState<number>(0)
  const [pickerLoading, setPickerLoading] = useState(false)
  const [pagingNext, setPagingNext] = useState(false)
  const [hasMorePool, setHasMorePool] = useState(false)

  const batchIndexRef = useRef<number>(0)
  const loadingMoreRef = useRef<Promise<number> | null>(null)
  const lastFilterKeyRef = useRef<string>('')
  const pickerPoolRef = useRef<MoodRecommendationItem[]>([])
  const activeFilterKey = `${mood}_${lengthPreset}_${finishedOnly}`

  useEffect(() => {
    pickerPoolRef.current = pickerPool
  }, [pickerPool])

  const prefetchNextBatch = useCallback((): Promise<number> => {
    if (loadingMoreRef.current) return loadingMoreRef.current
    if (!hasMorePool) return Promise.resolve(pickerPoolRef.current.length)

    const targetFilterKey = activeFilterKey
    const nextBatch = batchIndexRef.current + 1

    const promise = (async () => {
      try {
        const res = await fetchMoodRecommendations(
          mood,
          lengthPreset,
          70,
          'any',
          finishedOnly,
          nextBatch,
        )
        if (lastFilterKeyRef.current !== targetFilterKey) {
          return pickerPoolRef.current.length
        }
        batchIndexRef.current = nextBatch
        setHasMorePool(res.hasMore)
        if (res.items.length > 0) {
          const existingIds = new Set(pickerPoolRef.current.map((entry) => entry.anime.id))
          const additions = res.items.filter((entry) => !existingIds.has(entry.anime.id))
          if (additions.length > 0) {
            const nextPool = [...pickerPoolRef.current, ...additions]
            pickerPoolRef.current = nextPool
            setPickerPool(nextPool)
            return nextPool.length
          }
        }
        return pickerPoolRef.current.length
      } finally {
        loadingMoreRef.current = null
      }
    })()

    loadingMoreRef.current = promise
    return promise
  }, [activeFilterKey, finishedOnly, hasMorePool, lengthPreset, mood])

  const handleNextPage = useCallback(async () => {
    if (pickerLoading || pagingNext) return
    const currentPool = pickerPoolRef.current
    if (currentPool.length <= PAGE_SIZE) return

    const nextPage = pageIndex + 1
    const nextStart = nextPage * PAGE_SIZE
    const nextEnd = nextStart + PAGE_SIZE

    if (nextEnd <= currentPool.length) {
      setPageIndex(nextPage)
      if (hasMorePool && currentPool.length - nextEnd <= PAGE_SIZE * 2) {
        void prefetchNextBatch()
      }
      return
    }

    if (hasMorePool) {
      setPagingNext(true)
      try {
        const updatedLen = await prefetchNextBatch()
        if (nextStart < updatedLen) {
          setPageIndex(nextPage)
        } else {
          setPageIndex(0)
        }
      } finally {
        setPagingNext(false)
      }
      return
    }

    if (nextStart < currentPool.length) {
      setPageIndex(nextPage)
    } else {
      setPageIndex(0)
    }
  }, [hasMorePool, pageIndex, pagingNext, pickerLoading, prefetchNextBatch])

  const handlePrevPage = useCallback(() => {
    const totalPages = Math.max(1, Math.ceil(pickerPool.length / PAGE_SIZE))
    if (totalPages <= 1) return
    setPageIndex((prev) => (prev - 1 + totalPages) % totalPages)
  }, [pickerPool.length])

  const handleRandomPage = useCallback(() => {
    const completePages = Math.floor(pickerPool.length / PAGE_SIZE)
    if (completePages <= 1) return
    let randomPage = Math.floor(Math.random() * completePages)
    if (randomPage === pageIndex) {
      randomPage = (pageIndex + 1) % completePages
    }
    setPageIndex(randomPage)
  }, [pageIndex, pickerPool.length])

  useEffect(() => {
    if (subMode !== 'mood') return
    if (lastFilterKeyRef.current === activeFilterKey && pickerPoolRef.current.length > 0) {
      return
    }
    let active = true

    const initMood = async () => {
      setPickerLoading(true)
      setPickerPool([])
      pickerPoolRef.current = []
      setPageIndex(0)
      try {
        const res = await fetchMoodRecommendations(
          mood,
          lengthPreset,
          70,
          'any',
          finishedOnly,
          0,
        )
        if (!active) return
        lastFilterKeyRef.current = activeFilterKey
        batchIndexRef.current = 0
        pickerPoolRef.current = res.items
        setPickerPool(res.items)
        setPageIndex(0)
        setHasMorePool(res.hasMore)
      } finally {
        if (active) setPickerLoading(false)
      }
    }

    void initMood()
    return () => {
      active = false
    }
  }, [subMode, activeFilterKey, mood, lengthPreset, finishedOnly])

  // Preload the next 4 poster images in background so "Sonraki" renders instantly
  useEffect(() => {
    if (subMode !== 'mood' || pickerPool.length <= PAGE_SIZE) return
    const nextStart = (pageIndex + 1) * PAGE_SIZE
    const upcoming = pickerPool.slice(nextStart, nextStart + PAGE_SIZE)
    for (const item of upcoming) {
      if (item.anime.coverImage) {
        const img = new Image()
        img.src = item.anime.coverImage
      }
    }
  }, [subMode, pickerPool, pageIndex])

  const visiblePicks = useMemo(() => {
    if (pickerPool.length === 0) return []
    const start = pageIndex * PAGE_SIZE
    const slice = pickerPool.slice(start, start + PAGE_SIZE)
    return slice.map((entry, idx) => ({ entry, rank: start + idx + 1 }))
  }, [pickerPool, pageIndex])

  // Mode 2: Similar to Watched
  const [similarQuery, setSimilarQuery] = useState('')
  const [similarDropdownOpen, setSimilarDropdownOpen] = useState(false)
  const [similarSearchResults, setSimilarSearchResults] = useState<AnimeItem[]>([])
  const [similarSearching, setSimilarSearching] = useState(false)
  const [selectedSourceId, setSelectedSourceId] = useState<number | null>(
    () => myList[0]?.id ?? POPULAR_SIMILAR_SEEDS[0].id,
  )
  const [similarSourceAnime, setSimilarSourceAnime] = useState<AnimeItem | null>(null)
  const [similarMatches, setSimilarMatches] = useState<SimilarAnimeMatch[]>([])
  const [similarLoading, setSimilarLoading] = useState(false)

  const searchWrapRef = useRef<HTMLDivElement>(null)
  const searchAbortRef = useRef<AbortController | null>(null)
  const skipSearchEffectRef = useRef(false)

  useEffect(() => {
    if (!similarDropdownOpen) return
    const onDown = (e: PointerEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSimilarDropdownOpen(false)
      }
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [similarDropdownOpen])

  useEffect(() => {
    if (skipSearchEffectRef.current) {
      skipSearchEffectRef.current = false
      return
    }
    const trimmed = similarQuery.trim()
    if (!trimmed) {
      searchAbortRef.current?.abort()
      return
    }

    const instant = searchLocalIndexInstant(trimmed, '').slice(0, 6)
    setSimilarSearchResults(instant)
    setSimilarDropdownOpen(true)

    const timer = window.setTimeout(() => {
      searchAbortRef.current?.abort()
      const ctrl = new AbortController()
      searchAbortRef.current = ctrl
      setSimilarSearching(true)

      void searchAniListAnime(trimmed, '', ctrl.signal)
        .then((res) => {
          if (!ctrl.signal.aborted && res.items.length > 0) {
            setSimilarSearchResults(res.items.slice(0, 6))
          }
        })
        .catch(() => {
          // Ignore aborts
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setSimilarSearching(false)
        })
    }, 100)

    return () => window.clearTimeout(timer)
  }, [similarQuery])

  useEffect(() => {
    if (subMode !== 'similar' || !selectedSourceId) return
    const controller = new AbortController()
    let active = true

    const loadSimilar = async () => {
      setSimilarLoading(true)
      try {
        const res = await fetchSimilarAnimeByVibe(selectedSourceId, controller.signal)
        if (!active || controller.signal.aborted) return
        if (res) {
          setSimilarSourceAnime(res.source)
          setSimilarMatches(res.matches)
        } else {
          setSimilarMatches([])
        }
      } catch {
        // Ignore aborts
      } finally {
        if (active && !controller.signal.aborted) setSimilarLoading(false)
      }
    }

    void loadSimilar()
    return () => {
      active = false
      controller.abort()
    }
  }, [subMode, selectedSourceId])

  const handleSelectSimilarSource = useCallback((id: number, label?: string) => {
    searchAbortRef.current?.abort()
    skipSearchEffectRef.current = true
    setSelectedSourceId(id)
    if (label) setSimilarQuery(label)
    setSimilarDropdownOpen(false)
    setSubMode('similar')
  }, [])

  const handleSimilarSearchSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (similarSearchResults.length > 0) {
      const first = similarSearchResults[0]
      handleSelectSimilarSource(first.id, getDisplayTitle(first))
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[288px_1fr] lg:items-start">
      {/* LEFT SIDEBAR: Distinct Selection Box */}
      <aside className="rounded-2xl border border-white/12 bg-[#0d111d]/95 p-4 shadow-[0_16px_42px_rgba(0,0,0,0.45)] sm:p-5 lg:sticky lg:top-20">
        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Öneri modu"
          className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/40 p-1"
        >
          <button
            id="picker-tab-mood"
            type="button"
            role="tab"
            aria-selected={subMode === 'mood'}
            onClick={() => setSubMode('mood')}
            className={`cursor-pointer rounded-lg py-2 text-xs font-semibold fluid-transition ${
              subMode === 'mood'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Moda Göre
          </button>

          <button
            id="picker-tab-similar"
            type="button"
            role="tab"
            aria-selected={subMode === 'similar'}
            onClick={() => setSubMode('similar')}
            className={`cursor-pointer rounded-lg py-2 text-xs font-semibold fluid-transition ${
              subMode === 'similar'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Benzer Seri
          </button>
        </div>

        {/* Left Sidebar Body — Mode 1: Mood Filters */}
        {subMode === 'mood' ? (
          <div className="mt-5 flex flex-col gap-5">
            <div>
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Tarz Seç
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {MOOD_OPTIONS.map((opt) => {
                  const active = mood === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setMood(opt.id)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-2 text-left text-xs font-semibold fluid-transition active:scale-[0.98] ${
                        active
                          ? 'border-white/30 bg-white text-slate-950'
                          : 'border-white/8 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.07] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="border-t border-white/8 pt-4">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Uzunluk
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {LENGTH_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={lengthPreset === p.id}
                    onClick={() => setLengthPreset(p.id)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-semibold fluid-transition ${
                      lengthPreset === p.id
                        ? 'border-rose-400/60 bg-rose-500/20 text-white'
                        : 'border-white/8 bg-white/[0.025] text-slate-400 hover:border-white/20 hover:text-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-white/8 pt-4">
              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium text-slate-200 select-none">
                <span>Sadece bitmiş seriler</span>
                <input
                  type="checkbox"
                  checked={finishedOnly}
                  onChange={(e) => setFinishedOnly(e.target.checked)}
                  className="h-4 w-4 cursor-pointer rounded accent-rose-500"
                />
              </label>
            </div>

            <div className="flex items-center gap-1.5 border-t border-white/8 pt-4">
              <button
                type="button"
                disabled={pickerLoading || pickerPool.length <= PAGE_SIZE}
                onClick={handlePrevPage}
                aria-label="Önceki öneriler"
                title="Önceki"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-slate-300 fluid-transition hover:border-white/25 hover:text-white disabled:opacity-35"
              >
                <CaretLeft size={14} weight="bold" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={pickerLoading || pickerPool.length <= PAGE_SIZE}
                onClick={handleRandomPage}
                aria-label="Karıştır"
                title="Karıştır"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-slate-300 fluid-transition hover:border-white/25 hover:text-white disabled:opacity-35"
              >
                <Shuffle size={14} weight="bold" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={pickerLoading || pagingNext || pickerPool.length <= PAGE_SIZE}
                onClick={() => void handleNextPage()}
                className="inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white fluid-transition hover:bg-rose-500 active:scale-[0.98] disabled:opacity-35"
              >
                <span>{pagingNext ? 'Yükleniyor...' : 'Sonraki 4'}</span>
                <CaretRight size={13} weight="bold" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          /* Left Sidebar Body — Mode 2: Similar Source Picker */
          <div className="mt-5 flex flex-col gap-4">
            <div ref={searchWrapRef} className="relative">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Referans Anime
              </p>
              <form onSubmit={handleSimilarSearchSubmit} className="relative">
                <MagnifyingGlass
                  size={15}
                  weight="light"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={similarQuery}
                  onFocus={() => {
                    if (similarQuery.trim() && similarSearchResults.length > 0) {
                      setSimilarDropdownOpen(true)
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value
                    setSimilarQuery(val)
                    if (!val.trim()) {
                      searchAbortRef.current?.abort()
                      setSimilarSearchResults([])
                      setSimilarSearching(false)
                      setSimilarDropdownOpen(false)
                    } else {
                      setSimilarDropdownOpen(true)
                    }
                  }}
                  onKeyDown={(e) => {
                    if (isImeComposing(e)) return
                    if (e.key === 'Escape') setSimilarDropdownOpen(false)
                  }}
                  placeholder="Anime adı yaz..."
                  aria-label="Benzer anime bulmak için anime ara"
                  className="h-9 w-full rounded-lg border border-white/12 bg-black/45 pl-9 pr-8 text-xs text-white placeholder:text-slate-500 fluid-transition focus:border-white/30 focus:outline-none"
                />
                {similarQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      searchAbortRef.current?.abort()
                      setSimilarQuery('')
                      setSimilarSearchResults([])
                      setSimilarDropdownOpen(false)
                    }}
                    aria-label="Aramayı temizle"
                    className="absolute right-2 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-slate-400 hover:text-white"
                  >
                    <X size={12} weight="bold" aria-hidden="true" />
                  </button>
                )}
              </form>

              {similarDropdownOpen && similarQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-60 overflow-y-auto rounded-xl border border-white/15 bg-[#0c0f1a]/98 p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.9)] backdrop-blur-xl">
                  {similarSearching && similarSearchResults.length === 0 ? (
                    <p className="px-3 py-3 text-center text-xs text-slate-400">
                      Aranıyor...
                    </p>
                  ) : similarSearchResults.length === 0 ? (
                    <p className="px-3 py-3 text-center text-xs text-slate-400">
                      Sonuç bulunamadı.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-0.5">
                      {similarSearchResults.map((anime) => {
                        const title = getDisplayTitle(anime)
                        return (
                          <li key={anime.id}>
                            <button
                              type="button"
                              onClick={() => handleSelectSimilarSource(anime.id, title)}
                              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left fluid-transition hover:bg-white/[0.08]"
                            >
                              <img
                                src={anime.coverImage}
                                alt={title}
                                className="h-8 w-6 shrink-0 rounded object-cover"
                              />
                              <span className="min-w-0 flex-1 truncate text-xs font-medium text-white">
                                {title}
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

            <div className="border-t border-white/8 pt-4">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Hızlı Seçim
              </p>
              <div className="flex flex-wrap gap-1.5">
                {myList.slice(0, 3).map((item) => {
                  const title = getDisplayTitle(item)
                  const active = selectedSourceId === item.id
                  return (
                    <button
                      key={`ml-${item.id}`}
                      type="button"
                      onClick={() => handleSelectSimilarSource(item.id, title)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium fluid-transition ${
                        active
                          ? 'border-white/30 bg-white text-slate-950'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:text-white'
                      }`}
                    >
                      {title}
                    </button>
                  )
                })}
                {POPULAR_SIMILAR_SEEDS.filter(
                  (s) => !myList.slice(0, 3).some((m) => m.id === s.id),
                ).map((seed) => {
                  const active = selectedSourceId === seed.id
                  return (
                    <button
                      key={seed.id}
                      type="button"
                      onClick={() => handleSelectSimilarSource(seed.id, seed.label)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium fluid-transition ${
                        active
                          ? 'border-white/30 bg-white text-slate-950'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:text-white'
                      }`}
                    >
                      {seed.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {similarSourceAnime && (
              <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <img
                  src={similarSourceAnime.coverImage}
                  alt=""
                  className="h-12 w-9 shrink-0 rounded-md object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">
                    Seçili Seri
                  </p>
                  <p className="truncate text-xs font-bold text-white">
                    {getDisplayTitle(similarSourceAnime)}
                  </p>
                  {similarSourceAnime.genres.length > 0 && (
                    <p className="truncate text-[10px] text-slate-400">
                      {similarSourceAnime.genres.slice(0, 3).map(translateGenre).join(', ')}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* RIGHT CONTENT STAGE: Dedicated Anime Results Showcase */}
      <div className="min-w-0">
        {subMode === 'mood' ? (
          <div
            role="tabpanel"
            aria-labelledby="picker-tab-mood"
            className="panel-animate flex flex-col gap-4"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-base font-bold text-white sm:text-lg">
                {MOOD_OPTIONS.find((m) => m.id === mood)?.label ?? 'Öneriler'} Seçkisi
              </h2>
              <span className="text-xs text-slate-400">
                {pickerLoading ? 'Yükleniyor...' : `Sayfa ${pageIndex + 1}`}
              </span>
            </div>

            {pickerLoading && visiblePicks.length === 0 ? (
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="flex flex-col gap-2">
                    <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-white/[0.04]" />
                    <div className="h-3.5 w-3/4 animate-pulse rounded bg-white/[0.04]" />
                  </div>
                ))}
              </div>
            ) : visiblePicks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/12 py-14 text-center">
                <p className="text-sm font-medium text-slate-200">
                  Bu seçime uyan anime bulunamadı.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMood('all')
                    setLengthPreset('any')
                    setFinishedOnly(false)
                  }}
                  className="mt-2.5 cursor-pointer text-xs font-semibold text-rose-300 underline underline-offset-4 hover:text-rose-200"
                >
                  Filtreleri sıfırla
                </button>
              </div>
            ) : (
              <div
                key={`${activeFilterKey}-${pageIndex}`}
                className="stagger-grid grid grid-cols-2 gap-4 xl:grid-cols-4"
              >
                {visiblePicks.map(({ entry }) => {
                  const anime = entry.anime
                  const title = getDisplayTitle(anime)
                  const inList = myListIds.has(anime.id)
                  const shouldBlur = safeMode && anime.isEcchi
                  const topGenres = anime.genres.slice(0, 2).map(translateGenre).join(', ')

                  return (
                    <article
                      key={anime.id}
                      onPointerEnter={() => onPrefetchDetail?.(anime)}
                      onPointerDown={() => onPrefetchDetail?.(anime)}
                      className="anime-card stagger-item group flex flex-col"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-slate-900">
                        <img
                          key={anime.coverImage}
                          src={anime.coverImage}
                          alt={title}
                          decoding="async"
                          onError={(e) => {
                            e.currentTarget.src = getPosterPlaceholderSvg(title)
                          }}
                          className={`h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] ${
                            shouldBlur ? 'scale-110 blur-md' : ''
                          }`}
                        />

                        {anime.averageScore && (
                          <span className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-0.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 backdrop-blur-sm">
                            <Star size={10} weight="fill" aria-hidden="true" />
                            {anime.averageScore}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => onToggleMyList(anime)}
                          aria-label={inList ? `${title} listemde` : `${title} listeme ekle`}
                          title={inList ? 'Listemden çıkar' : 'Listeme ekle'}
                          className={`card-action absolute bottom-2 right-2 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border backdrop-blur-md fluid-transition active:scale-95 ${
                            inList
                              ? 'border-emerald-400/60 bg-emerald-600/85 text-white'
                              : 'border-white/20 bg-black/65 text-white opacity-90 hover:bg-rose-600 sm:opacity-0 sm:group-hover:opacity-100'
                          }`}
                        >
                          {inList ? (
                            <Check size={13} weight="bold" aria-hidden="true" />
                          ) : (
                            <Plus size={13} weight="bold" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      <div className="pt-2.5">
                        <h3>
                          <button
                            type="button"
                            onClick={() => onOpenDetail(anime)}
                            className="card-link line-clamp-1 cursor-pointer text-left font-display text-[13.5px] font-bold text-slate-100 group-hover:text-white"
                          >
                            {title}
                          </button>
                        </h3>
                        <p className="mt-0.5 truncate text-[11px] text-slate-400">
                          {anime.episodes ? `${anime.episodes} Böl` : 'Yayında'}
                          {anime.seasonYear ? ` • ${anime.seasonYear}` : ''}
                          {topGenres ? ` • ${topGenres}` : ''}
                        </p>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          <div
            role="tabpanel"
            aria-labelledby="picker-tab-similar"
            className="panel-animate flex flex-col gap-4"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-base font-bold text-white sm:text-lg">
                {similarSourceAnime
                  ? `${getDisplayTitle(similarSourceAnime)} Benzerleri`
                  : 'Benzer Seriler'}
              </h2>
              {!similarLoading && (
                <span className="text-xs text-slate-400">
                  {Math.min(8, similarMatches.length)} öneri
                </span>
              )}
            </div>

            {similarLoading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div key={idx} className="flex flex-col gap-2">
                    <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-white/[0.04]" />
                    <div className="h-3.5 w-3/4 animate-pulse rounded bg-white/[0.04]" />
                  </div>
                ))}
              </div>
            ) : similarMatches.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/12 py-14 text-center">
                <p className="text-xs text-slate-400">
                  Bu seri için benzer öneri bulunamadı.
                </p>
              </div>
            ) : (
              <div
                key={selectedSourceId ?? 'none'}
                className="stagger-grid grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4"
              >
                {similarMatches.slice(0, 8).map((match) => {
                  const title = getDisplayTitle(match.anime)
                  const inList = myListIds.has(match.anime.id)
                  const shouldBlur = safeMode && match.anime.isEcchi
                  const sharedLine = match.sharedGenres
                    .slice(0, 2)
                    .map(translateGenre)
                    .join(', ')

                  return (
                    <article
                      key={match.anime.id}
                      onPointerEnter={() => onPrefetchDetail?.(match.anime)}
                      onPointerDown={() => onPrefetchDetail?.(match.anime)}
                      className="anime-card stagger-item group flex flex-col"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-slate-900">
                        <img
                          src={match.anime.coverImage}
                          alt={title}
                          decoding="async"
                          onError={(e) => {
                            e.currentTarget.src = getPosterPlaceholderSvg(title)
                          }}
                          className={`h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] ${
                            shouldBlur ? 'scale-110 blur-md' : ''
                          }`}
                        />

                        {match.anime.averageScore && (
                          <span className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-0.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 backdrop-blur-sm">
                            <Star size={10} weight="fill" aria-hidden="true" />
                            {match.anime.averageScore}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => onToggleMyList(match.anime)}
                          aria-label={inList ? `${title} listemde` : `${title} listeme ekle`}
                          title={inList ? 'Listemden çıkar' : 'Listeme ekle'}
                          className={`card-action absolute bottom-2 right-2 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border backdrop-blur-md fluid-transition active:scale-95 ${
                            inList
                              ? 'border-emerald-400/60 bg-emerald-600/85 text-white'
                              : 'border-white/20 bg-black/65 text-white opacity-90 hover:bg-rose-600 sm:opacity-0 sm:group-hover:opacity-100'
                          }`}
                        >
                          {inList ? (
                            <Check size={13} weight="bold" aria-hidden="true" />
                          ) : (
                            <Plus size={13} weight="bold" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      <div className="pt-2.5">
                        <h3>
                          <button
                            type="button"
                            onClick={() => onOpenDetail(match.anime)}
                            className="card-link line-clamp-1 cursor-pointer text-left font-display text-[13.5px] font-bold text-slate-100 group-hover:text-white"
                          >
                            {title}
                          </button>
                        </h3>
                        <p className="mt-0.5 truncate text-[11px] text-slate-400">
                          {match.anime.seasonYear ? `${match.anime.seasonYear}` : ''}
                          {match.anime.seasonYear && sharedLine ? ' • ' : ''}
                          {sharedLine || 'Benzer atmosfer'}
                        </p>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
})
