import {
  ArrowSquareOut,
  Check,
  MagnifyingGlass,
  MicrophoneStage,
  MusicNotes,
  Play,
  Plus,
  Star,
  X,
} from './icons'
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { getDisplayTitle, getPosterPlaceholderSvg } from '../data/turkishTaxonomy'
import {
  fetchAnimeMainCastFast,
  fetchAnimeThemesByMalId,
  fetchVoiceActorNotableRoles,
  searchAniListAnime,
  searchLocalIndexInstant,
} from '../services/anilist'
import type {
  AnimeCastAndMusic,
  AnimeCharacterEntry,
  AnimeItem,
  VoiceActorNotableRole,
} from '../types/anime'
import {
  attachDialogLightDismissFallback,
  closeTopLayerDialog,
  isImeComposing,
} from '../utils/webPlatform'

interface CastAndOstPanelProps {
  initialAnimeId: number | null
  quickSuggestions: AnimeItem[]
  myListIds: Set<number>
  onOpenDetail: (anime: AnimeItem) => void
  onSelectAnimeById: (id: number) => void
  onToggleMyList: (anime: AnimeItem) => void
}

const POPULAR_CAST_PICKS: Array<{ id: number; label: string }> = [
  { id: 16498, label: 'Attack on Titan' },
  { id: 113415, label: 'Jujutsu Kaisen' },
  { id: 154587, label: 'Frieren' },
  { id: 101922, label: 'Demon Slayer' },
  { id: 151807, label: 'Solo Leveling' },
  { id: 21, label: 'One Piece' },
]

function parseThemeTrack(raw: string): { title: string; artist: string | null } {
  const cleaned = raw.replace(/^\d+\s*:\s*/, '').trim()
  const byMatch = cleaned.match(/^"?([^"]+?)"?\s+by\s+(.+)$/i)
  if (byMatch) {
    return {
      title: byMatch[1].trim(),
      artist: byMatch[2].replace(/\s*\(eps?[^)]*\)\s*$/i, '').trim(),
    }
  }
  return {
    title: cleaned.replace(/\s*\(eps?[^)]*\)\s*$/i, '').trim(),
    artist: null,
  }
}

