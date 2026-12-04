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
  Play,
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
import {
  buildTurkishSummary,
  getDisplayTitle,
  getPosterPlaceholderSvg,
  translateFormat,
  translateGenre,
  translateStatus,
} from '../data/turkishTaxonomy'
import {
  fetchMoodRecommendations,
  fetchSimilarAnimeByVibe,
  searchAniListAnime,
  searchLocalIndexInstant,
} from '../services/anilist'
import type {
  AnimeItem,
  EraPresetId,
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
  shortSub: string
  hint: string
  icon: ComponentType<{ size?: number; weight?: 'light' | 'fill' | 'bold'; className?: string }>
  accentClass: string
}

const MOOD_CARDS: MoodTileMeta[] = [
  {
    id: 'all',
    label: 'Karışık',
    shortSub: 'Tüm Başyapıtlar',
    hint: 'Her türden en yüksek puanlı başyapıtlar',
    icon: Sparkle,
    accentClass: 'text-amber-300',
  },
  {
    id: 'action',
    label: 'Adrenalin',
    shortSub: 'Dövüş & Shounen',
    hint: 'Yüksek tempolu dövüş, güçlenme ve shounen gazı',
    icon: Lightning,
    accentClass: 'text-orange-400',
  },
  {
    id: 'dark',
    label: 'Karanlık',
    shortSub: 'Gerilim & Gizem',
    hint: 'Akıl oyunları, psikolojik gerilim ve ters köşe',
    icon: MoonStars,
    accentClass: 'text-violet-300',
  },
  {
    id: 'comedy',
    label: 'Komedi',
    shortSub: 'Kahkaha & Rahat',
    hint: 'Kafa dağıtmalık, kahkaha ve sıcak günlük yaşam',
    icon: Smiley,
    accentClass: 'text-emerald-300',
  },
  {
    id: 'romance',
    label: 'Romantik',
    shortSub: 'Aşk & Duygusal',
    hint: 'Kalbe dokunan aşk, dram ve güçlü karakter bağları',
    icon: Heart,
    accentClass: 'text-pink-400',
  },
  {
    id: 'fantasy',
    label: 'Fantastik',
    shortSub: 'Büyü & İsekai',
    hint: 'Büyü sistemleri, başka dünyalar (isekai) ve macera',
    icon: MagicWand,
    accentClass: 'text-sky-300',
  },
  {
    id: 'scifi',
    label: 'Bilim Kurgu',
    shortSub: 'Uzay & Siberpunk',
    hint: 'Zaman yolculuğu, uzay, siberpunk ve distopya',
    icon: Planet,
    accentClass: 'text-cyan-300',
  },
  {
    id: 'ecchi',
    label: '16+ Ecchi',
    shortSub: 'Cesur & Harem',
    hint: 'Cesur komedi, harem ve tempolu eğlence',
    icon: Flame,
    accentClass: 'text-rose-400',
  },
]

const LENGTH_PRESETS: Array<{ id: LengthPresetId; label: string }> = [
  { id: 'any', label: 'Tümü' },
  { id: 'short', label: 'Kısa (≤14)' },
  { id: 'medium', label: 'Orta (14–26)' },
  { id: 'long', label: 'Uzun (27+)' },
]

const ERA_PRESETS: Array<{ id: EraPresetId; label: string }> = [
  { id: 'any', label: 'Tüm Yıllar' },
  { id: 'modern', label: '2020+' },
  { id: '2010s', label: "2010'lar" },
  { id: 'classic', label: '≤2010' },
]

const MIN_SCORE_PRESETS: Array<{ value: number; label: string }> = [
  { value: 60, label: 'Tümü' },
  { value: 70, label: '%70+' },
  { value: 80, label: '%80+' },
]

const POPULAR_SIMILAR_SEEDS: Array<{ id: number; label: string }> = [
  { id: 16498, label: 'Attack on Titan' },
  { id: 1535, label: 'Death Note' },
  { id: 113415, label: 'Jujutsu Kaisen' },
  { id: 154587, label: 'Frieren' },
  { id: 9253, label: 'Steins;Gate' },
  { id: 11617, label: 'High School DxD' },
]

