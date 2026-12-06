import {
  CaretLeft,
  CaretRight,
  Check,
  Compass,
  DiceFive,
  Flame,
  Heart,
  Lightning,
  MagicWand,
  MagnifyingGlass,
  MoonStars,
  Planet,
  Plus,
  Shuffle,
  Smiley,
  Sparkle,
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
  type ComponentType,
  type FormEvent,
} from 'react'
import { getDisplayTitle, getPosterPlaceholderSvg } from '../data/turkishTaxonomy'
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
  onToggleMyList: (anime: AnimeItem) => void
}

type PickerSubMode = 'mood' | 'similar'

interface MoodTileMeta {
  id: MoodPresetId
  label: string
  icon: ComponentType<{ size?: number; weight?: 'light' | 'fill' | 'bold'; className?: string }>
  accentClass: string
}

const MOOD_CARDS: MoodTileMeta[] = [
  { id: 'all', label: 'Karışık', icon: Sparkle, accentClass: 'text-amber-300' },
  { id: 'action', label: 'Adrenalin', icon: Lightning, accentClass: 'text-orange-400' },
  { id: 'dark', label: 'Karanlık', icon: MoonStars, accentClass: 'text-violet-300' },
  { id: 'comedy', label: 'Komedi', icon: Smiley, accentClass: 'text-emerald-300' },
  { id: 'romance', label: 'Romantik', icon: Heart, accentClass: 'text-pink-400' },
  { id: 'fantasy', label: 'Fantastik', icon: MagicWand, accentClass: 'text-sky-300' },
  { id: 'scifi', label: 'Bilim Kurgu', icon: Planet, accentClass: 'text-cyan-300' },
  { id: 'ecchi', label: '16+ Ecchi', icon: Flame, accentClass: 'text-rose-400' },
]

