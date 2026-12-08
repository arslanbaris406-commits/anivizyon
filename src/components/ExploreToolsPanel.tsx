import {
  Archive,
  ArrowsLeftRight,
  ArrowUpRight,
  Buildings,
  Check,
  Compass,
  DownloadSimple,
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
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import type { SiteThemeId } from '../data/themes'
import {
  getDisplayTitle,
  getPosterPlaceholderSvg,
  translateFormat,
  translateGenre,
  translateStatus,
} from '../data/turkishTaxonomy'
import {
  WATCH_ORDER_GUIDES,
  buildDynamicWatchOrderGuide,
  findCuratedWatchGuide,
  type WatchOrderGuide,
} from '../data/watchOrderGuides'
import {
  computeSeriesOverallStats,
  extractInstantFranchiseFromItem,
  fetchAnimeCoversByIds,
  fetchAnimeDetailById,
  fetchFullSeriesBundle,
  fetchModalHydratedBundle,
  fetchSeasonArchive,
  fetchStudioTopAnime,
  fetchWatchOrderFranchise,
  getCachedFullSeriesBundle,
  getKnownAnimeById,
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
  siteTheme: SiteThemeId
  initialSubMode: ExploreSubMode
  initialStudioName: string | null
  safeMode: boolean
  myListIds: Set<number>
  onOpenDetail: (anime: AnimeItem) => void
  onSelectAnimeById: (id: number) => void
  onToggleMyList: (anime: AnimeItem) => void
  onNotify: (msg: string) => void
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
    }, 80)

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
            const trimmed = val.trim()
            if (!trimmed) {
              abortRef.current?.abort()
              setResults([])
              setLoading(false)
              setOpen(false)
            } else {
              setResults(searchLocalIndexInstant(trimmed, '').slice(0, 6))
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
  siteTheme,
  initialSubMode,
  initialStudioName,
  safeMode,
  myListIds,
  onOpenDetail,
  onSelectAnimeById,
  onToggleMyList,
  onNotify,
}: ExploreToolsPanelProps) {
  const [subMode, setSubMode] = useState<ExploreSubMode>(initialSubMode)
  const [selectedGuideId, setSelectedGuideId] = useState<string>(WATCH_ORDER_GUIDES[0].id)
  const [customWatchGuide, setCustomWatchGuide] = useState<WatchOrderGuide | null>(null)
  const [watchStepCovers, setWatchStepCovers] = useState<Record<number, string>>({})
  const [watchOrderLoading, setWatchOrderLoading] = useState(false)
  const [watchSearchText, setWatchSearchText] = useState('')
  const [watchSearchResults, setWatchSearchResults] = useState<AnimeItem[]>([])
  const [watchSearchOpen, setWatchSearchOpen] = useState(false)
  const [watchSearchLoading, setWatchSearchLoading] = useState(false)
  const watchSearchWrapRef = useRef<HTMLDivElement>(null)
  const watchSearchAbortRef = useRef<AbortController | null>(null)
  const [exportingComparePng, setExportingComparePng] = useState(false)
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
    // Stage 1: Instant 0ms paint from cache / local index
    const cachedA = getCachedFullSeriesBundle(leftId)
    const cachedB = getCachedFullSeriesBundle(rightId)
    const knownA = cachedA?.anime ?? getKnownAnimeById(leftId)
    const knownB = cachedB?.anime ?? getKnownAnimeById(rightId)

    if (cachedA) {
      setLeftAnime(cachedA.anime)
      setLeftStats(cachedA.stats)
    } else if (knownA) {
      setLeftAnime(knownA)
      setLeftStats(computeSeriesOverallStats(knownA, extractInstantFranchiseFromItem(knownA)))
    }

    if (cachedB) {
      setRightAnime(cachedB.anime)
      setRightStats(cachedB.stats)
    } else if (knownB) {
      setRightAnime(knownB)
      setRightStats(computeSeriesOverallStats(knownB, extractInstantFranchiseFromItem(knownB)))
    }

    if (cachedA && cachedB) return

    // Stage 2: Fast AniList detail paint (~250ms) so cards never wait on slow external MAL API
    setCompareLoading(!knownA || !knownB)
    try {
      const [fastA, fastB] = await Promise.all([
        cachedA ? Promise.resolve(cachedA.anime) : fetchAnimeDetailById(leftId),
        cachedB ? Promise.resolve(cachedB.anime) : fetchAnimeDetailById(rightId),
      ])
      if (fastA && !cachedA) {
        setLeftAnime(fastA)
        setLeftStats(
          computeSeriesOverallStats(
            fastA,
            fastA.franchise ?? extractInstantFranchiseFromItem(fastA),
          ),
        )
      }
      if (fastB && !cachedB) {
        setRightAnime(fastB)
        setRightStats(
          computeSeriesOverallStats(
            fastB,
            fastB.franchise ?? extractInstantFranchiseFromItem(fastB),
          ),
        )
      }
    } finally {
      setCompareLoading(false)
    }

    // Stage 3: Silently enrich extended seasons + verified MAL stats without blocking UI
    void Promise.all([
      cachedA ? Promise.resolve(cachedA) : fetchFullSeriesBundle(leftId),
      cachedB ? Promise.resolve(cachedB) : fetchFullSeriesBundle(rightId),
    ]).then(([fullA, fullB]) => {
      if (fullA) {
        setLeftAnime((curr) => (curr?.id === leftId ? fullA.anime : curr))
        setLeftStats(fullA.stats)
      }
      if (fullB) {
        setRightAnime((curr) => (curr?.id === rightId ? fullB.anime : curr))
        setRightStats(fullB.stats)
      }
    })
  }, [])

  // Auto-load a popular comparison on first entry so Compare view is immediately alive
  useEffect(() => {
    if (subMode !== 'compare' || compareInitializedRef.current) return
    compareInitializedRef.current = true
    void loadComparePair(COMPARE_PRESETS[0].leftId, COMPARE_PRESETS[0].rightId)
  }, [subMode, loadComparePair])

  const handleSelectCompareSide = useCallback(
    async (side: 'left' | 'right', picked: AnimeItem) => {
      const cached = getCachedFullSeriesBundle(picked.id)
      if (cached) {
        if (side === 'left') {
          setLeftAnime(cached.anime)
          setLeftStats(cached.stats)
        } else {
          setRightAnime(cached.anime)
          setRightStats(cached.stats)
        }
        return
      }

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
      // Resolve full multi-season franchise + bounded MAL stats in parallel
      const bundle = await fetchFullSeriesBundle(picked.id)
      if (!bundle) return
      if (side === 'left') {
        setLeftAnime((curr) => (curr?.id === picked.id ? bundle.anime : curr))
        setLeftStats(bundle.stats)
      } else {
        setRightAnime((curr) => (curr?.id === picked.id ? bundle.anime : curr))
        setRightStats(bundle.stats)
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

  // Watch Order Search dropdown dismiss + fast live search
  useEffect(() => {
    if (!watchSearchOpen) return
    const onDown = (e: PointerEvent) => {
      if (watchSearchWrapRef.current && !watchSearchWrapRef.current.contains(e.target as Node)) {
        setWatchSearchOpen(false)
      }
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [watchSearchOpen])

  useEffect(() => {
    const trimmed = watchSearchText.trim()
    if (!trimmed) {
      watchSearchAbortRef.current?.abort()
      return
    }
    const timer = window.setTimeout(() => {
      watchSearchAbortRef.current?.abort()
      const ctrl = new AbortController()
      watchSearchAbortRef.current = ctrl
      setWatchSearchLoading(true)
      void searchAniListAnime(trimmed, '', ctrl.signal)
        .then((res) => {
          if (!ctrl.signal.aborted) setWatchSearchResults(res.items.slice(0, 7))
        })
        .catch(() => {
          // Ignore aborts
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setWatchSearchLoading(false)
        })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [watchSearchText])

  const handleWatchOrderSearchPick = useCallback(async (picked: AnimeItem) => {
    watchSearchAbortRef.current?.abort()
    setWatchSearchOpen(false)
    setWatchSearchText('')
    setWatchSearchResults([])

    // 1. If it matches one of our curated Turkish guides, jump to it in 0ms!
    const curated = findCuratedWatchGuide(picked)
    if (curated) {
      setCustomWatchGuide(null)
      setSelectedGuideId(curated.id)
      setWatchOrderLoading(false)
      return
    }

    // 2. Otherwise build instant chronological Watch Order in 0ms, then enrich full franchise
    const instantGuide = buildDynamicWatchOrderGuide(
      picked,
      extractInstantFranchiseFromItem(picked),
    )
    setCustomWatchGuide(instantGuide)
    setWatchOrderLoading(true)
    try {
      const resolved = await fetchWatchOrderFranchise(picked.id, picked)
      if (resolved) {
        setCustomWatchGuide(buildDynamicWatchOrderGuide(resolved.anime, resolved.franchise))
      }
    } finally {
      setWatchOrderLoading(false)
    }
  }, [])

  const activeWatchGuide = useMemo(
    () =>
      customWatchGuide ??
      WATCH_ORDER_GUIDES.find((g) => g.id === selectedGuideId) ??
      WATCH_ORDER_GUIDES[0],
    [customWatchGuide, selectedGuideId],
  )

  // Batch-load crisp cover posters for every step in the active Watch Order guide (1 fast query)
  useEffect(() => {
    if (subMode !== 'watchorder') return
    const ids = activeWatchGuide.steps
      .filter((s) => !s.coverImage)
      .map((s) => s.anilistId)
    if (ids.length === 0) return
    let active = true
    void fetchAnimeCoversByIds(ids).then((covers) => {
      if (!active || Object.keys(covers).length === 0) return
      setWatchStepCovers((prev) => ({ ...prev, ...covers }))
    })
    return () => {
      active = false
    }
  }, [subMode, activeWatchGuide])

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

  const handleExportComparePng = async () => {
    if (!leftAnime || !rightAnime || !compareMetrics || exportingComparePng) return
    setExportingComparePng(true)
    try {
      const { exportCompareCardPng } = await import('../utils/exportTop10Poster')
      const ok = await exportCompareCardPng(
        leftAnime,
        rightAnime,
        compareMetrics.left,
        compareMetrics.right,
        siteTheme,
      )
      onNotify(
        ok
          ? 'Kıyaslama görseli (PNG) indirildi!'
          : 'Görsel oluşturulamadı, tekrar dene.',
      )
    } finally {
      setExportingComparePng(false)
    }
  }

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
            aria-pressed={subMode === 'watchorder'}
            onClick={() => setSubMode('watchorder')}
            className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold fluid-transition ${
              subMode === 'watchorder'
                ? 'border-emerald-400/70 bg-emerald-500/20 text-white shadow-sm'
                : 'border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Compass size={15} weight="light" aria-hidden="true" />
            <span>İzleme Sırası</span>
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
          {subMode === 'watchorder' && 'Karmaşık seriler için spoilersız adım adım Türkçe izleme rotaları'}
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
                    onMouseEnter={() => {
                      void fetchFullSeriesBundle(preset.leftId)
                      void fetchFullSeriesBundle(preset.rightId)
                    }}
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
                {/* Calm, Eye-Friendly Side-by-Side Anime Header Cards */}
                <div className="grid gap-3.5 md:grid-cols-2">
                  {(
                    [
                      {
                        anime: leftAnime,
                        title: compareMetrics.leftTitle,
                        overall: compareMetrics.left,
                        slot: '1. Anime',
                      },
                      {
                        anime: rightAnime,
                        title: compareMetrics.rightTitle,
                        overall: compareMetrics.right,
                        slot: '2. Anime',
                      },
                    ]
                  ).map(({ anime, title, overall, slot }) => {
                    const inList = myListIds.has(anime.id)
                    const shouldBlur = safeMode && anime.isEcchi
                    return (
                      <div
                        key={`${slot}-${anime.id}`}
                        className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-[#101423]/95 p-3.5"
                      >
                        <img
                          src={anime.coverImage}
                          alt={title}
                          onError={(e) => {
                            e.currentTarget.src = getPosterPlaceholderSvg(title)
                          }}
                          className={`h-28 w-20 shrink-0 rounded-xl border border-white/12 object-cover ${
                            shouldBlur ? 'blur-md' : ''
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="rounded-md bg-white/10 px-2 py-0.5 font-semibold text-slate-200">
                              {slot}
                            </span>
                            {overall.averageScore && (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-2 py-0.5 font-bold text-amber-300">
                                <Star size={10} weight="fill" aria-hidden="true" />
                                %{overall.averageScore}
                              </span>
                            )}
                            <span className="text-slate-400">{overall.yearRange}</span>
                          </div>

                          <h3 className="mt-1 truncate font-display text-base font-bold text-white sm:text-lg">
                            {title}
                          </h3>
                          <p className="mt-0.5 truncate text-xs text-slate-400">
                            {anime.studios[0] ?? translateFormat(anime.format)} •{' '}
                            {translateStatus(anime.status)}
                          </p>

                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenDetail(anime)}
                              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-white/10 px-3 text-[11px] font-semibold text-white fluid-transition hover:bg-rose-600"
                            >
                              <Play size={11} weight="fill" aria-hidden="true" />
                              <span>Detay</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleMyList(anime)}
                              className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold fluid-transition ${
                                inList
                                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                                  : 'border-white/12 bg-white/[0.04] text-slate-300 hover:text-white'
                              }`}
                            >
                              {inList ? (
                                <Check size={11} weight="bold" aria-hidden="true" />
                              ) : (
                                <Plus size={11} weight="bold" aria-hidden="true" />
                              )}
                              <span>{inList ? 'Listemde' : 'Listeme Ekle'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Clean, Calm, Verified Stat Comparison Rows */}
                {(() => {
                  const leftScore = compareMetrics.left.averageScore ?? 0
                  const rightScore = compareMetrics.right.averageScore ?? 0
                  const leftMal = compareMetrics.left.malStats
                  const rightMal = compareMetrics.right.malStats
                  const bothHaveMalMembers = Boolean(leftMal?.members && rightMal?.members)
                  const leftViewers = bothHaveMalMembers
                    ? (leftMal?.members ?? 0)
                    : (leftMal?.members ?? compareMetrics.left.peakPopularity)
                  const rightViewers = bothHaveMalMembers
                    ? (rightMal?.members ?? 0)
                    : (rightMal?.members ?? compareMetrics.right.peakPopularity)
                  const leftFav = leftMal?.favorites ?? leftAnime.favourites ?? 0
                  const rightFav = rightMal?.favorites ?? rightAnime.favourites ?? 0
                  const leftEps = compareMetrics.left.totalEpisodes ?? 0
                  const rightEps = compareMetrics.right.totalEpisodes ?? 0

                  const statRows: Array<{
                    label: string
                    leftVal: string
                    rightVal: string
                    leftSub?: string
                    rightSub?: string
                    leftNum: number
                    rightNum: number
                  }> = [
                    {
                      label: 'Ortalama Puan',
                      leftVal: leftScore ? `%${leftScore}` : '—',
                      rightVal: rightScore ? `%${rightScore}` : '—',
                      leftSub: [
                        leftMal?.score ? `MAL ${leftMal.score.toFixed(2)}` : null,
                        compareMetrics.left.seasonCount > 1 && compareMetrics.left.peakScore
                          ? `Zirve %${compareMetrics.left.peakScore}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' • ') || undefined,
                      rightSub: [
                        rightMal?.score ? `MAL ${rightMal.score.toFixed(2)}` : null,
                        compareMetrics.right.seasonCount > 1 && compareMetrics.right.peakScore
                          ? `Zirve %${compareMetrics.right.peakScore}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' • ') || undefined,
                      leftNum: leftScore,
                      rightNum: rightScore,
                    },
                    {
                      label:
                        leftMal?.members || rightMal?.members
                          ? 'MAL Liste Üyesi'
                          : 'AniList Liste Üyesi',
                      leftVal: leftViewers > 0 ? leftViewers.toLocaleString('tr-TR') : '—',
                      rightVal: rightViewers > 0 ? rightViewers.toLocaleString('tr-TR') : '—',
                      leftSub:
                        leftMal?.members && compareMetrics.left.peakPopularity > 0
                          ? `AniList: ${compareMetrics.left.peakPopularity.toLocaleString('tr-TR')}`
                          : !leftMal?.members && rightMal?.members
                            ? 'AniList verisi'
                            : undefined,
                      rightSub:
                        rightMal?.members && compareMetrics.right.peakPopularity > 0
                          ? `AniList: ${compareMetrics.right.peakPopularity.toLocaleString('tr-TR')}`
                          : !rightMal?.members && leftMal?.members
                            ? 'AniList verisi'
                            : undefined,
                      leftNum: leftViewers,
                      rightNum: rightViewers,
                    },
                    {
                      label: leftMal?.favorites || rightMal?.favorites ? 'Favori (MAL)' : 'Favori Sayısı',
                      leftVal: leftFav > 0 ? leftFav.toLocaleString('tr-TR') : '—',
                      rightVal: rightFav > 0 ? rightFav.toLocaleString('tr-TR') : '—',
                      leftNum: leftFav,
                      rightNum: rightFav,
                    },
                    {
                      label: 'Ana Seri & Bölüm',
                      leftVal: leftEps
                        ? `${leftEps.toLocaleString('tr-TR')}${compareMetrics.left.hasUnknownSeasonEpisodes ? '+' : ''} Bölüm`
                        : 'Sürüyor',
                      rightVal: rightEps
                        ? `${rightEps.toLocaleString('tr-TR')}${compareMetrics.right.hasUnknownSeasonEpisodes ? '+' : ''} Bölüm`
                        : 'Sürüyor',
                      leftSub: `${compareMetrics.left.seasonCount} sezon • ${formatEstHours(compareMetrics.left.totalEpisodes, leftAnime.duration)}`,
                      rightSub: `${compareMetrics.right.seasonCount} sezon • ${formatEstHours(compareMetrics.right.totalEpisodes, rightAnime.duration)}`,
                      leftNum: leftEps,
                      rightNum: rightEps,
                    },
                  ]

                  return (
                    <div className="rounded-2xl border border-white/10 bg-[#0e1220]/95 p-4 sm:p-6">
                      <div className="flex flex-col divide-y divide-white/8">
                        {statRows.map((row) => {
                          const maxVal = Math.max(1, row.leftNum, row.rightNum)
                          const leftPct = Math.round((row.leftNum / maxVal) * 100)
                          const rightPct = Math.round((row.rightNum / maxVal) * 100)
                          const leftLeads = row.leftNum > row.rightNum && row.leftNum > 0
                          const rightLeads = row.rightNum > row.leftNum && row.rightNum > 0

                          return (
                            <div key={row.label} className="py-3.5 first:pt-0 last:pb-0">
                              <div className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-3">
                                <div className="text-left">
                                  <span
                                    className={`font-display text-sm font-extrabold sm:text-base ${
                                      leftLeads ? 'text-white' : 'text-slate-300'
                                    }`}
                                  >
                                    {row.leftVal}
                                  </span>
                                  {row.leftSub && (
                                    <span className="block text-[11px] text-slate-400">
                                      {row.leftSub}
                                    </span>
                                  )}
                                </div>

                                <span className="text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                  {row.label}
                                </span>

                                <div className="text-right">
                                  <span
                                    className={`font-display text-sm font-extrabold sm:text-base ${
                                      rightLeads ? 'text-white' : 'text-slate-300'
                                    }`}
                                  >
                                    {row.rightVal}
                                  </span>
                                  {row.rightSub && (
                                    <span className="block text-[11px] text-slate-400">
                                      {row.rightSub}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Subtle Dual Proportional Bar (Calm, Zero Eye Strain) */}
                              <div className="mt-2 grid grid-cols-2 gap-2">
                                <div className="flex h-1.5 justify-end overflow-hidden rounded-full bg-white/[0.06]">
                                  <div
                                    className={`h-full rounded-full transition-[width] duration-300 ${
                                      leftLeads ? 'bg-rose-400/80' : 'bg-slate-500/55'
                                    }`}
                                    style={{ width: `${Math.max(4, leftPct)}%` }}
                                  />
                                </div>
                                <div className="flex h-1.5 justify-start overflow-hidden rounded-full bg-white/[0.06]">
                                  <div
                                    className={`h-full rounded-full transition-[width] duration-300 ${
                                      rightLeads ? 'bg-sky-400/80' : 'bg-slate-500/55'
                                    }`}
                                    style={{ width: `${Math.max(4, rightPct)}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>

                      {/* Transparent Metric Source Note */}
                      <p className="mt-3 text-[11px] text-slate-500">
                        Üye ve favori sayıları yalnızca MyAnimeList ve AniList kayıtlı kullanıcı listelerini yansıtır; küresel TV/platform izlenme toplamı resmi olarak yayınlanmadığı için ayrıdır.
                      </p>

                      {/* Calm Studio & Shared Genres Footer */}
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-4 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] text-slate-400">Stüdyo:</span>
                          {leftAnime.studios[0] && (
                            <button
                              type="button"
                              onClick={() => jumpToStudio(leftAnime.studios[0])}
                              className="cursor-pointer rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-slate-200 fluid-transition hover:border-white/25 hover:text-white"
                            >
                              {leftAnime.studios[0]}
                            </button>
                          )}
                          {rightAnime.studios[0] && rightAnime.studios[0] !== leftAnime.studios[0] && (
                            <button
                              type="button"
                              onClick={() => jumpToStudio(rightAnime.studios[0])}
                              className="cursor-pointer rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-slate-200 fluid-transition hover:border-white/25 hover:text-white"
                            >
                              {rightAnime.studios[0]}
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {compareMetrics.sharedGenres.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] text-slate-400">Ortak Türler:</span>
                              {compareMetrics.sharedGenres.map((g) => (
                                <span
                                  key={g}
                                  className="rounded-md border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-200"
                                >
                                  {translateGenre(g)}
                                </span>
                              ))}
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={exportingComparePng}
                            onClick={() => void handleExportComparePng()}
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-[11px] font-semibold text-white fluid-transition hover:border-rose-400/50 hover:bg-rose-500/18 disabled:opacity-50"
                          >
                            <DownloadSimple size={13} weight="bold" aria-hidden="true" />
                            <span>
                              {exportingComparePng ? 'Hazırlanıyor...' : 'Kıyaslama PNG İndir'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })()}
              </>
            )
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          SUB-MODE 2: İZLEME SIRASI REHBERİ (SEARCH ANY ANIME + MODERN VISUAL CARD GRID)
      ════════════════════════════════════════════════════════════════════════ */}
      {subMode === 'watchorder' && (
        <div className="flex flex-col gap-5">
          {/* Top Search + Popular Quick Pills Bar */}
          <div className="rounded-2xl border border-white/12 bg-[#0d111f]/95 p-4 sm:p-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-300">
                  Akıllı İzleme Sırası
                </p>
                <h3 className="mt-0.5 font-display text-lg font-extrabold text-white">
                  Herhangi Bir Anime Ara veya Hazır Rehber Seç
                </h3>
              </div>

              <div ref={watchSearchWrapRef} className="relative w-full md:max-w-md">
                <div className="relative flex items-center">
                  <MagnifyingGlass
                    size={15}
                    weight="bold"
                    className="pointer-events-none absolute left-3.5 text-emerald-300/80"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={watchSearchText}
                    onFocus={() => {
                      if (watchSearchText.trim()) setWatchSearchOpen(true)
                    }}
                    onChange={(e) => {
                      const val = e.target.value
                      setWatchSearchText(val)
                      const trimmed = val.trim()
                      if (!trimmed) {
                        watchSearchAbortRef.current?.abort()
                        setWatchSearchResults([])
                        setWatchSearchLoading(false)
                        setWatchSearchOpen(false)
                      } else {
                        setWatchSearchResults(searchLocalIndexInstant(trimmed, '').slice(0, 7))
                        setWatchSearchOpen(true)
                      }
                    }}
                    onKeyDown={(e) => {
                      if (isImeComposing(e)) return
                      if (e.key === 'Escape') setWatchSearchOpen(false)
                      if (e.key === 'Enter' && watchSearchResults.length > 0) {
                        e.preventDefault()
                        void handleWatchOrderSearchPick(watchSearchResults[0])
                      }
                    }}
                    placeholder="Anime ara (Naruto, Fate, JJK, Re:Zero, Haikyuu...)"
                    aria-label="İzleme sırası için anime ara"
                    className="h-10 w-full rounded-xl border border-emerald-400/30 bg-[#080b16] pl-10 pr-8 text-xs text-white placeholder:text-slate-500 fluid-transition focus:border-emerald-400 focus:outline-none"
                  />
                  {watchSearchText && (
                    <button
                      type="button"
                      onClick={() => {
                        watchSearchAbortRef.current?.abort()
                        setWatchSearchText('')
                        setWatchSearchResults([])
                        setWatchSearchOpen(false)
                      }}
                      aria-label="Temizle"
                      className="absolute right-2 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-slate-400 hover:text-white"
                    >
                      <X size={13} weight="bold" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {watchSearchOpen && watchSearchText.trim().length > 0 && (
                  <div className="panel-animate absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-72 overflow-y-auto rounded-2xl border border-white/15 bg-[#0c1122]/98 p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.88)]">
                    {watchSearchLoading && watchSearchResults.length === 0 ? (
                      <p className="px-3 py-3 text-center text-xs text-slate-400">Aranıyor...</p>
                    ) : watchSearchResults.length === 0 ? (
                      <p className="px-3 py-3 text-center text-xs text-slate-400">
                        Sonuç bulunamadı.
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-0.5">
                        {watchSearchResults.map((item) => {
                          const title = getDisplayTitle(item)
                          return (
                            <li key={item.id}>
                              <button
                                type="button"
                                onClick={() => void handleWatchOrderSearchPick(item)}
                                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-left fluid-transition hover:bg-white/[0.08]"
                              >
                                <img
                                  src={item.coverImage || getPosterPlaceholderSvg(title)}
                                  alt=""
                                  width={30}
                                  height={42}
                                  className="h-10 w-7.5 shrink-0 rounded-md object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-bold text-white">{title}</p>
                                  <p className="text-[10.5px] text-slate-400">
                                    {translateFormat(item.format)}
                                    {item.seasonYear ? ` • ${item.seasonYear}` : ''}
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
            </div>

            {/* Clean Quick Franchise Pills */}
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-white/8 pt-3.5">
              <span className="mr-1 text-[11px] font-medium text-slate-400">
                Popüler rehberler:
              </span>
              {WATCH_ORDER_GUIDES.map((guide) => {
                const isSelected = !customWatchGuide && guide.id === activeWatchGuide.id
                return (
                  <button
                    key={guide.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setCustomWatchGuide(null)
                      setSelectedGuideId(guide.id)
                      setWatchOrderLoading(false)
                    }}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold fluid-transition ${
                      isSelected
                        ? 'border-emerald-400/65 bg-emerald-500/20 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:bg-white/[0.07] hover:text-white'
                    }`}
                  >
                    {guide.franchise}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Active Route Hero Strip */}
          <div className="panel-animate rounded-2xl border border-white/10 bg-gradient-to-br from-emerald-500/[0.08] via-[#0d1221] to-[#0b0e1a] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      activeWatchGuide.isCurated
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                    }`}
                  >
                    {activeWatchGuide.isCurated
                      ? 'Özel Küratör Rotası'
                      : 'Otomatik Kronolojik Sıra'}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">
                    {activeWatchGuide.subtitle}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-xl font-extrabold text-white sm:text-2xl">
                  {activeWatchGuide.franchise}
                </h3>
                <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-300 sm:text-sm">
                  {activeWatchGuide.summary}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {watchOrderLoading && (
                  <span className="rounded-full border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-200">
                    Sezonlar genişletiliyor...
                  </span>
                )}
                <span className="rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-xs font-bold text-white">
                  {activeWatchGuide.totalStepsLabel}
                </span>
              </div>
            </div>

            {/* Fresh Modern Multi-Column Step Cards Grid */}
            <ol className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {activeWatchGuide.steps.map((step) => {
                const knownCover =
                  step.coverImage ||
                  watchStepCovers[step.anilistId] ||
                  getKnownAnimeById(step.anilistId)?.coverImage ||
                  null
                return (
                  <li key={`${activeWatchGuide.id}-${step.order}-${step.anilistId}`}>
                    <button
                      type="button"
                      onMouseEnter={() => void fetchModalHydratedBundle(step.anilistId)}
                      onClick={() => onSelectAnimeById(step.anilistId)}
                      className="group relative flex h-full w-full cursor-pointer flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#0b0f1c]/90 p-3.5 text-left fluid-transition hover:-translate-y-0.5 hover:border-emerald-400/50 hover:bg-[#101629]"
                    >
                      <div className="flex items-start gap-3">
                        {knownCover ? (
                          <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-xl border border-white/12 bg-slate-900">
                            <img
                              src={knownCover}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                            <span className="absolute left-1 top-1 rounded-md bg-black/80 px-1.5 py-0.5 font-display text-[10px] font-extrabold text-emerald-300">
                              {String(step.order).padStart(2, '0')}
                            </span>
                          </div>
                        ) : (
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/12 font-display text-sm font-extrabold text-emerald-300">
                            {String(step.order).padStart(2, '0')}
                          </span>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                step.essential
                                  ? 'bg-emerald-500/15 text-emerald-200'
                                  : 'bg-white/[0.07] text-slate-400'
                              }`}
                            >
                              {step.essential ? 'Zorunlu' : 'Opsiyonel'}
                            </span>
                            {step.year && (
                              <span className="text-[10.5px] font-medium text-slate-400">
                                {step.year}
                              </span>
                            )}
                          </div>

                          <h4 className="mt-1.5 font-display line-clamp-2 text-sm font-bold leading-snug text-white group-hover:text-emerald-200 fluid-transition">
                            {step.title}
                          </h4>

                          <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                            {step.format}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-end justify-between gap-2 border-t border-white/8 pt-2.5">
                        <p className="line-clamp-2 flex-1 text-[11.5px] leading-relaxed text-slate-300">
                          {step.note}
                        </p>
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-emerald-300/80 group-hover:text-emerald-200">
                          <span>Aç</span>
                          <ArrowUpRight size={12} weight="bold" aria-hidden="true" />
                        </span>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ol>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          SUB-MODE 3: STÜDYO KEŞFİ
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
