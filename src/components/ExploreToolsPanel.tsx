import {
  Archive,
  ArrowsLeftRight,
  Buildings,
  Check,
  Crown,
  MagnifyingGlass,
  Play,
  Plus,
  Scales,
  Star,
  X,
} from './icons'
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from 'react'
import {
  getDisplayTitle,
  getPosterPlaceholderSvg,
  translateFormat,
  translateGenre,
  translateStatus,
} from '../data/turkishTaxonomy'
import {
  computeSeriesOverallStats,
  extractInstantFranchiseFromItem,
  fetchFullSeriesBundle,
  fetchSeasonArchive,
  fetchStudioTopAnime,
  searchAniListAnime,
  searchLocalIndexInstant,
} from '../services/anilist'
import type {
  AnimeItem,
  AnimeSeasonId,
  ExploreSubMode,
  SeriesOverallStats,
  StudioSpotlight,
} from '../types/anime'
import { isImeComposing } from '../utils/webPlatform'
import { AnimeCard } from './AnimeCard'

interface ExploreToolsPanelProps {
  initialSubMode: ExploreSubMode
  initialStudioName: string | null
  safeMode: boolean
  myListIds: Set<number>
  onOpenDetail: (anime: AnimeItem) => void
  onToggleMyList: (anime: AnimeItem) => void
}

const COMPARE_PRESETS: Array<{
  label: string
  leftId: number
  rightId: number
}> = [
  { label: 'AoT vs Vinland Saga', leftId: 16498, rightId: 101348 },
  { label: 'JJK vs Demon Slayer', leftId: 113415, rightId: 101922 },
  { label: 'Frieren vs FMAB', leftId: 154587, rightId: 5114 },
  { label: 'Solo Leveling vs Chainsaw Man', leftId: 151807, rightId: 127230 },
]

const POPULAR_STUDIOS: string[] = [
  'MAPPA',
  'ufotable',
  'WIT STUDIO',
  'Kyoto Animation',
  'Madhouse',
  'Bones',
  'CloverWorks',
  'A-1 Pictures',
  'Studio Pierrot',
  'Toei Animation',
  'Production I.G',
  'Trigger',
]

const ARCHIVE_QUICK_YEARS = [2026, 2025, 2024, 2023, 2021, 2019, 2016, 2013, 2011, 2006]

const ARCHIVE_ALL_YEARS = Array.from({ length: 32 }, (_, idx) => 2026 - idx)

const SEASON_OPTIONS: Array<{ id: AnimeSeasonId; label: string }> = [
  { id: 'ALL', label: 'Tüm Yıl' },
  { id: 'WINTER', label: 'Kış' },
  { id: 'SPRING', label: 'İlkbahar' },
  { id: 'SUMMER', label: 'Yaz' },
  { id: 'FALL', label: 'Sonbahar' },
]

function formatEstHours(episodes: number | null, duration: number | null): string {
  if (!episodes || episodes <= 0) return 'Devam ediyor'
  const minsPerEp = duration && duration > 0 ? duration : 24
  const totalHours = (episodes * minsPerEp) / 60
  if (totalHours < 1) return `${Math.round(episodes * minsPerEp)} dk`
  return `~${totalHours >= 10 ? Math.round(totalHours) : totalHours.toFixed(1)} sa`
}

interface ComparePickerInputProps {
  slotLabel: string
  accent: 'rose' | 'sky'
  selected: AnimeItem | null
  onSelect: (anime: AnimeItem) => void
}