function formatEstWatchHours(episodes: number | null, duration: number | null): string | null {
  if (!episodes || episodes <= 0) return null
  const mins = episodes * (duration && duration > 0 ? duration : 24)
  const hrs = mins / 60
  return hrs >= 10 ? `~${Math.round(hrs)} sa` : `~${hrs.toFixed(1)} sa`
}

export const WhatToWatchPanel = memo(function WhatToWatchPanel({
  safeMode,
  myList,
  myListIds,
  onOpenDetail,
  onToggleMyList,
}: WhatToWatchPanelProps) {
  const [subMode, setSubMode] = useState<PickerSubMode>('mood')

  // ── Mode 1: Large Ranked Best-Fit Pool + Prominent Visual Mood Bar ──────────
  const [mood, setMood] = useState<MoodPresetId>('all')
  const [lengthPreset, setLengthPreset] = useState<LengthPresetId>('any')
  const [eraPreset, setEraPreset] = useState<EraPresetId>('any')
  const [minScore, setMinScore] = useState<number>(70)
  const [finishedOnly, setFinishedOnly] = useState<boolean>(false)
  const [pickerPool, setPickerPool] = useState<MoodRecommendationItem[]>([])
  const [cursorIndex, setCursorIndex] = useState<number>(0)
  const [pickerLoading, setPickerLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMorePool, setHasMorePool] = useState(false)

  const batchIndexRef = useRef<number>(0)
  const loadingMoreRef = useRef<boolean>(false)
  const lastFilterKeyRef = useRef<string>('')
  const activeFilterKey = `${mood}_${lengthPreset}_${minScore}_${eraPreset}_${finishedOnly}`

  const currentPickEntry = pickerPool[cursorIndex] ?? null
  const pickedAnime = currentPickEntry?.anime ?? null

  const prefetchNextBatch = useCallback(async () => {
    if (loadingMoreRef.current || !hasMorePool) return
    const targetFilterKey = activeFilterKey
    const nextBatch = batchIndexRef.current + 1
    loadingMoreRef.current = true
    setLoadingMore(true)
    try {
      const res = await fetchMoodRecommendations(
        mood,
        lengthPreset,
        minScore,
        eraPreset,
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
      setLoadingMore(false)
    }
  }, [activeFilterKey, eraPreset, finishedOnly, hasMorePool, lengthPreset, minScore, mood])

  // Step forward in strict style-fit order (#1 -> #2 -> #3 -> ...), never repeating until full pool is traversed
  const handleNextPick = useCallback(() => {
    if (pickerPool.length <= 1) return
    const nextIdx = (cursorIndex + 1) % pickerPool.length
    setCursorIndex(nextIdx)
    if (hasMorePool && nextIdx >= pickerPool.length - 15) {
      void prefetchNextBatch()
    }
  }, [cursorIndex, hasMorePool, pickerPool.length, prefetchNextBatch])

  const handlePrevPick = useCallback(() => {
    if (pickerPool.length <= 1) return
    setCursorIndex((prev) => (prev - 1 + pickerPool.length) % pickerPool.length)
  }, [pickerPool.length])

  // Optional surprise random jump (guaranteed different from current index)
  const handleSurpriseJump = useCallback(() => {
    if (pickerPool.length <= 1) return
    let target = Math.floor(Math.random() * pickerPool.length)
    if (target === cursorIndex) {
      target = (cursorIndex + 1) % pickerPool.length
    }
    setCursorIndex(target)
    if (hasMorePool && target >= pickerPool.length - 15) {
      void prefetchNextBatch()
    }
  }, [cursorIndex, hasMorePool, pickerPool.length, prefetchNextBatch])

  // Reload ranked pool cleanly ONLY when filters or mode change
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
          minScore,
          eraPreset,
          finishedOnly,
          0,
        )
        if (!active) return
        lastFilterKeyRef.current = activeFilterKey
        batchIndexRef.current = 0
        setPickerPool(res.items)
        setCursorIndex(0)
        setHasMorePool(res.hasMore)
      } finally {
        if (active) setPickerLoading(false)
      }
    }

    void initMood()
    return () => {
      active = false
    }
  }, [
    subMode,
    activeFilterKey,
    mood,
    lengthPreset,
    minScore,
    eraPreset,
    finishedOnly,
    pickerPool.length,
  ])

  // Dynamic upcoming 4 highest-fit recommendations right after current cursorIndex
  const upcomingPicks = useMemo(() => {
    if (pickerPool.length <= 1) return []
    const count = Math.min(4, pickerPool.length - 1)
    const list: Array<{ entry: MoodRecommendationItem; index: number }> = []
    for (let offset = 1; offset <= count; offset++) {
      const idx = (cursorIndex + offset) % pickerPool.length
      list.push({ entry: pickerPool[idx], index: idx })
    }
    return list
  }, [pickerPool, cursorIndex])

  // ── Mode 2: Similar-to-Watched ("İzlediğime / Seçtiğime Benzer Öner") ───────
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

    const timer = window.setTimeout(() => {
      const instant = searchLocalIndexInstant(trimmed, '').slice(0, 7)
      setSimilarSearchResults(instant)
      setSimilarDropdownOpen(true)

      searchAbortRef.current?.abort()
      const ctrl = new AbortController()
      searchAbortRef.current = ctrl
      setSimilarSearching(true)

      void searchAniListAnime(trimmed, '', ctrl.signal)
        .then((res) => {
          if (!ctrl.signal.aborted) {
            setSimilarSearchResults(res.items.slice(0, 7))
          }
        })
        .catch(() => {
          // Ignore aborts
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setSimilarSearching(false)
        })
    }, 120)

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

  const activeMoodMeta = MOOD_CARDS.find((m) => m.id === mood) ?? MOOD_CARDS[0]

  return (
    <div className="flex flex-col gap-3.5">
      {/* Compact Top Sub-Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/12 bg-white/[0.03] px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={subMode === 'mood'}
            onClick={() => setSubMode('mood')}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold fluid-transition ${
              subMode === 'mood'
                ? 'border-rose-400/70 bg-rose-500/22 text-white shadow-sm'
                : 'border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <DiceFive size={14} weight="light" aria-hidden="true" />
            <span>Ruh Haline Göre Öner</span>
          </button>

          <button
            type="button"
            aria-pressed={subMode === 'similar'}
            onClick={() => setSubMode('similar')}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold fluid-transition ${
              subMode === 'similar'
                ? 'border-rose-400/70 bg-rose-500/22 text-white shadow-sm'
                : 'border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Compass size={14} weight="light" aria-hidden="true" />
            <span>İzlediğime / Seçtiğime Benzer Öner</span>
          </button>
        </div>

        <span className="hidden px-2 text-[11px] text-slate-400 md:inline">
          {subMode === 'mood'
            ? activeMoodMeta.hint
            : 'Sevdiğin animeyi seç, aynı tarz ve histe en yakın serileri bul'}
        </span>
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          MODE 1: GENİŞ HAVUZLU, EN ÇOK TARZA UYGUNDAN SIRALI 1-SAYFA ÖNERİ STÜDYOSU
      ════════════════════════════════════════════════════════════════════════ */}
      {subMode === 'mood' && (
        <div className="flex flex-col gap-3">
          {/* Upgraded Visual Mood Bar + Compact Filter Row */}
          <div className="bezel-outer">
            <div className="bezel-inner flex flex-col gap-2.5 p-3 sm:px-4 sm:py-3">
              {/* Row 1: Prominent 8-Tile Visual Style / Mood Bar */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                {MOOD_CARDS.map((card) => {
                  const active = mood === card.id
                  const Icon = card.icon
                  return (
                    <button
                      key={card.id}
                      type="button"
                      title={card.hint}
                      aria-pressed={active}
                      onClick={() => setMood(card.id)}
                      className={`group relative flex cursor-pointer flex-col items-start justify-between gap-1 overflow-hidden rounded-xl border px-3 py-2 text-left fluid-transition ${
                        active
                          ? 'border-rose-400/80 bg-gradient-to-br from-rose-500/24 via-rose-500/12 to-white/[0.04] text-white shadow-[0_0_22px_-6px_rgba(244,63,94,0.45)]'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <div className="flex w-full items-center gap-1.5">
                        <Icon
                          size={15}
                          weight={active ? 'fill' : 'light'}
                          className={`shrink-0 ${active ? 'text-white' : card.accentClass}`}
                        />
                        <span className="truncate text-[13px] font-extrabold leading-tight">
                          {card.label}
                        </span>
                      </div>
                      <span
                        className={`w-full truncate text-[10px] font-medium leading-tight ${
                          active ? 'text-rose-100/90' : 'text-slate-400 group-hover:text-slate-300'
                        }`}
                      >
                        {card.shortSub}
                      </span>
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-rose-400"
                        />
                      )}
                    </button>
                  )
                })}
              </div>

              {/* Row 2: Compact Inline Filters (Length + Era + Score + Finished) + Ranked Navigation */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Length */}
                  <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.025] p-0.5">
                    {LENGTH_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={lengthPreset === p.id}
                        onClick={() => setLengthPreset(p.id)}
                        className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-semibold fluid-transition ${
                          lengthPreset === p.id
                            ? 'bg-rose-500/30 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {/* Era */}
                  <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.025] p-0.5">
                    {ERA_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={eraPreset === p.id}
                        onClick={() => setEraPreset(p.id)}
                        className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-semibold fluid-transition ${
                          eraPreset === p.id
                            ? 'bg-rose-500/30 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {/* Score */}
                  <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.025] p-0.5">
                    {MIN_SCORE_PRESETS.map((p) => (
                      <button
                        key={p.value}
                        type="button"
                        aria-pressed={minScore === p.value}
                        onClick={() => setMinScore(p.value)}
                        className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-semibold fluid-transition ${
                          minScore === p.value
                            ? 'bg-amber-500/25 text-amber-200'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {/* Finished toggle */}
                  <label className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.025] px-2.5 text-[11px] font-semibold text-slate-200 select-none hover:border-white/25">
                    <input
                      type="checkbox"
                      checked={finishedOnly}
                      onChange={(e) => setFinishedOnly(e.target.checked)}
                      className="h-3.5 w-3.5 cursor-pointer rounded accent-amber-500"
                    />
                    <span>Bitmiş</span>
                  </label>
                </div>

                {/* Ranked Queue Controls: Prev / Next Best-Fit / Random */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title="Önceki öneriye dön"
                    aria-label="Önceki öneri"
                    disabled={pickerLoading || pickerPool.length <= 1}
                    onClick={handlePrevPick}
                    className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-slate-200 fluid-transition hover:border-white/30 hover:bg-white/[0.1] hover:text-white disabled:opacity-40"
                  >
                    <CaretLeft size={14} weight="bold" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    disabled={pickerLoading || pickerPool.length <= 1}
                    onClick={handleNextPick}
                    className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white shadow-md fluid-transition hover:bg-rose-500 disabled:opacity-50"
                  >
                    <span>{pickerLoading ? 'Yükleniyor...' : 'Sonraki Öneri'}</span>
                    <CaretRight size={14} weight="bold" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    title="Havuzdan rastgele bir anime seç"
                    aria-label="Rastgele öner"
                    disabled={pickerLoading || pickerPool.length <= 1}
                    onClick={handleSurpriseJump}
                    className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-slate-200 fluid-transition hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-white disabled:opacity-40"
                  >
                    <Shuffle size={14} weight="bold" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Main 1-Screen Stage: Left 8-Col Spotlight + Right 4-Col Upcoming Best-Fit Rail */}
          <div className="grid gap-3.5 lg:grid-cols-12">
            <div className="bezel-outer lg:col-span-8">
              <div className="bezel-inner relative flex h-full flex-col justify-center overflow-hidden p-4 sm:p-5">
                {pickerLoading && !pickedAnime ? (
                  <div className="flex min-h-[270px] flex-col items-center justify-center gap-3 text-slate-300">
                    <div className="h-7 w-7 animate-spin rounded-full border-2 border-rose-400 border-t-transparent" />
                    <p className="text-xs font-medium">
                      Geniş havuz taranıyor ve en uyumlular sıralanıyor...
                    </p>
                  </div>
                ) : !pickedAnime || !currentPickEntry ? (
                  <div className="flex min-h-[270px] flex-col items-center justify-center gap-2.5 text-center">
                    <p className="text-sm font-semibold text-white">
                      Bu filtrelere tam uyan anime bulunamadı.
                    </p>
                    <p className="text-xs text-slate-400">
                      Dönem veya minimum puanı biraz esnetip tekrar dene.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setMood('all')
                        setLengthPreset('any')
                        setEraPreset('any')
                        setMinScore(70)
                        setFinishedOnly(false)
                      }}
                      className="cursor-pointer rounded-xl border border-rose-400/60 bg-rose-500/20 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-500/30"
                    >
                      Filtreleri Sıfırla
                    </button>
                  </div>
                ) : (
                  <div key={pickedAnime.id} className="toast-enter relative">
                    {pickedAnime.bannerImage && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-5 opacity-18"
                      >
                        <img
                          src={pickedAnime.bannerImage}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-[#07080d] via-[#07080d]/85 to-[#07080d]/60" />
                      </div>
                    )}

                    <div className="relative z-10 flex flex-col gap-4 sm:flex-row">
                      <div className="relative h-56 w-40 shrink-0 self-center overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl sm:self-start">
                        <img
                          src={pickedAnime.coverImage}
                          alt={getDisplayTitle(pickedAnime)}
                          onError={(e) => {
                            e.currentTarget.src = getPosterPlaceholderSvg(
                              getDisplayTitle(pickedAnime),
                            )
                          }}
                          className={`h-full w-full object-cover ${
                            safeMode && pickedAnime.isEcchi ? 'scale-110 blur-md' : ''
                          }`}
                        />
                        <span className="absolute left-2 top-2 rounded-lg bg-black/85 px-2 py-0.5 text-[11px] font-extrabold text-white backdrop-blur-sm">
                          #{cursorIndex + 1}
                        </span>
                        {pickedAnime.averageScore && (
                          <span className="absolute right-2 top-2 inline-flex items-center gap-0.5 rounded-lg bg-black/85 px-2 py-0.5 text-xs font-bold text-amber-300 backdrop-blur-sm">
                            <Star size={11} weight="fill" aria-hidden="true" />
                            %{pickedAnime.averageScore}
                          </span>
                        )}
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                              #{cursorIndex + 1} / {pickerPool.length}
                              {hasMorePool ? '+' : ''} • {activeMoodMeta.label}
                            </span>
                            <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-200">
                              %{currentPickEntry.fitPercent} Tarz Uyumu
                            </span>
                            <span className="rounded-md border border-white/12 bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-slate-200">
                              {translateFormat(pickedAnime.format)}
                            </span>
                            {pickedAnime.episodes && (
                              <span className="rounded-md border border-white/12 bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-slate-200">
                                {pickedAnime.episodes} Böl
                                {formatEstWatchHours(pickedAnime.episodes, pickedAnime.duration)
                                  ? ` (${formatEstWatchHours(pickedAnime.episodes, pickedAnime.duration)})`
                                  : ''}
                              </span>
                            )}
                            {pickedAnime.seasonYear && (
                              <span className="rounded-md border border-white/12 bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-slate-300">
                                {pickedAnime.seasonYear}
                              </span>
                            )}
                          </div>

                          <h2 className="mt-1.5 font-display text-2xl font-extrabold leading-tight text-white">
                            {getDisplayTitle(pickedAnime)}
                          </h2>

                          <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                            {pickedAnime.studios[0] ?? 'Anime Stüdyosu'} •{' '}
                            {translateStatus(pickedAnime.status)}
                            {currentPickEntry.fitReason ? (
                              <span className="text-rose-200/90">
                                {' '}
                                • {currentPickEntry.fitReason}
                              </span>
                            ) : null}
                          </p>

                          <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-300">
                            {buildTurkishSummary(pickedAnime)}
                          </p>

                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {pickedAnime.genres.slice(0, 4).map((g) => (
                              <span
                                key={g}
                                className="rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[11px] font-medium text-slate-200"
                              >
                                {translateGenre(g)}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(pickedAnime)}
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white shadow-lg fluid-transition hover:bg-rose-500"
                          >
                            <Play size={13} weight="fill" aria-hidden="true" />
                            <span>İncele &amp; Sezonlar</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleMyList(pickedAnime)}
                            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold fluid-transition ${
                              myListIds.has(pickedAnime.id)
                                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                                : 'border-white/15 bg-white/[0.06] text-white hover:bg-white/12'
                            }`}
                          >
                            {myListIds.has(pickedAnime.id) ? (
                              <>
                                <Check size={13} weight="bold" aria-hidden="true" />
                                <span>Listemde</span>
                              </>
                            ) : (
                              <>
                                <Plus size={13} weight="bold" aria-hidden="true" />
                                <span>Listeme Ekle</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleSelectSimilarSource(
                                pickedAnime.id,
                                getDisplayTitle(pickedAnime),
                              )
                            }
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-xs font-semibold text-slate-200 fluid-transition hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-white"
                          >
                            <Compass size={13} weight="light" aria-hidden="true" />
                            <span>Benzerleri</span>
                          </button>

                          <button
                            type="button"
                            disabled={pickerPool.length <= 1}
                            onClick={handleNextPick}
                            className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-xs font-semibold text-slate-200 fluid-transition hover:border-white/30 hover:text-white disabled:opacity-40"
                          >
                            <span>Sonraki (#{((cursorIndex + 1) % Math.max(1, pickerPool.length)) + 1})</span>
                            <CaretRight size={13} weight="bold" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right 4-Col Dynamic Upcoming Best-Fit Rail */}
            <div className="bezel-outer lg:col-span-4">
              <div className="bezel-inner flex h-full flex-col justify-between gap-2 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    Sıradaki En Uygunlar
                  </p>
                  <span className="text-[10px] font-semibold text-slate-400">
                    {loadingMore
                      ? 'Havuz genişletiliyor...'
                      : `${pickerPool.length}${hasMorePool ? '+' : ''} seri havuzu`}
                  </span>
                </div>

                {upcomingPicks.length === 0 ? (
                  <p className="my-auto text-center text-xs text-slate-500">
                    {pickerLoading ? 'Yükleniyor...' : 'Başka alternatif yok.'}
                  </p>
                ) : (
                  <div className="flex flex-1 flex-col justify-between gap-1.5">
                    {upcomingPicks.map(({ entry, index }) => {
                      const alt = entry.anime
                      const altTitle = getDisplayTitle(alt)
                      return (
                        <button
                          key={alt.id}
                          type="button"
                          onClick={() => {
                            setCursorIndex(index)
                            if (hasMorePool && index >= pickerPool.length - 15) {
                              void prefetchNextBatch()
                            }
                          }}
                          className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-left fluid-transition hover:border-rose-400/55 hover:bg-white/[0.07]"
                        >
                          <span className="w-6 shrink-0 text-center text-[11px] font-extrabold text-slate-400">
                            #{index + 1}
                          </span>
                          <img
                            src={alt.coverImage}
                            alt={altTitle}
                            loading="lazy"
                            className="h-11 w-8 shrink-0 rounded-md object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-white">
                              {altTitle}
                            </p>
                            <p className="mt-0.5 truncate text-[10px] text-slate-400">
                              <span className="font-semibold text-emerald-300">
                                %{entry.fitPercent} uyum
                              </span>
                              {alt.averageScore ? ` • ★%${alt.averageScore}` : ''}
                              {alt.seasonYear ? ` • ${alt.seasonYear}` : ''}
                            </p>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODE 2: İZLEDİĞİME / SEÇTİĞİME EN BENZER (AYNI TARZ & HİSTE) ANİMELER
      ════════════════════════════════════════════════════════════════════════ */}
      {subMode === 'similar' && (
        <div className="flex flex-col gap-4">
          <div className="bezel-outer">
            <div className="bezel-inner flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Compass size={16} weight="light" className="text-rose-400" aria-hidden="true" />
                  <h2 className="font-display text-sm font-bold text-white">
                    Sevdiğin Animeyi Seç — Aynı Tarz ve Histe En Yakın Serileri Bul
                  </h2>
                </div>
                <span className="text-[11px] text-slate-400">
                  Topluluk önerisi + atmosfer etiketi + ortak tür eşleşmesi
                </span>
              </div>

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
                    placeholder="İzlediğin veya sevdiğin bir anime yaz (aot, death note, dxd, jjk, frieren...)"
                    aria-label="Benzer anime bulmak için kaynak anime ara"
                    className="h-10 w-full rounded-xl border border-white/15 bg-black/70 pl-10 pr-10 text-xs text-white placeholder:text-slate-500 focus:border-rose-400/75 focus:outline-none"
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
                  <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-72 overflow-y-auto rounded-2xl border border-white/15 bg-[#0b0c12]/98 p-2 shadow-[0_20px_50px_rgba(0,0,0,0.9)] backdrop-blur-xl">
                    {similarSearching && similarSearchResults.length === 0 ? (
                      <p className="px-3 py-4 text-center text-xs text-slate-400">
                        Animeler aranıyor...
                      </p>
                    ) : similarSearchResults.length === 0 ? (
                      <p className="px-3 py-4 text-center text-xs text-slate-400">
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
                                className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left fluid-transition hover:bg-rose-500/15"
                              >
                                <img
                                  src={anime.coverImage}
                                  alt={title}
                                  className="h-10 w-7 shrink-0 rounded object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-bold text-white">
                                    {title}
                                  </p>
                                  <p className="text-[11px] text-slate-400">
                                    {anime.seasonYear ?? '—'}
                                    {anime.averageScore ? ` • %${anime.averageScore}` : ''}
                                  </p>
                                </div>
                                <span className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-[10px] font-semibold text-rose-200">
                                  Benzer Bul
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

              <div className="flex flex-wrap items-center gap-1.5">
                {myList.length > 0 && (
                  <>
                    <span className="mr-1 text-[11px] font-semibold text-amber-300">
                      Listem:
                    </span>
                    {myList.slice(0, 4).map((item) => {
                      const title = getDisplayTitle(item)
                      const active = selectedSourceId === item.id
                      return (
                        <button
                          key={`ml-${item.id}`}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleSelectSimilarSource(item.id, title)}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium fluid-transition ${
                            active
                              ? 'border-rose-400/75 bg-rose-500/25 text-white'
                              : 'border-white/12 bg-white/[0.04] text-slate-200 hover:border-white/30 hover:text-white'
                          }`}
                        >
                          {title}
                        </button>
                      )
                    })}
                    <span className="mx-1 text-white/15">|</span>
                  </>
                )}
                <span className="mr-1 text-[11px] font-medium text-slate-400">
                  Popüler:
                </span>
                {POPULAR_SIMILAR_SEEDS.map((seed) => {
                  const active = selectedSourceId === seed.id
                  return (
                    <button
                      key={seed.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectSimilarSource(seed.id, seed.label)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium fluid-transition ${
                        active
                          ? 'border-rose-400/75 bg-rose-500/25 text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {seed.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {similarSourceAnime && !similarLoading && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-2.5">
              <div className="flex items-center gap-3">
                <img
                  src={similarSourceAnime.coverImage}
                  alt={getDisplayTitle(similarSourceAnime)}
                  className="h-12 w-9 shrink-0 rounded-lg border border-white/15 object-cover"
                />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                    Baz Alınan Anime
                  </p>
                  <h3 className="font-display text-sm font-extrabold text-white">
                    {getDisplayTitle(similarSourceAnime)}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {similarSourceAnime.genres.slice(0, 4).map(translateGenre).join(' • ')}
                  </p>
                </div>
              </div>

              <span className="rounded-full border border-emerald-400/35 bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-200">
                {similarMatches.length} yakın tarzda ana seri
              </span>
            </div>
          )}

          {similarLoading ? (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-40 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]"
                />
              ))}
            </div>
          ) : similarMatches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-10 text-center">
              <p className="text-sm font-semibold text-white">
                Bu anime için yeterli topluluk benzerlik verisi bulunamadı.
              </p>
            </div>
          ) : (
            <div className="stagger-grid grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {similarMatches.map((match) => {
                const title = getDisplayTitle(match.anime)
                const inList = myListIds.has(match.anime.id)
                const shouldBlur = safeMode && match.anime.isEcchi

                return (
                  <article
                    key={match.anime.id}
                    className="stagger-item anime-card flex flex-col justify-between gap-2.5 rounded-2xl border border-white/10 bg-white/[0.025] p-3 fluid-transition"
                  >
                    <div className="flex items-start gap-3">
                      <div className="relative h-24 w-17 shrink-0 overflow-hidden rounded-xl border border-white/12 bg-black">
                        <img
                          src={match.anime.coverImage}
                          alt={title}
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.src = getPosterPlaceholderSvg(title)
                          }}
                          className={`h-full w-full object-cover ${
                            shouldBlur ? 'scale-110 blur-md' : ''
                          }`}
                        />
                        {match.anime.averageScore && (
                          <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded bg-black/85 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            <Star size={9} weight="fill" aria-hidden="true" />
                            %{match.anime.averageScore}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md border border-emerald-400/45 bg-emerald-500/18 px-2 py-0.5 text-[10px] font-extrabold text-emerald-200">
                            %{match.matchPercent} Benzer His
                          </span>
                          {match.anime.seasonYear && (
                            <span className="text-[10px] font-medium text-slate-400">
                              {match.anime.seasonYear}
                            </span>
                          )}
                        </div>

                        <h4 className="mt-1 line-clamp-2 text-sm font-bold leading-snug text-white">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(match.anime)}
                            className="card-link cursor-pointer text-left hover:text-rose-300"
                          >
                            {title}
                          </button>
                        </h4>

                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-300">
                          {match.reasonText}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-2">
                      <div className="flex flex-wrap gap-1">
                        {match.sharedTags.slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            className="rounded border border-rose-400/35 bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-medium text-rose-200"
                          >
                            {tag}
                          </span>
                        ))}
                        {match.sharedTags.length === 0 &&
                          match.sharedGenres.slice(0, 2).map((g) => (
                            <span
                              key={g}
                              className="rounded border border-white/12 bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-slate-300"
                            >
                              {translateGenre(g)}
                            </span>
                          ))}
                      </div>

                      <div className="card-action flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSelectSimilarSource(match.anime.id, title)}
                          title="Buna benzerleri bul"
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-white/12 bg-white/[0.05] px-2 text-[10px] font-semibold text-slate-200 fluid-transition hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-white"
                        >
                          <Compass size={11} weight="light" aria-hidden="true" />
                          <span>Benzerleri</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleMyList(match.anime)}
                          aria-label={inList ? `${title} listemde` : `${title} listeme ekle`}
                          className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border fluid-transition ${
                            inList
                              ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                              : 'border-white/15 bg-white/[0.05] text-slate-200 hover:border-rose-400/60 hover:bg-rose-500/20 hover:text-white'
                          }`}
                        >
                          {inList ? (
                            <Check size={12} weight="bold" aria-hidden="true" />
                          ) : (
                            <Plus size={12} weight="bold" aria-hidden="true" />
                          )}
                        </button>
                      </div>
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