export const CastAndOstPanel = memo(function CastAndOstPanel({
  initialAnimeId,
  quickSuggestions,
  myListIds,
  onOpenDetail,
  onSelectAnimeById,
  onToggleMyList,
}: CastAndOstPanelProps) {
  const [query, setQuery] = useState('')
  const [searchResults, setSearchResults] = useState<AnimeItem[]>([])
  const [searching, setSearching] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)

  const [selectedAnimeId, setSelectedAnimeId] = useState<number | null>(
    () => initialAnimeId,
  )
  const [selectedAnimeObj, setSelectedAnimeObj] = useState<AnimeItem | null>(null)
  const [castData, setCastData] = useState<AnimeCastAndMusic | null>(null)
  const [loadingCast, setLoadingCast] = useState(false)

  const [themes, setThemes] = useState<{ openings: string[]; endings: string[] }>({
    openings: [],
    endings: [],
  })
  const [loadingThemes, setLoadingThemes] = useState(false)

  const [activeCharacterId, setActiveCharacterId] = useState<number | null>(null)
  const [vaRolesMap, setVaRolesMap] = useState<Record<number, VoiceActorNotableRole[]>>({})
  const [loadingVaRolesId, setLoadingVaRolesId] = useState<number | null>(null)
  const [musicTab, setMusicTab] = useState<'op' | 'ed'>('op')

  const searchWrapRef = useRef<HTMLDivElement>(null)
  const searchAbortRef = useRef<AbortController | null>(null)
  const skipNextSearchEffectRef = useRef(false)
  const lastAppliedInitialIdRef = useRef<number | null>(initialAnimeId)

  // Only sync when initialAnimeId prop ITSELF changes from an external trigger (e.g. Modal -> Kadro & Opening),
  // NEVER revert user's manual selection in quick picks or search!
  useEffect(() => {
    if (initialAnimeId !== null && initialAnimeId !== lastAppliedInitialIdRef.current) {
      lastAppliedInitialIdRef.current = initialAnimeId
      setSelectedAnimeObj(null)
      setSelectedAnimeId(initialAnimeId)
      setActiveCharacterId(null)
      setDropdownOpen(false)
    }
  }, [initialAnimeId])

  // Close search dropdown cleanly when clicking outside
  useEffect(() => {
    if (!dropdownOpen) return
    const handlePointerDown = (event: PointerEvent) => {
      if (
        searchWrapRef.current &&
        !searchWrapRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [dropdownOpen])

  // Instant local + remote main-series search when user types
  useEffect(() => {
    if (skipNextSearchEffectRef.current) {
      skipNextSearchEffectRef.current = false
      return
    }

    const trimmed = query.trim()
    if (!trimmed) {
      searchAbortRef.current?.abort()
      setSearchResults([])
      setSearching(false)
      return
    }

    const instant = searchLocalIndexInstant(trimmed, '').slice(0, 8)
    setSearchResults(instant)
    setDropdownOpen(true)

    const timer = window.setTimeout(() => {
      searchAbortRef.current?.abort()
      const controller = new AbortController()
      searchAbortRef.current = controller
      setSearching(true)

      void searchAniListAnime(trimmed, '', controller.signal)
        .then((res) => {
          if (controller.signal.aborted) return
          setSearchResults(res.items.slice(0, 8))
        })
        .catch(() => {
          // Ignore aborts
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false)
        })
    }, 140)

    return () => {
      window.clearTimeout(timer)
    }
  }, [query])

  // Stage 1: Ultra-fast main cast load (~250ms) + Stage 2: Non-blocking independent OP/ED themes load
  useEffect(() => {
    if (!selectedAnimeId) return
    const controller = new AbortController()
    let active = true

    setLoadingCast(true)
    setCastData(null)
    setThemes({ openings: [], endings: [] })
    setLoadingThemes(false)
    setActiveCharacterId(null)
    setMusicTab('op')

    void fetchAnimeMainCastFast(selectedAnimeId, controller.signal)
      .then((result) => {
        if (!active || controller.signal.aborted) return
        setCastData(result)
        setLoadingCast(false)

        if (!result) return

        // Use cached themes immediately if present, otherwise fetch independently via Jikan + AnimeThemes + MAL fallback
        if (result.openings.length > 0 || result.endings.length > 0) {
          setThemes({ openings: result.openings, endings: result.endings })
        } else {
          setLoadingThemes(true)
          void fetchAnimeThemesByMalId(result.idMal, result.animeId, controller.signal)
            .then((fetchedThemes) => {
              if (!active || controller.signal.aborted) return
              setThemes(fetchedThemes)
            })
            .finally(() => {
              if (active && !controller.signal.aborted) {
                setLoadingThemes(false)
              }
            })
        }
      })
      .catch(() => {
        // Ignore aborts when switching anime quickly
      })
      .finally(() => {
        if (active && !controller.signal.aborted) {
          setLoadingCast(false)
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [selectedAnimeId])

  const activeCharacter: AnimeCharacterEntry | null =
    castData?.characters.find((c) => c.id === activeCharacterId) ?? null

  // Stage 3: Load voice actor's notable other roles ONLY when user clicks "Seslendirme"
  useEffect(() => {
    const vaId = activeCharacter?.voiceActor?.id
    const currentAnimeId = castData?.animeId
    if (!vaId || !currentAnimeId) return
    if (vaRolesMap[vaId]) return

    let active = true
    setLoadingVaRolesId(vaId)

    void fetchVoiceActorNotableRoles(vaId, currentAnimeId)
      .then((roles) => {
        if (!active) return
        setVaRolesMap((prev) => ({ ...prev, [vaId]: roles }))
      })
      .finally(() => {
        if (active) setLoadingVaRolesId(null)
      })

    return () => {
      active = false
    }
  }, [activeCharacter?.voiceActor?.id, castData?.animeId, vaRolesMap])

  const handlePickAnime = useCallback((anime: AnimeItem) => {
    searchAbortRef.current?.abort()
    skipNextSearchEffectRef.current = true
    setSelectedAnimeObj(anime)
    setSelectedAnimeId(anime.id)
    setQuery(getDisplayTitle(anime))
    setDropdownOpen(false)
  }, [])

  const handlePickById = useCallback((id: number, label?: string) => {
    searchAbortRef.current?.abort()
    skipNextSearchEffectRef.current = true
    setSelectedAnimeObj(null)
    setSelectedAnimeId(id)
    if (label) setQuery(label)
    setDropdownOpen(false)
  }, [])

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (searchResults.length > 0) {
      handlePickAnime(searchResults[0])
    }
  }

  const quickChips = useMemo(() => {
    const map = new Map<number, { id: number; label: string; anime?: AnimeItem }>()
    for (const preset of POPULAR_CAST_PICKS) {
      map.set(preset.id, preset)
    }
    for (const s of quickSuggestions.slice(0, 4)) {
      if (!map.has(s.id)) {
        map.set(s.id, { id: s.id, label: getDisplayTitle(s), anime: s })
      }
    }
    return Array.from(map.values()).slice(0, 8)
  }, [quickSuggestions])

  const tracks = musicTab === 'op' ? themes.openings : themes.endings
  const activeVa = activeCharacter?.voiceActor ?? null
  const activeVaRoles = activeVa
    ? vaRolesMap[activeVa.id] ?? activeVa.notableRoles
    : []
  const vaDialogRef = useRef<HTMLDialogElement>(null)

  const closeVaModal = useCallback(() => {
    const dialog = vaDialogRef.current
    if (dialog && dialog.open) {
      void closeTopLayerDialog(dialog)
    } else {
      setActiveCharacterId(null)
    }
  }, [])

  useLayoutEffect(() => {
    const dialog = vaDialogRef.current
    if (!dialog) return
    if (activeCharacter) {
      if (!dialog.open) {
        dialog.showModal()
      }
    } else if (dialog.open) {
      void closeTopLayerDialog(dialog)
    }
  }, [activeCharacter])

  useEffect(() => {
    const dialog = vaDialogRef.current
    if (!dialog) return

    const onClose = () => {
      dialog.returnValue = ''
      setActiveCharacterId(null)
    }
    const onCancel = (e: Event) => {
      e.preventDefault()
      void closeTopLayerDialog(dialog)
    }

    dialog.addEventListener('close', onClose)
    dialog.addEventListener('cancel', onCancel)
    const detach = attachDialogLightDismissFallback(dialog, () => {
      void closeTopLayerDialog(dialog)
    })

    return () => {
      dialog.removeEventListener('close', onClose)
      dialog.removeEventListener('cancel', onCancel)
      detach()
    }
  }, [])

  return (
    <div className="flex flex-col gap-5">
      {/* Anime Picker Search Bar */}
      <div className="bezel-outer">
        <div className="bezel-inner p-4 sm:p-5">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MicrophoneStage
                  size={17}
                  weight="light"
                  className="text-rose-400"
                  aria-hidden="true"
                />
                <h2 className="font-display text-base font-bold text-white">
                  Anime Seç — Ana Kadro, Seslendirmenler &amp; Opening / Ending
                </h2>
              </div>
              <span className="text-[11px] text-slate-400">
                Önce animeyi seç, ardından karakterin seslendirmenine tıkla
              </span>
            </div>

            <div ref={searchWrapRef} className="relative">
              <form onSubmit={handleFormSubmit} className="relative">
                <div className="relative flex items-center">
                  <MagnifyingGlass
                    size={16}
                    weight="light"
                    className="pointer-events-none absolute left-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={query}
                    onFocus={() => {
                      if (query.trim() && searchResults.length > 0) {
                        setDropdownOpen(true)
                      }
                    }}
                    onChange={(e) => {
                      setQuery(e.target.value)
                      setDropdownOpen(true)
                    }}
                    onKeyDown={(e) => {
                      if (isImeComposing(e)) return
                      if (e.key === 'Escape') setDropdownOpen(false)
                    }}
                    placeholder="Anime ara (ör. Attack on Titan, JJK, Frieren, CSM, DxD...)"
                    aria-label="Kadro ve müzikleri görmek için anime ara"
                    className="h-11 w-full rounded-xl border border-white/15 bg-[#0a0d19] pl-10 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-rose-400/70 focus:outline-none"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        searchAbortRef.current?.abort()
                        setQuery('')
                        setSearchResults([])
                        setDropdownOpen(false)
                      }}
                      aria-label="Aramayı temizle"
                      className="absolute right-2.5 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
                    >
                      <X size={14} weight="bold" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </form>

              {/* Search Dropdown Results */}
              {dropdownOpen && query.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-80 overflow-y-auto rounded-2xl border border-white/15 bg-[#0e1324]/98 p-2 shadow-[0_20px_50px_rgba(0,0,0,0.85)] backdrop-blur-xl">
                  {searching && searchResults.length === 0 ? (
                    <p className="px-3 py-4 text-center text-xs text-slate-400">
                      Animeler aranıyor...
                    </p>
                  ) : searchResults.length === 0 ? (
                    <p className="px-3 py-4 text-center text-xs text-slate-400">
                      Eşleşen anime bulunamadı. Farklı bir ad veya kısaltma dene.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {searchResults.map((anime) => {
                        const title = getDisplayTitle(anime)
                        return (
                          <li key={anime.id}>
                            <button
                              type="button"
                              onClick={() => handlePickAnime(anime)}
                              className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left fluid-transition hover:bg-rose-500/15"
                            >
                              <img
                                src={anime.coverImage}
                                alt={title}
                                className="h-11 w-8 shrink-0 rounded-md object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-white">
                                  {title}
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  {anime.seasonYear ?? '—'}
                                  {anime.averageScore ? ` • %${anime.averageScore}` : ''}
                                  {anime.studios[0] ? ` • ${anime.studios[0]}` : ''}
                                </p>
                              </div>
                              <span className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-[10px] font-semibold text-rose-200">
                                Seç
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

            {/* Quick Popular Picks */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-medium text-slate-400">
                Hızlı seç:
              </span>
              {quickChips.map((chip) => {
                const isSelected = selectedAnimeId === chip.id
                return (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      chip.anime
                        ? handlePickAnime(chip.anime)
                        : handlePickById(chip.id, chip.label)
                    }
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium fluid-transition ${
                      isSelected
                        ? 'border-rose-400/75 bg-rose-500/25 text-white'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {chip.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Empty prompt when no anime picked yet */}
      {!selectedAnimeId && (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-14 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-400/35 bg-rose-500/15 text-rose-300">
            <MicrophoneStage size={22} weight="light" aria-hidden="true" />
          </div>
          <h3 className="mt-3 font-display text-lg font-bold text-white">
            Hangi animenin kadrosuna ve müziklerine bakalım?
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-400">
            Yukarıdaki arama çubuğundan bir anime seç veya hızlı önerilerden birine tıkla.
            Yalnızca ana karakterler, tıklayınca açılan Japonca seslendirmen (seiyuu) bilgileri
            ve tüm Opening / Ending şarkıları anında yüklensin.
          </p>
        </div>
      )}

      {/* Compact fast skeleton only while AniList main cast (~250ms) loads */}
      {selectedAnimeId && loadingCast && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="h-72 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04] lg:col-span-7" />
          <div className="h-72 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04] lg:col-span-5" />
        </div>
      )}

      {/* Loaded Anime Cast (immediate) + Independent OP/ED Panel */}
      {selectedAnimeId && !loadingCast && castData && (
        <>
          {/* Selected Anime Compact Hero Strip */}
          <div className="bezel-outer">
            <div className="bezel-inner relative overflow-hidden p-4 sm:p-5">
              {castData.bannerImage && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-20"
                >
                  <img
                    src={castData.bannerImage}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#0e1222] via-[#0e1222]/85 to-[#0e1222]/70" />
                </div>
              )}

              <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <img
                    src={castData.coverImage}
                    alt={castData.title}
                    onError={(e) => {
                      e.currentTarget.src = getPosterPlaceholderSvg(castData.title)
                    }}
                    className="h-20 w-14 shrink-0 rounded-xl border border-white/15 object-cover shadow-lg"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {castData.averageScore && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                          <Star size={11} weight="fill" aria-hidden="true" />
                          %{castData.averageScore}
                        </span>
                      )}
                      {castData.studio && (
                        <span className="rounded-md border border-white/12 bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-slate-200">
                          {castData.studio}
                        </span>
                      )}
                      {castData.seasonYear && (
                        <span className="rounded-md border border-white/12 bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-slate-300">
                          {castData.seasonYear}
                        </span>
                      )}
                      {castData.episodes && (
                        <span className="rounded-md border border-white/12 bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-slate-300">
                          {castData.episodes} Bölüm
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 font-display text-xl font-extrabold text-white">
                      {castData.title}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {castData.characters.length} Karakter (Ana &amp; Sevilen Yan)
                      {!loadingThemes && (
                        <>
                          {' '}
                          • {themes.openings.length} Opening • {themes.endings.length} Ending
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      selectedAnimeObj
                        ? onOpenDetail(selectedAnimeObj)
                        : onSelectAnimeById(castData.animeId)
                    }
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white fluid-transition hover:bg-rose-500"
                  >
                    <Play size={13} weight="fill" aria-hidden="true" />
                    <span>Anime Detayı</span>
                  </button>
                  {selectedAnimeObj && (
                    <button
                      type="button"
                      onClick={() => onToggleMyList(selectedAnimeObj)}
                      className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold fluid-transition ${
                        myListIds.has(selectedAnimeObj.id)
                          ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                          : 'border-white/15 bg-white/[0.06] text-white hover:bg-white/12'
                      }`}
                    >
                      {myListIds.has(selectedAnimeObj.id) ? (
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
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            {/* LEFT: Main Characters (Strictly MAIN only) + Instant Seiyuu Reveal */}
            <div className="bezel-outer lg:col-span-7">
              <div className="bezel-inner flex h-full flex-col gap-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <h4 className="font-display text-base font-bold text-white">
                      Karakter Kadrosu ({castData.characters.length})
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Ana karakterler ve sevilen yan karakterler — seslendirmeni görmek için tıkla
                    </p>
                  </div>
                  <span className="rounded-full border border-rose-400/30 bg-rose-500/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-200">
                    Ana + Sevilen Yan
                  </span>
                </div>

                {castData.characters.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Bu yapım için ana karakter kaydı bulunamadı.
                  </p>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {castData.characters.map((char) => {
                      const isExpanded = activeCharacterId === char.id
                      return (
                        <div
                          key={char.id}
                          className={`flex items-center gap-3 rounded-xl border p-2.5 fluid-transition ${
                            isExpanded
                              ? 'border-rose-400/75 bg-rose-500/15 shadow-[0_0_20px_rgba(244,63,94,0.18)]'
                              : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
                          }`}
                        >
                          <img
                            src={char.image ?? getPosterPlaceholderSvg(char.name)}
                            alt={char.name}
                            loading="lazy"
                            className="h-16 w-12 shrink-0 rounded-lg border border-white/10 object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-xs font-bold text-white">
                                {char.name}
                              </p>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                                  char.role === 'SUPPORTING'
                                    ? 'bg-sky-500/18 text-sky-200'
                                    : 'bg-rose-500/20 text-rose-200'
                                }`}
                              >
                                {char.role === 'SUPPORTING' ? 'Yan' : 'Ana'}
                              </span>
                            </div>
                            {char.nativeName && (
                              <p className="truncate text-[10px] text-slate-400">
                                {char.nativeName}
                              </p>
                            )}
                            <button
                              type="button"
                              aria-haspopup="dialog"
                              onClick={() => setActiveCharacterId(char.id)}
                              className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-100 fluid-transition hover:border-violet-300/70 hover:bg-violet-500/28 hover:text-white"
                            >
                              <MicrophoneStage size={12} weight="light" aria-hidden="true" />
                              <span>Seslendirme</span>
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT: Opening & Ending Theme Songs (OP / ED — loads independently without blocking cast!) */}
            <div className="bezel-outer lg:col-span-5">
              <div className="bezel-inner flex h-full flex-col gap-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <MusicNotes
                      size={17}
                      weight="light"
                      className="text-sky-400"
                      aria-hidden="true"
                    />
                    <h4 className="font-display text-base font-bold text-white">
                      Opening &amp; Ending Müzikleri
                    </h4>
                  </div>

                  <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-0.5">
                    <button
                      type="button"
                      aria-pressed={musicTab === 'op'}
                      onClick={() => setMusicTab('op')}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold fluid-transition ${
                        musicTab === 'op'
                          ? 'bg-rose-500 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Opening ({loadingThemes ? '…' : themes.openings.length})
                    </button>
                    <button
                      type="button"
                      aria-pressed={musicTab === 'ed'}
                      onClick={() => setMusicTab('ed')}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold fluid-transition ${
                        musicTab === 'ed'
                          ? 'bg-sky-500 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Ending ({loadingThemes ? '…' : themes.endings.length})
                    </button>
                  </div>
                </div>

                {loadingThemes ? (
                  <div className="flex flex-col gap-2">
                    <div className="h-12 animate-pulse rounded-xl bg-white/[0.05]" />
                    <div className="h-12 animate-pulse rounded-xl bg-white/[0.05]" />
                  </div>
                ) : tracks.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-4 py-10 text-center">
                    <MusicNotes
                      size={24}
                      weight="light"
                      className="text-slate-500"
                      aria-hidden="true"
                    />
                    <p className="mt-2 text-xs font-medium text-slate-300">
                      Bu seri için {musicTab === 'op' ? 'Opening' : 'Ending'} şarkı listesi
                      henüz eklenmemiş.
                    </p>
                  </div>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {tracks.map((rawTrack, idx) => {
                      const parsed = parseThemeTrack(rawTrack)
                      const ytQuery = encodeURIComponent(
                        `${castData.title} ${parsed.title} ${parsed.artist ?? ''} ${musicTab === 'op' ? 'opening' : 'ending'}`.trim(),
                      )
                      const spotifyQuery = encodeURIComponent(
                        `${parsed.title} ${parsed.artist ?? castData.title}`.trim(),
                      )
                      return (
                        <li
                          key={`${musicTab}-${idx}-${rawTrack}`}
                          className="flex flex-wrap items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 fluid-transition hover:border-sky-400/40 hover:bg-white/[0.06] sm:flex-nowrap sm:gap-3"
                        >
                          <span
                            className={`flex h-8 w-11 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-extrabold ${
                              musicTab === 'op'
                                ? 'border border-rose-400/35 bg-rose-500/15 text-rose-200'
                                : 'border border-sky-400/35 bg-sky-500/15 text-sky-200'
                            }`}
                          >
                            {musicTab === 'op' ? `OP${idx + 1}` : `ED${idx + 1}`}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-white">
                              {parsed.title}
                            </p>
                            {parsed.artist && (
                              <p className="truncate text-[11px] text-slate-400">
                                {parsed.artist}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <a
                              href={`https://www.youtube.com/results?search_query=${ytQuery}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`${parsed.title} şarkısını YouTube'da dinle`}
                              title="YouTube'da Dinle"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 text-[11px] font-semibold text-slate-200 fluid-transition hover:border-rose-400/55 hover:bg-rose-500/20 hover:text-white"
                            >
                              <span>YouTube</span>
                              <ArrowSquareOut size={11} weight="light" aria-hidden="true" />
                            </a>
                            <a
                              href={`https://open.spotify.com/search/${spotifyQuery}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`${parsed.title} şarkısını Spotify'da dinle`}
                              title="Spotify'da Dinle"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 text-[11px] font-semibold text-slate-200 fluid-transition hover:border-emerald-400/55 hover:bg-emerald-500/18 hover:text-emerald-100"
                            >
                              <span>Spotify</span>
                              <ArrowSquareOut size={11} weight="light" aria-hidden="true" />
                            </a>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </>
      )}
      {/* Dedicated Centered Voice Actor Modal (Always visible, never hidden below scroll!) */}
      <dialog
        ref={vaDialogRef}
        className="anime-dialog"
        style={{ maxWidth: 'min(680px, calc(100vw - 1.5rem))' }}
        aria-label="Seslendirmen profili"
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        {activeCharacter && (
          <div className="overflow-hidden rounded-2xl border border-violet-400/30 bg-[#0d1120] p-5 shadow-[0_28px_80px_rgba(0,0,0,0.9)] sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-2.5">
                <img
                  src={activeCharacter.image ?? getPosterPlaceholderSvg(activeCharacter.name)}
                  alt=""
                  className="h-9 w-9 shrink-0 rounded-full border border-white/15 object-cover"
                />
                <div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-violet-300">
                    <MicrophoneStage size={11} weight="fill" aria-hidden="true" />
                    Japonca Seslendirmen (Seiyuu)
                  </span>
                  <p className="text-xs font-bold text-white">
                    {activeCharacter.name}
                    {castData?.title ? ` • ${castData.title}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                autoFocus
                onClick={closeVaModal}
                aria-label="Seslendirmen penceresini kapat"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-slate-300 fluid-transition hover:bg-white/15 hover:text-white"
              >
                <X size={15} weight="bold" aria-hidden="true" />
              </button>
            </div>

            {activeVa ? (
              <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start">
                <img
                  src={activeVa.image ?? getPosterPlaceholderSvg(activeVa.name)}
                  alt={activeVa.name}
                  className="h-32 w-24 shrink-0 rounded-xl border border-violet-300/35 bg-slate-900 object-cover shadow-[0_14px_34px_rgba(0,0,0,0.65)]"
                />
                <div className="min-w-0 flex-1">
                  <h4 className="font-display text-xl font-extrabold text-white">
                    {activeVa.name}
                  </h4>
                  {activeVa.nativeName && (
                    <p className="mt-0.5 text-xs text-slate-400">{activeVa.nativeName}</p>
                  )}

                  <div className="mt-4">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Diğer Ünlü Rolleri (Tıkla &amp; İncele)
                    </p>
                    {loadingVaRolesId === activeVa.id && activeVaRoles.length === 0 ? (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="h-14 animate-pulse rounded-xl bg-white/[0.06]" />
                        <div className="h-14 animate-pulse rounded-xl bg-white/[0.06]" />
                        <div className="h-14 animate-pulse rounded-xl bg-white/[0.06]" />
                        <div className="h-14 animate-pulse rounded-xl bg-white/[0.06]" />
                      </div>
                    ) : activeVaRoles.length > 0 ? (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {activeVaRoles.slice(0, 6).map((role) => (
                          <button
                            key={`${role.animeId}_${role.characterName}`}
                            type="button"
                            onClick={() => {
                              closeVaModal()
                              handlePickById(role.animeId, role.animeTitle)
                            }}
                            className="group flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-2 text-left fluid-transition hover:border-violet-400/50 hover:bg-white/[0.07]"
                          >
                            {role.animeCover && (
                              <img
                                src={role.animeCover}
                                alt=""
                                width={34}
                                height={48}
                                loading="lazy"
                                className="h-12 w-8.5 shrink-0 rounded-md object-cover"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-white group-hover:text-violet-200">
                                {role.characterName || role.animeTitle}
                              </p>
                              {role.characterName && (
                                <p className="mt-0.5 truncate text-[10.5px] text-slate-400">
                                  {role.animeTitle}
                                </p>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">
                        Diğer rol bilgisi bulunamadı.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-xs text-slate-300">
                Bu karakter için kayıtlı Japonca seslendirmen bilgisi bulunamadı.
              </p>
            )}
          </div>
        )}
      </dialog>
    </div>
  )
})