function ComparePickerInput({
  slotLabel,
  accent,
  selected,
  onSelect,
}: ComparePickerInputProps) {
  const [text, setText] = useState('')
  const [results, setResults] = useState<AnimeItem[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const skipEffectRef = useRef(false)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  useEffect(() => {
    if (skipEffectRef.current) {
      skipEffectRef.current = false
      return
    }
    const trimmed = text.trim()
    if (!trimmed) {
      abortRef.current?.abort()
      return
    }

    const timer = window.setTimeout(() => {
      const instant = searchLocalIndexInstant(trimmed, '').slice(0, 6)
      setResults(instant)
      setOpen(true)

      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      setLoading(true)
      void searchAniListAnime(trimmed, '', ctrl.signal)
        .then((res) => {
          if (!ctrl.signal.aborted) setResults(res.items.slice(0, 6))
        })
        .catch(() => {
          // Ignore aborts
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false)
        })
    }, 120)

    return () => window.clearTimeout(timer)
  }, [text])

  const pick = (anime: AnimeItem) => {
    abortRef.current?.abort()
    skipEffectRef.current = true
    setText('')
    setResults([])
    setOpen(false)
    onSelect(anime)
  }

  const borderClass =
    accent === 'rose'
      ? 'focus:border-rose-400/75 border-rose-400/25'
      : 'focus:border-sky-400/75 border-sky-400/25'
  const pillClass =
    accent === 'rose'
      ? 'bg-rose-500/20 text-rose-200 border-rose-400/40'
      : 'bg-sky-500/20 text-sky-200 border-sky-400/40'

  return (
    <div ref={wrapRef} className="relative flex-1">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${pillClass}`}
        >
          {slotLabel}
        </span>
        {selected && (
          <span className="truncate text-[11px] font-medium text-slate-300">
            Seçili: <strong className="text-white">{getDisplayTitle(selected)}</strong>
          </span>
        )}
      </div>

      <div className="relative flex items-center">
        <MagnifyingGlass
          size={15}
          weight="light"
          className="pointer-events-none absolute left-3 text-slate-400"
          aria-hidden="true"
        />
        <input
          type="search"
          value={text}
          onFocus={() => {
            if (text.trim() && results.length > 0) setOpen(true)
          }}
          onChange={(e) => {
            const val = e.target.value
            setText(val)
            if (!val.trim()) {
              abortRef.current?.abort()
              setResults([])
              setLoading(false)
              setOpen(false)
            } else {
              setOpen(true)
            }
          }}
          onKeyDown={(e) => {
            if (isImeComposing(e)) return
            if (e.key === 'Escape') setOpen(false)
            if (e.key === 'Enter' && results.length > 0) {
              e.preventDefault()
              pick(results[0])
            }
          }}
          placeholder={`${slotLabel} değiştir (aot, jjk, frieren, dxd...)`}
          aria-label={`${slotLabel} ara ve seç`}
          className={`h-10 w-full rounded-xl border bg-[#0a0d19] pl-9 pr-8 text-xs text-white placeholder:text-slate-500 focus:outline-none ${borderClass}`}
        />
        {text && (
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort()
              setText('')
              setResults([])
              setOpen(false)
            }}
            aria-label="Temizle"
            className="absolute right-2 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-slate-400 hover:text-white"
          >
            <X size={13} weight="bold" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && text.trim().length > 0 && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-64 overflow-y-auto rounded-xl border border-white/15 bg-[#0e1324]/98 p-1.5 shadow-[0_18px_44px_rgba(0,0,0,0.85)] backdrop-blur-xl">
          {loading && results.length === 0 ? (
            <p className="px-3 py-3 text-center text-xs text-slate-400">Aranıyor...</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-3 text-center text-xs text-slate-400">Sonuç bulunamadı.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {results.map((item) => {
                const title = getDisplayTitle(item)
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => pick(item)}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left fluid-transition hover:bg-white/[0.08]"
                    >
                      <img
                        src={item.coverImage}
                        alt={title}
                        className="h-9 w-7 shrink-0 rounded object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">{title}</p>
                        <p className="text-[10px] text-slate-400">
                          {item.seasonYear ?? '—'}
                          {item.averageScore ? ` • %${item.averageScore}` : ''}
                        </p>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

export const ExploreToolsPanel = memo(function ExploreToolsPanel({
  initialSubMode,
  initialStudioName,
  safeMode,
  myListIds,
  onOpenDetail,
  onToggleMyList,
}: ExploreToolsPanelProps) {
  const captionId = useId()
  const [subMode, setSubMode] = useState<ExploreSubMode>(initialSubMode)
  const lastExternalStudioRef = useRef<string | null>(initialStudioName)
  const lastExternalSubModeRef = useRef<ExploreSubMode>(initialSubMode)

  // ── 1. Side-by-Side Compare state (with Full-Series Overall Totals) ─────────
  const [leftAnime, setLeftAnime] = useState<AnimeItem | null>(null)
  const [rightAnime, setRightAnime] = useState<AnimeItem | null>(null)
  const [leftStats, setLeftStats] = useState<SeriesOverallStats | null>(null)
  const [rightStats, setRightStats] = useState<SeriesOverallStats | null>(null)
  const [compareLoading, setCompareLoading] = useState(false)
  const compareInitializedRef = useRef(false)

  // ── 2. Studio Explorer state ────────────────────────────────────────────────
  const [studioQueryInput, setStudioQueryInput] = useState(
    initialStudioName || 'MAPPA',
  )
  const [activeStudioQuery, setActiveStudioQuery] = useState(
    initialStudioName || 'MAPPA',
  )
  const [studioSort, setStudioSort] = useState<'SCORE' | 'POPULARITY'>('SCORE')
  const [studioData, setStudioData] = useState<StudioSpotlight | null>(null)
  const [studioLoading, setStudioLoading] = useState(false)

  // ── 3. Season / Year Archive state ──────────────────────────────────────────
  const [archiveYear, setArchiveYear] = useState<number>(2024)
  const [archiveSeason, setArchiveSeason] = useState<AnimeSeasonId>('ALL')
  const [archiveSort, setArchiveSort] = useState<'SCORE' | 'POPULARITY'>('SCORE')
  const [archiveItems, setArchiveItems] = useState<AnimeItem[]>([])
  const [archiveLoading, setArchiveLoading] = useState(false)

  // Sync only when external props genuinely change (e.g. clicking a studio inside AnimeDetailModal)
  useEffect(() => {
    if (
      initialStudioName &&
      initialStudioName !== lastExternalStudioRef.current
    ) {
      lastExternalStudioRef.current = initialStudioName
      setSubMode('studio')
      setStudioQueryInput(initialStudioName)
      setActiveStudioQuery(initialStudioName)
    } else if (initialSubMode !== lastExternalSubModeRef.current) {
      lastExternalSubModeRef.current = initialSubMode
      setSubMode(initialSubMode)
    }
  }, [initialSubMode, initialStudioName])

  const loadComparePair = useCallback(async (leftId: number, rightId: number) => {
    setCompareLoading(true)
    try {
      const [a, b] = await Promise.all([
        fetchFullSeriesBundle(leftId),
        fetchFullSeriesBundle(rightId),
      ])
      if (a) {
        setLeftAnime(a.anime)
        setLeftStats(a.stats)
      }
      if (b) {
        setRightAnime(b.anime)
        setRightStats(b.stats)
      }
    } finally {
      setCompareLoading(false)
    }
  }, [])

  // Auto-load a popular comparison on first entry so Compare view is immediately alive
  useEffect(() => {
    if (subMode !== 'compare' || compareInitializedRef.current) return
    compareInitializedRef.current = true
    void loadComparePair(COMPARE_PRESETS[0].leftId, COMPARE_PRESETS[0].rightId)
  }, [subMode, loadComparePair])

  const handleSelectCompareSide = useCallback(
    async (side: 'left' | 'right', picked: AnimeItem) => {
      const instantStats = computeSeriesOverallStats(
        picked,
        extractInstantFranchiseFromItem(picked),
      )
      if (side === 'left') {
        setLeftAnime(picked)
        setLeftStats(instantStats)
      } else {
        setRightAnime(picked)
        setRightStats(instantStats)
      }
      // Resolve full multi-season franchise totals in background
      const bundle = await fetchFullSeriesBundle(picked.id)
      if (!bundle) return
      if (side === 'left') {
        setLeftAnime((curr) => (curr?.id === picked.id ? bundle.anime : curr))
        setLeftStats((curr) => (curr ? bundle.stats : bundle.stats))
      } else {
        setRightAnime((curr) => (curr?.id === picked.id ? bundle.anime : curr))
        setRightStats((curr) => (curr ? bundle.stats : bundle.stats))
      }
    },
    [],
  )

  const handleSwapCompare = () => {
    setLeftAnime(rightAnime)
    setRightAnime(leftAnime)
    setLeftStats(rightStats)
    setRightStats(leftStats)
  }

  const jumpToStudio = useCallback((studioName: string) => {
    setSubMode('studio')
    setStudioQueryInput(studioName)
    setActiveStudioQuery(studioName)
  }, [])

  // Load Studio Top Anime whenever studio mode is active
  useEffect(() => {
    if (subMode !== 'studio' || !activeStudioQuery.trim()) return
    const controller = new AbortController()
    let active = true

    const loadStudio = async () => {
      setStudioLoading(true)
      try {
        const res = await fetchStudioTopAnime(
          activeStudioQuery,
          studioSort,
          controller.signal,
        )
        if (!active || controller.signal.aborted) return
        setStudioData(res)
      } catch {
        // Ignore aborts
      } finally {
        if (active && !controller.signal.aborted) setStudioLoading(false)
      }
    }

    void loadStudio()
    return () => {
      active = false
      controller.abort()
    }
  }, [subMode, activeStudioQuery, studioSort])

  // Load Season/Year Archive whenever archive mode is active
  useEffect(() => {
    if (subMode !== 'archive') return
    const controller = new AbortController()
    let active = true

    const loadArchive = async () => {
      setArchiveLoading(true)
      try {
        const res = await fetchSeasonArchive(
          archiveYear,
          archiveSeason,
          archiveSort,
          controller.signal,
        )
        if (!active || controller.signal.aborted) return
        setArchiveItems(res.items)
      } catch {
        // Ignore aborts
      } finally {
        if (active && !controller.signal.aborted) setArchiveLoading(false)
      }
    }

    void loadArchive()
    return () => {
      active = false
      controller.abort()
    }
  }, [subMode, archiveYear, archiveSeason, archiveSort])

  const handleStudioSearchSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (studioQueryInput.trim()) {
      setActiveStudioQuery(studioQueryInput.trim())
    }
  }

  // Computed comparison metrics (Full Series Overall Totals, not just Season 1!)
  const compareMetrics = useMemo(() => {
    if (!leftAnime || !rightAnime) return null
    const leftTitle = getDisplayTitle(leftAnime)
    const rightTitle = getDisplayTitle(rightAnime)

    const resolvedLeft =
      leftStats ??
      computeSeriesOverallStats(
        leftAnime,
        leftAnime.franchise ?? extractInstantFranchiseFromItem(leftAnime),
      )
    const resolvedRight =
      rightStats ??
      computeSeriesOverallStats(
        rightAnime,
        rightAnime.franchise ?? extractInstantFranchiseFromItem(rightAnime),
      )

    const leftGenresSet = new Set(leftAnime.genres)
    const sharedGenres = rightAnime.genres.filter((g) => leftGenresSet.has(g))
    const leftOnlyGenres = leftAnime.genres.filter((g) => !sharedGenres.includes(g))
    const rightOnlyGenres = rightAnime.genres.filter((g) => !sharedGenres.includes(g))

    return {
      leftTitle,
      rightTitle,
      left: resolvedLeft,
      right: resolvedRight,
      sharedGenres,
      leftOnlyGenres,
      rightOnlyGenres,
    }
  }, [leftAnime, rightAnime, leftStats, rightStats])

  return (
    <div className="flex flex-col gap-5">
      {/* Sub-mode Segmented Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.03] p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={subMode === 'compare'}
            onClick={() => setSubMode('compare')}
            className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold fluid-transition ${
              subMode === 'compare'
                ? 'border-rose-400/70 bg-rose-500/22 text-white shadow-sm'
                : 'border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Scales size={15} weight="light" aria-hidden="true" />
            <span>Yan Yana Kıyasla</span>
          </button>

          <button
            type="button"
            aria-pressed={subMode === 'studio'}
            onClick={() => setSubMode('studio')}
            className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold fluid-transition ${
              subMode === 'studio'
                ? 'border-violet-400/70 bg-violet-500/22 text-white shadow-sm'
                : 'border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Buildings size={15} weight="light" aria-hidden="true" />
            <span>Stüdyo Keşfi</span>
          </button>

          <button
            type="button"
            aria-pressed={subMode === 'archive'}
            onClick={() => setSubMode('archive')}
            className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold fluid-transition ${
              subMode === 'archive'
                ? 'border-sky-400/70 bg-sky-500/22 text-white shadow-sm'
                : 'border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Archive size={15} weight="light" aria-hidden="true" />
            <span>Sezon &amp; Yıl Arşivi</span>
          </button>
        </div>

        <span className="hidden px-2 text-[11px] text-slate-400 sm:inline">
          {subMode === 'compare' && 'İki animeyi puan, süre, sezon ve tür bazında kıyasla'}
          {subMode === 'studio' && 'Ünlü anime stüdyolarının en yüksek puanlı yapımları'}
          {subMode === 'archive' && '1995–2026 yılları ve sezonlara göre nostaljik arşiv'}
        </span>
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          SUB-MODE 1: 2 ANİMEYİ YAN YANA KIYASLA
      ════════════════════════════════════════════════════════════════════════ */}
      {subMode === 'compare' && (
        <div className="flex flex-col gap-5">
          {/* Picker Bar + Presets */}
          <div className="bezel-outer">
            <div className="bezel-inner flex flex-col gap-4 p-4 sm:p-5">
              <div className="flex flex-col gap-3 md:flex-row md:items-end">
                <ComparePickerInput
                  slotLabel="1. Anime"
                  accent="rose"
                  selected={leftAnime}
                  onSelect={(a) => void handleSelectCompareSide('left', a)}
                />

                <button
                  type="button"
                  onClick={handleSwapCompare}
                  aria-label="İki animeyi yer değiştir"
                  title="Yer değiştir"
                  className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center self-center rounded-xl border border-white/15 bg-white/[0.05] text-slate-200 fluid-transition hover:border-rose-400/55 hover:bg-rose-500/20 hover:text-white md:self-end"
                >
                  <ArrowsLeftRight size={16} weight="bold" aria-hidden="true" />
                </button>

                <ComparePickerInput
                  slotLabel="2. Anime"
                  accent="sky"
                  selected={rightAnime}
                  onSelect={(a) => void handleSelectCompareSide('right', a)}
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-3">
                <span className="mr-1 text-[11px] font-medium text-slate-400">
                  Hazır kıyaslamalar:
                </span>
                {COMPARE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => void loadComparePair(preset.leftId, preset.rightId)}
                    className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-200 fluid-transition hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-white"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {compareLoading && (!leftAnime || !rightAnime) ? (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="h-56 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />
              <div className="h-56 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />
            </div>
          ) : (
            leftAnime &&
            rightAnime &&
            compareMetrics && (
              <>
                {/* Side-by-Side Visual Spotlight Header Cards */}
                <div className="grid gap-4 md:grid-cols-2">
                  {(
                    [
                      {
                        anime: leftAnime,
                        title: compareMetrics.leftTitle,
                        overall: compareMetrics.left,
                        accent: 'rose' as const,
                      },
                      {
                        anime: rightAnime,
                        title: compareMetrics.rightTitle,
                        overall: compareMetrics.right,
                        accent: 'sky' as const,
                      },
                    ]
                  ).map(({ anime, title, overall, accent }) => {
                    const inList = myListIds.has(anime.id)
                    const shouldBlur = safeMode && anime.isEcchi
                    const borderTone =
                      accent === 'rose'
                        ? 'border-rose-400/35 from-rose-500/12'
                        : 'border-sky-400/35 from-sky-500/12'
                    return (
                      <div
                        key={`${accent}-${anime.id}`}
                        className={`relative flex items-center gap-4 overflow-hidden rounded-2xl border bg-gradient-to-br via-[#121629] to-[#0d1120] p-4 ${borderTone}`}
                      >
                        <img
                          src={anime.coverImage}
                          alt={title}
                          onError={(e) => {
                            e.currentTarget.src = getPosterPlaceholderSvg(title)
                          }}
                          className={`h-32 w-22 shrink-0 rounded-xl border border-white/15 object-cover shadow-lg ${
                            shouldBlur ? 'blur-md' : ''
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                                accent === 'rose'
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-sky-500 text-white'
                              }`}
                            >
                              {accent === 'rose' ? '1. Anime' : '2. Anime'}
                            </span>
                            {overall.averageScore && (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                                <Star size={11} weight="fill" aria-hidden="true" />
                                %{overall.averageScore}
                              </span>
                            )}
                            {overall.totalEpisodes && (
                              <span className="rounded-md border border-white/12 bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                                Toplam {overall.totalEpisodes} Böl
                              </span>
                            )}
                          </div>

                          <h3 className="mt-1.5 truncate font-display text-lg font-extrabold text-white">
                            {title}
                          </h3>
                          <p className="mt-0.5 truncate text-xs text-slate-400">
                            {anime.studios[0] ?? translateFormat(anime.format)} •{' '}
                            {overall.yearRange}
                          </p>

                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenDetail(anime)}
                              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-white/10 px-3 text-[11px] font-semibold text-white fluid-transition hover:bg-rose-600"
                            >
                              <Play size={12} weight="fill" aria-hidden="true" />
                              <span>İncele</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleMyList(anime)}
                              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold fluid-transition ${
                                inList
                                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                                  : 'border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                              }`}
                            >
                              {inList ? (
                                <>
                                  <Check size={12} weight="bold" aria-hidden="true" />
                                  <span>Listemde</span>
                                </>
                              ) : (
                                <>
                                  <Plus size={12} weight="bold" aria-hidden="true" />
                                  <span>Listeme Ekle</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Accessible Responsive Comparison Table (responsive-table guide) */}
                <div className="bezel-outer">
                  <div className="bezel-inner p-4 sm:p-5">
                    <div
                      tabIndex={0}
                      role="region"
                      aria-labelledby={captionId}
                      className="compare-table-wrapper"
                    >
                      <table
                        className="compare-table text-left text-xs"
                        style={
                          {
                            '--col-a': JSON.stringify(compareMetrics.leftTitle),
                            '--col-b': JSON.stringify(compareMetrics.rightTitle),
                          } as CSSProperties
                        }
                      >
                        <caption id={captionId} className="sr-only">
                          {compareMetrics.leftTitle} ve {compareMetrics.rightTitle} karşılaştırma tablosu
                        </caption>
                        <thead>
                          <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider">
                            <th
                              scope="col"
                              className="w-40 px-4 py-3 font-bold text-slate-400"
                            >
                              Kriter
                            </th>
                            <th
                              scope="col"
                              className="px-4 py-3 font-extrabold text-rose-300"
                            >
                              {compareMetrics.leftTitle}
                            </th>
                            <th
                              scope="col"
                              className="px-4 py-3 font-extrabold text-sky-300"
                            >
                              {compareMetrics.rightTitle}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/8">
                          {/* Overall Series Score */}
                          <tr>
                            <th scope="row" className="px-4 py-3 font-semibold text-slate-300">
                              Genel Seri Puanı
                            </th>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display text-sm font-extrabold text-white">
                                  {compareMetrics.left.averageScore
                                    ? `%${compareMetrics.left.averageScore}`
                                    : '—'}
                                </span>
                                {(compareMetrics.left.averageScore ?? 0) >
                                  (compareMetrics.right.averageScore ?? 0) && (
                                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                    <Crown size={11} weight="fill" aria-hidden="true" />
                                    Önde
                                  </span>
                                )}
                                {compareMetrics.left.seasonCount > 1 &&
                                  compareMetrics.left.peakScore && (
                                    <span className="text-[10px] text-slate-400">
                                      (Zirve: %{compareMetrics.left.peakScore})
                                    </span>
                                  )}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display text-sm font-extrabold text-white">
                                  {compareMetrics.right.averageScore
                                    ? `%${compareMetrics.right.averageScore}`
                                    : '—'}
                                </span>
                                {(compareMetrics.right.averageScore ?? 0) >
                                  (compareMetrics.left.averageScore ?? 0) && (
                                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                    <Crown size={11} weight="fill" aria-hidden="true" />
                                    Önde
                                  </span>
                                )}
                                {compareMetrics.right.seasonCount > 1 &&
                                  compareMetrics.right.peakScore && (
                                    <span className="text-[10px] text-slate-400">
                                      (Zirve: %{compareMetrics.right.peakScore})
                                    </span>
                                  )}
                              </div>
                            </td>
                          </tr>

                          {/* Popularity */}
                          <tr>
                            <th scope="row" className="px-4 py-3 font-semibold text-slate-300">
                              Popülerlik
                            </th>
                            <td className="px-4 py-3 font-semibold text-slate-100">
                              {leftAnime.popularity.toLocaleString('tr-TR')} izleyici
                              {leftAnime.popularity > rightAnime.popularity && (
                                <span className="ml-2 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                                  Daha Popüler
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-100">
                              {rightAnime.popularity.toLocaleString('tr-TR')} izleyici
                              {rightAnime.popularity > leftAnime.popularity && (
                                <span className="ml-2 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                                  Daha Popüler
                                </span>
                              )}
                            </td>
                          </tr>

                          {/* Total Episodes & Full Binge Watch Time across ALL seasons */}
                          <tr>
                            <th scope="row" className="px-4 py-3 font-semibold text-slate-300">
                              Toplam Bölüm &amp; Süre
                            </th>
                            <td className="px-4 py-3 text-slate-200">
                              <strong>
                                {compareMetrics.left.totalEpisodes
                                  ? `${compareMetrics.left.totalEpisodes}${compareMetrics.left.hasUnknownSeasonEpisodes ? '+' : ''} Bölüm`
                                  : 'Sürüyor'}
                              </strong>
                              <span className="ml-1.5 text-slate-400">
                                ({formatEstHours(compareMetrics.left.totalEpisodes, leftAnime.duration)})
                              </span>
                              {compareMetrics.left.seasonCount > 1 && (
                                <span className="block text-[10px] text-slate-400">
                                  Tüm sezonlar toplamı ({compareMetrics.left.seasonCount} sezon/parça)
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-200">
                              <strong>
                                {compareMetrics.right.totalEpisodes
                                  ? `${compareMetrics.right.totalEpisodes}${compareMetrics.right.hasUnknownSeasonEpisodes ? '+' : ''} Bölüm`
                                  : 'Sürüyor'}
                              </strong>
                              <span className="ml-1.5 text-slate-400">
                                ({formatEstHours(compareMetrics.right.totalEpisodes, rightAnime.duration)})
                              </span>
                              {compareMetrics.right.seasonCount > 1 && (
                                <span className="block text-[10px] text-slate-400">
                                  Tüm sezonlar toplamı ({compareMetrics.right.seasonCount} sezon/parça)
                                </span>
                              )}
                            </td>
                          </tr>

                          {/* Seasons */}
                          <tr>
                            <th scope="row" className="px-4 py-3 font-semibold text-slate-300">
                              Sezon &amp; Yan Yapım
                            </th>
                            <td className="px-4 py-3 text-slate-200">
                              <strong>
                                {compareMetrics.left.seasonCount}{' '}
                                {compareMetrics.left.seasonCount > 1 ? 'Sezon / Parça' : 'Sezon'}
                              </strong>
                              {compareMetrics.left.followUpCount > 0 && (
                                <span className="ml-1.5 text-slate-400">
                                  + {compareMetrics.left.followUpCount} yan yapım
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-200">
                              <strong>
                                {compareMetrics.right.seasonCount}{' '}
                                {compareMetrics.right.seasonCount > 1 ? 'Sezon / Parça' : 'Sezon'}
                              </strong>
                              {compareMetrics.right.followUpCount > 0 && (
                                <span className="ml-1.5 text-slate-400">
                                  + {compareMetrics.right.followUpCount} yan yapım
                                </span>
                              )}
                            </td>
                          </tr>

                          {/* Studio (Clickable -> jumps to Studio Explorer!) */}
                          <tr>
                            <th scope="row" className="px-4 py-3 font-semibold text-slate-300">
                              Ana Stüdyo
                            </th>
                            <td className="px-4 py-3">
                              {leftAnime.studios[0] ? (
                                <button
                                  type="button"
                                  onClick={() => jumpToStudio(leftAnime.studios[0])}
                                  className="cursor-pointer rounded-lg border border-violet-400/35 bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-100 fluid-transition hover:bg-violet-500/30"
                                >
                                  {leftAnime.studios[0]}
                                </button>
                              ) : (
                                <span className="text-slate-400">Belirtilmedi</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {rightAnime.studios[0] ? (
                                <button
                                  type="button"
                                  onClick={() => jumpToStudio(rightAnime.studios[0])}
                                  className="cursor-pointer rounded-lg border border-violet-400/35 bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-100 fluid-transition hover:bg-violet-500/30"
                                >
                                  {rightAnime.studios[0]}
                                </button>
                              ) : (
                                <span className="text-slate-400">Belirtilmedi</span>
                              )}
                            </td>
                          </tr>

                          {/* Format & Year Range */}
                          <tr>
                            <th scope="row" className="px-4 py-3 font-semibold text-slate-300">
                              Format &amp; Yayın Dönemi
                            </th>
                            <td className="px-4 py-3 text-slate-200">
                              {translateFormat(leftAnime.format)} • {compareMetrics.left.yearRange}
                            </td>
                            <td className="px-4 py-3 text-slate-200">
                              {translateFormat(rightAnime.format)} • {compareMetrics.right.yearRange}
                            </td>
                          </tr>

                          {/* Status */}
                          <tr>
                            <th scope="row" className="px-4 py-3 font-semibold text-slate-300">
                              Durum
                            </th>
                            <td className="px-4 py-3 text-slate-200">
                              {translateStatus(leftAnime.status)}
                            </td>
                            <td className="px-4 py-3 text-slate-200">
                              {translateStatus(rightAnime.status)}
                            </td>
                          </tr>

                          {/* Genres */}
                          <tr>
                            <th scope="row" className="px-4 py-3 font-semibold text-slate-300">
                              Türler
                            </th>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1">
                                {compareMetrics.sharedGenres.map((g) => (
                                  <span
                                    key={`ls-${g}`}
                                    className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200"
                                  >
                                    {translateGenre(g)}
                                  </span>
                                ))}
                                {compareMetrics.leftOnlyGenres.map((g) => (
                                  <span
                                    key={`lo-${g}`}
                                    className="rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10px] text-slate-300"
                                  >
                                    {translateGenre(g)}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1">
                                {compareMetrics.sharedGenres.map((g) => (
                                  <span
                                    key={`rs-${g}`}
                                    className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200"
                                  >
                                    {translateGenre(g)}
                                  </span>
                                ))}
                                {compareMetrics.rightOnlyGenres.map((g) => (
                                  <span
                                    key={`ro-${g}`}
                                    className="rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10px] text-slate-300"
                                  >
                                    {translateGenre(g)}
                                  </span>
                                ))}
                              </div>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {compareMetrics.sharedGenres.length > 0 && (
                      <p className="mt-3 text-[11px] text-slate-400">
                        <span className="font-semibold text-emerald-300">Yeşil rozetler</span> iki animenin ortak türlerini gösterir. Stüdyo adına tıklayarak o stüdyonun diğer yapımlarını keşfedebilirsin.
                      </p>
                    )}
                  </div>
                </div>
              </>
            )
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          SUB-MODE 2: STÜDYO KEŞFİ
      ════════════════════════════════════════════════════════════════════════ */}
      {subMode === 'studio' && (
        <div className="flex flex-col gap-5">
          <div className="bezel-outer">
            <div className="bezel-inner flex flex-col gap-4 p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <form
                  onSubmit={handleStudioSearchSubmit}
                  className="relative flex flex-1 items-center gap-2"
                >
                  <div className="relative flex-1">
                    <MagnifyingGlass
                      size={15}
                      weight="light"
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={studioQueryInput}
                      onChange={(e) => setStudioQueryInput(e.target.value)}
                      placeholder="Stüdyo ara (MAPPA, ufotable, Madhouse, Shaft, Science SARU...)"
                      aria-label="Anime stüdyosu ara"
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0a0d19] pl-10 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-violet-400/75 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-10 shrink-0 cursor-pointer rounded-xl bg-violet-600 px-4 text-xs font-bold text-white fluid-transition hover:bg-violet-500"
                  >
                    Stüdyo Bul
                  </button>
                </form>

                <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
                  <button
                    type="button"
                    aria-pressed={studioSort === 'SCORE'}
                    onClick={() => setStudioSort('SCORE')}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 text-[11px] font-semibold fluid-transition ${
                      studioSort === 'SCORE'
                        ? 'bg-rose-500 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Puana Göre
                  </button>
                  <button
                    type="button"
                    aria-pressed={studioSort === 'POPULARITY'}
                    onClick={() => setStudioSort('POPULARITY')}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 text-[11px] font-semibold fluid-transition ${
                      studioSort === 'POPULARITY'
                        ? 'bg-rose-500 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Popülerliğe Göre
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {POPULAR_STUDIOS.map((st) => {
                  const isActive =
                    activeStudioQuery.toLowerCase() === st.toLowerCase()
                  return (
                    <button
                      key={st}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        setStudioQueryInput(st)
                        setActiveStudioQuery(st)
                      }}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium fluid-transition ${
                        isActive
                          ? 'border-violet-400/75 bg-violet-500/25 text-white'
                          : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {st}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {studioLoading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div
                  key={idx}
                  className="aspect-[3/4] animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]"
                />
              ))}
            </div>
          ) : !studioData || studioData.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-12 text-center">
              <p className="text-sm font-semibold text-white">
                &quot;{activeStudioQuery}&quot; için stüdyo kaydı bulunamadı.
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Yukarıdaki popüler stüdyolardan birini seçebilir veya farklı bir stüdyo adı deneyebilirsin.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-400/40 bg-violet-500/15 text-violet-200">
                    <Buildings size={18} weight="light" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-xl font-extrabold text-white">
                      {studioData.name}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {studioData.favourites.toLocaleString('tr-TR')} favori • En iyi{' '}
                      {studioData.items.length} ana yapım
                    </p>
                  </div>
                </div>
              </div>

              <div className="stagger-grid grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {studioData.items.map((anime, idx) => (
                  <AnimeCard
                    key={anime.id}
                    anime={anime}
                    rank={idx + 1}
                    safeMode={safeMode}
                    isInMyList={myListIds.has(anime.id)}
                    onOpenDetail={onOpenDetail}
                    onToggleMyList={onToggleMyList}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          SUB-MODE 3: SEZON & YIL ARŞİVİ
      ════════════════════════════════════════════════════════════════════════ */}
      {subMode === 'archive' && (
        <div className="flex flex-col gap-5">
          <div className="bezel-outer">
            <div className="bezel-inner flex flex-col gap-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Year Dropdown + Season Segmented Control */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                    <span>Yıl:</span>
                    <select
                      aria-label="Arşiv yılı seç"
                      value={archiveYear}
                      onChange={(e) => setArchiveYear(Number(e.target.value))}
                      className="h-9 cursor-pointer rounded-xl border border-white/15 bg-[#0a0d19] px-3 text-xs font-bold text-white focus:border-sky-400 focus:outline-none"
                    >
                      {ARCHIVE_ALL_YEARS.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
                    {SEASON_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={archiveSeason === opt.id}
                        onClick={() => setArchiveSeason(opt.id)}
                        className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold fluid-transition ${
                          archiveSeason === opt.id
                            ? 'bg-sky-500 text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sort Toggle */}
                <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
                  <button
                    type="button"
                    aria-pressed={archiveSort === 'SCORE'}
                    onClick={() => setArchiveSort('SCORE')}
                    className={`cursor-pointer rounded-lg px-3 py-1 text-[11px] font-semibold fluid-transition ${
                      archiveSort === 'SCORE'
                        ? 'bg-rose-500 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Puana Göre
                  </button>
                  <button
                    type="button"
                    aria-pressed={archiveSort === 'POPULARITY'}
                    onClick={() => setArchiveSort('POPULARITY')}
                    className={`cursor-pointer rounded-lg px-3 py-1 text-[11px] font-semibold fluid-transition ${
                      archiveSort === 'POPULARITY'
                        ? 'bg-rose-500 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Popülerliğe Göre
                  </button>
                </div>
              </div>

              {/* Milestone Quick Years */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-3">
                <span className="mr-1 text-[11px] font-medium text-slate-400">
                  Hızlı yıl:
                </span>
                {ARCHIVE_QUICK_YEARS.map((y) => (
                  <button
                    key={y}
                    type="button"
                    aria-pressed={archiveYear === y}
                    onClick={() => setArchiveYear(y)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-xs font-bold fluid-transition ${
                      archiveYear === y
                        ? 'border-sky-400/75 bg-sky-500/25 text-white'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {y}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between px-1">
            <h3 className="font-display text-lg font-extrabold text-white">
              {archiveYear}{' '}
              {archiveSeason === 'ALL'
                ? 'Yılının En İyi Animeleri'
                : `${SEASON_OPTIONS.find((s) => s.id === archiveSeason)?.label} Sezonu`}
            </h3>
            {!archiveLoading && (
              <span className="text-xs text-slate-400">
                {archiveItems.length} anime listeleniyor
              </span>
            )}
          </div>

          {archiveLoading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div
                  key={idx}
                  className="aspect-[3/4] animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]"
                />
              ))}
            </div>
          ) : archiveItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-12 text-center">
              <p className="text-sm font-semibold text-white">
                Bu dönem için anime bulunamadı.
              </p>
            </div>
          ) : (
            <div className="stagger-grid grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {archiveItems.map((anime, idx) => (
                <AnimeCard
                  key={anime.id}
                  anime={anime}
                  rank={idx + 1}
                  safeMode={safeMode}
                  isInMyList={myListIds.has(anime.id)}
                  onOpenDetail={onOpenDetail}
                  onToggleMyList={onToggleMyList}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
})