const LENGTH_PRESETS: Array<{ id: LengthPresetId; label: string }> = [
  { id: 'any', label: 'Tüm Uzunluk' },
  { id: 'short', label: 'Kısa' },
  { id: 'medium', label: 'Orta' },
  { id: 'long', label: 'Uzun' },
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
  onToggleMyList,
}: WhatToWatchPanelProps) {
  const [subMode, setSubMode] = useState<PickerSubMode>('mood')

  // Mode 1: Simple Mood Picker
  const [mood, setMood] = useState<MoodPresetId>('all')
  const [lengthPreset, setLengthPreset] = useState<LengthPresetId>('any')
  const [finishedOnly, setFinishedOnly] = useState<boolean>(false)
  const [pickerPool, setPickerPool] = useState<MoodRecommendationItem[]>([])
  const [pageOffset, setPageOffset] = useState<number>(0)
  const [pickerLoading, setPickerLoading] = useState(false)
  const [hasMorePool, setHasMorePool] = useState(false)

  const batchIndexRef = useRef<number>(0)
  const loadingMoreRef = useRef<boolean>(false)
  const lastFilterKeyRef = useRef<string>('')
  const activeFilterKey = `${mood}_${lengthPreset}_${finishedOnly}`

  const prefetchNextBatch = useCallback(async () => {
    if (loadingMoreRef.current || !hasMorePool) return
    const targetFilterKey = activeFilterKey
    const nextBatch = batchIndexRef.current + 1
    loadingMoreRef.current = true
    try {
      const res = await fetchMoodRecommendations(
        mood,
        lengthPreset,
        70,
        'any',
        finishedOnly,
        nextBatch,
      )
      if (lastFilterKeyRef.current !== targetFilterKey) return
      batchIndexRef.current = nextBatch
      setHasMorePool(res.hasMore)
      if (res.items.length > 0) {
        setPickerPool((prev) => {
          const existingIds = new Set(prev.map((entry) => entry.anime.id))
          const additions = res.items.filter((entry) => !existingIds.has(entry.anime.id))
          return additions.length > 0 ? [...prev, ...additions] : prev
        })
      }
    } finally {
      loadingMoreRef.current = false
    }
  }, [activeFilterKey, finishedOnly, hasMorePool, lengthPreset, mood])

  const handleNextPage = useCallback(() => {
    if (pickerPool.length <= PAGE_SIZE) return
    const nextOffset = (pageOffset + PAGE_SIZE) % pickerPool.length
    setPageOffset(nextOffset)
    if (hasMorePool && nextOffset >= pickerPool.length - 16) {
      void prefetchNextBatch()
    }
  }, [hasMorePool, pageOffset, pickerPool.length, prefetchNextBatch])

  const handlePrevPage = useCallback(() => {
    if (pickerPool.length <= PAGE_SIZE) return
    setPageOffset((prev) => (prev - PAGE_SIZE + pickerPool.length) % pickerPool.length)
  }, [pickerPool.length])

  const handleRandomPage = useCallback(() => {
    if (pickerPool.length <= PAGE_SIZE) return
    const maxPages = Math.max(1, Math.floor(pickerPool.length / PAGE_SIZE))
    const randomPage = Math.floor(Math.random() * maxPages)
    let nextOffset = randomPage * PAGE_SIZE
    if (nextOffset === pageOffset) {
      nextOffset = (pageOffset + PAGE_SIZE) % pickerPool.length
    }
    setPageOffset(nextOffset)
  }, [pageOffset, pickerPool.length])

  useEffect(() => {
    if (subMode !== 'mood') return
    if (lastFilterKeyRef.current === activeFilterKey && pickerPool.length > 0) return
    let active = true

    const initMood = async () => {
      setPickerLoading(true)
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
        setPickerPool(res.items)
        setPageOffset(0)
        setHasMorePool(res.hasMore)
      } finally {
        if (active) setPickerLoading(false)
      }
    }

    void initMood()
    return () => {
      active = false
    }
  }, [subMode, activeFilterKey, mood, lengthPreset, finishedOnly, pickerPool.length])

  const visiblePicks = useMemo(() => {
    if (pickerPool.length === 0) return []
    const count = Math.min(PAGE_SIZE, pickerPool.length)
    const slice: Array<{ entry: MoodRecommendationItem; rank: number }> = []
    for (let i = 0; i < count; i++) {
      const idx = (pageOffset + i) % pickerPool.length
      slice.push({ entry: pickerPool[idx], rank: idx + 1 })
    }
    return slice
  }, [pickerPool, pageOffset])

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
    <div className="flex flex-col gap-4">
      {/* Simple 2-Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.025] p-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={subMode === 'mood'}
            onClick={() => setSubMode('mood')}
            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-4 text-xs font-bold fluid-transition ${
              subMode === 'mood'
                ? 'border-rose-400/70 bg-rose-500/20 text-white'
                : 'border-transparent text-slate-300 hover:bg-white/[0.05] hover:text-white'
            }`}
          >
            <DiceFive size={15} weight="light" aria-hidden="true" />
            <span>Moda Göre Öner</span>
          </button>

          <button
            type="button"
            aria-pressed={subMode === 'similar'}
            onClick={() => setSubMode('similar')}
            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-4 text-xs font-bold fluid-transition ${
              subMode === 'similar'
                ? 'border-rose-400/70 bg-rose-500/20 text-white'
                : 'border-transparent text-slate-300 hover:bg-white/[0.05] hover:text-white'
            }`}
          >
            <Compass size={15} weight="light" aria-hidden="true" />
            <span>Sevdiğime Benzer</span>
          </button>
        </div>

        <span className="hidden pr-2 text-xs text-slate-400 sm:inline">
          Detaylar için beğendiğin kartın üstüne tıkla
        </span>
      </div>

      {/* MODE 1: CLEAN, EFFORTLESS MOOD PICKER */}
      {subMode === 'mood' && (
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-3.5 sm:p-4">
            {/* Compact 8-Pill Mood Bar */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
              {MOOD_CARDS.map((card) => {
                const active = mood === card.id
                const Icon = card.icon
                return (
                  <button
                    key={card.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMood(card.id)}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold fluid-transition ${
                      active
                        ? 'border-rose-400/75 bg-rose-500/20 text-white'
                        : 'border-white/8 bg-white/[0.025] text-slate-300 hover:border-white/20 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <Icon
                      size={14}
                      weight={active ? 'fill' : 'light'}
                      className={active ? 'text-white' : card.accentClass}
                    />
                    <span className="truncate">{card.label}</span>
                  </button>
                )
              })}
            </div>

            {/* Single Simple Filter + Refresh Bar */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-white/8 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/30 p-0.5">
                  {LENGTH_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={lengthPreset === p.id}
                      onClick={() => setLengthPreset(p.id)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold fluid-transition ${
                        lengthPreset === p.id
                          ? 'bg-rose-500/30 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-black/30 px-3 text-[11px] font-semibold text-slate-200 select-none hover:border-white/20">
                  <input
                    type="checkbox"
                    checked={finishedOnly}
                    onChange={(e) => setFinishedOnly(e.target.checked)}
                    className="h-3.5 w-3.5 cursor-pointer rounded accent-rose-500"
                  />
                  <span>Sadece Bitmiş</span>
                </label>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pickerLoading || pickerPool.length <= PAGE_SIZE}
                  onClick={handlePrevPage}
                  aria-label="Önceki öneriler"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-slate-200 fluid-transition hover:border-white/25 hover:text-white disabled:opacity-40"
                >
                  <CaretLeft size={14} weight="bold" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  disabled={pickerLoading || pickerPool.length <= PAGE_SIZE}
                  onClick={handleNextPage}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white fluid-transition hover:bg-rose-500 disabled:opacity-40"
                >
                  <span>Sonraki 4 Öneri</span>
                  <CaretRight size={14} weight="bold" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  disabled={pickerLoading || pickerPool.length <= PAGE_SIZE}
                  onClick={handleRandomPage}
                  aria-label="Rastgele öneriler"
                  title="Rastgele"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-slate-200 fluid-transition hover:border-rose-400/50 hover:text-white disabled:opacity-40"
                >
                  <Shuffle size={14} weight="bold" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Clean 4-Card Poster Grid (Zero Clutter) */}
          {pickerLoading && visiblePicks.length === 0 ? (
            <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-72 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]"
                />
              ))}
            </div>
          ) : visiblePicks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-12 text-center">
              <p className="text-sm font-semibold text-white">
                Bu seçime uyan anime bulunamadı.
              </p>
              <button
                type="button"
                onClick={() => {
                  setMood('all')
                  setLengthPreset('any')
                  setFinishedOnly(false)
                }}
                className="mt-3 cursor-pointer rounded-xl border border-rose-400/60 bg-rose-500/20 px-4 py-1.5 text-xs font-semibold text-white"
              >
                Filtreleri Sıfırla
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
              {visiblePicks.map(({ entry, rank }) => {
                const anime = entry.anime
                const title = getDisplayTitle(anime)
                const inList = myListIds.has(anime.id)
                const shouldBlur = safeMode && anime.isEcchi

                return (
                  <article
                    key={`${anime.id}-${rank}`}
                    className="anime-card group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#101423]/95 fluid-transition hover:-translate-y-1 hover:border-rose-400/50"
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-900">
                      <img
                        src={anime.coverImage}
                        alt={title}
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.src = getPosterPlaceholderSvg(title)
                        }}
                        className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                          shouldBlur ? 'scale-110 blur-md' : ''
                        }`}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#101423] via-[#101423]/55 to-transparent"
                      />

                      <span className="pointer-events-none absolute left-2 top-2 rounded-lg bg-black/80 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        %{entry.fitPercent} Uyum
                      </span>

                      {anime.averageScore && (
                        <span className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-0.5 rounded-lg bg-black/80 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                          <Star size={10} weight="fill" aria-hidden="true" />
                          %{anime.averageScore}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 items-center justify-between gap-2 p-3">
                      <div className="min-w-0 flex-1">
                        <h3>
                          <button
                            type="button"
                            onClick={() => onOpenDetail(anime)}
                            className="card-link line-clamp-2 cursor-pointer text-left font-display text-sm font-bold leading-snug text-white group-hover:text-rose-200"
                          >
                            {title}
                          </button>
                        </h3>
                        <p className="mt-0.5 truncate text-[11px] text-slate-400">
                          {anime.episodes ? `${anime.episodes} Böl` : 'Yayında'}
                          {anime.seasonYear ? ` • ${anime.seasonYear}` : ''}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleMyList(anime)}
                        aria-label={inList ? `${title} listemde` : `${title} listeme ekle`}
                        className={`card-action inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border fluid-transition ${
                          inList
                            ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                            : 'border-white/12 bg-white/[0.05] text-slate-200 hover:border-rose-400/60 hover:bg-rose-500/20'
                        }`}
                      >
                        {inList ? (
                          <Check size={13} weight="bold" aria-hidden="true" />
                        ) : (
                          <Plus size={13} weight="bold" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* MODE 2: CLEAN SIMILAR ANIME PICKER */}
      {subMode === 'similar' && (
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-3.5 sm:p-4">
            <div ref={searchWrapRef} className="relative">
              <form onSubmit={handleSimilarSearchSubmit} className="relative">
                <MagnifyingGlass
                  size={15}
                  weight="light"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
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
                  placeholder="Sevdiğin bir anime yaz (örn: attack on titan, death note, frieren)..."
                  aria-label="Benzer anime bulmak için anime ara"
                  className="h-10 w-full rounded-xl border border-white/12 bg-black/50 pl-10 pr-10 text-xs text-white placeholder:text-slate-500 focus:border-rose-400/70 focus:outline-none"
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
                    className="absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    <X size={13} weight="bold" aria-hidden="true" />
                  </button>
                )}
              </form>

              {similarDropdownOpen && similarQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-64 overflow-y-auto rounded-2xl border border-white/15 bg-[#0c0f1a]/98 p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.9)]">
                  {similarSearching && similarSearchResults.length === 0 ? (
                    <p className="px-3 py-3 text-center text-xs text-slate-400">Aranıyor...</p>
                  ) : similarSearchResults.length === 0 ? (
                    <p className="px-3 py-3 text-center text-xs text-slate-400">
                      Eşleşen anime bulunamadı.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {similarSearchResults.map((anime) => {
                        const title = getDisplayTitle(anime)
                        return (
                          <li key={anime.id}>
                            <button
                              type="button"
                              onClick={() => handleSelectSimilarSource(anime.id, title)}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left fluid-transition hover:bg-rose-500/15"
                            >
                              <img
                                src={anime.coverImage}
                                alt={title}
                                className="h-9 w-7 shrink-0 rounded object-cover"
                              />
                              <span className="min-w-0 flex-1 truncate text-xs font-semibold text-white">
                                {title}
                              </span>
                              {anime.averageScore && (
                                <span className="text-[11px] font-bold text-amber-300">
                                  %{anime.averageScore}
                                </span>
                              )}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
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
                        ? 'border-rose-400/75 bg-rose-500/20 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:text-white'
                    }`}
                  >
                    {title}
                  </button>
                )
              })}
              {POPULAR_SIMILAR_SEEDS.map((seed) => {
                const active = selectedSourceId === seed.id
                return (
                  <button
                    key={seed.id}
                    type="button"
                    onClick={() => handleSelectSimilarSource(seed.id, seed.label)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium fluid-transition ${
                      active
                        ? 'border-rose-400/75 bg-rose-500/20 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:text-white'
                    }`}
                  >
                    {seed.label}
                  </button>
                )
              })}
            </div>
          </div>

          {similarSourceAnime && !similarLoading && (
            <div className="flex items-center justify-between gap-3 px-1">
              <p className="text-xs text-slate-300">
                <strong className="text-white">{getDisplayTitle(similarSourceAnime)}</strong>{' '}
                sevenler için en yakın seriler
              </p>
              <span className="text-xs font-semibold text-slate-400">
                {similarMatches.length} öneri
              </span>
            </div>
          )}

          {similarLoading ? (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-64 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]"
                />
              ))}
            </div>
          ) : similarMatches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-10 text-center">
              <p className="text-sm font-semibold text-white">
                Bu seri için benzer öneri bulunamadı.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
              {similarMatches.slice(0, 8).map((match) => {
                const title = getDisplayTitle(match.anime)
                const inList = myListIds.has(match.anime.id)
                const shouldBlur = safeMode && match.anime.isEcchi

                return (
                  <article
                    key={match.anime.id}
                    className="anime-card group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#101423]/95 fluid-transition hover:-translate-y-1 hover:border-rose-400/50"
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-900">
                      <img
                        src={match.anime.coverImage}
                        alt={title}
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.src = getPosterPlaceholderSvg(title)
                        }}
                        className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                          shouldBlur ? 'scale-110 blur-md' : ''
                        }`}
                      />
                      <span className="pointer-events-none absolute left-2 top-2 rounded-lg bg-black/80 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        %{match.matchPercent} Benzer
                      </span>
                      {match.anime.averageScore && (
                        <span className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-0.5 rounded-lg bg-black/80 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                          <Star size={10} weight="fill" aria-hidden="true" />
                          %{match.anime.averageScore}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 items-center justify-between gap-2 p-3">
                      <div className="min-w-0 flex-1">
                        <h4>
                          <button
                            type="button"
                            onClick={() => onOpenDetail(match.anime)}
                            className="card-link line-clamp-2 cursor-pointer text-left font-display text-sm font-bold leading-snug text-white group-hover:text-rose-200"
                          >
                            {title}
                          </button>
                        </h4>
                        {match.anime.seasonYear && (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {match.anime.seasonYear}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleMyList(match.anime)}
                        aria-label={inList ? `${title} listemde` : `${title} listeme ekle`}
                        className={`card-action inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border fluid-transition ${
                          inList
                            ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                            : 'border-white/12 bg-white/[0.05] text-slate-200 hover:border-rose-400/60 hover:bg-rose-500/20'
                        }`}
                      >
                        {inList ? (
                          <Check size={13} weight="bold" aria-hidden="true" />
                        ) : (
                          <Plus size={13} weight="bold" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
})
