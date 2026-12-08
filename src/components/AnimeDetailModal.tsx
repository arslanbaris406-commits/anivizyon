import {
  ArrowSquareOut,
  Check,
  Clock,
  MicrophoneStage,
  Play,
  Plus,
  Star,
  Trash,
  WarningCircle,
  X,
} from './icons'
import {
  startTransition,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import {
  VIBE_TAGS,
  buildTurkishSummary,
  getDisplayTitle,
  getPosterPlaceholderSvg,
  translateFormat,
  translateGenre,
  translateSeason,
  translateStatus,
} from '../data/turkishTaxonomy'
import { useCountdown } from '../hooks/useCountdown'
import {
  analyzeLogicalSeasons,
  fetchModalHydratedBundle,
  getCachedModalHydratedBundle,
  getCanonicalFranchise,
  getKnownAnimeById,
  type ModalHydratedBundle,
} from '../services/anilist'
import { getCachedTurkishSynopsis } from '../services/translateTr'
import type {
  AnimeItem,
  CommunityComment,
  FranchiseRelation,
  VibeTagId,
} from '../types/anime'
import {
  attachDialogLightDismissFallback,
  closeTopLayerDialog,
  formatAiringDateIstanbul,
  isImeComposing,
} from '../utils/webPlatform'

interface AnimeDetailModalProps {
  anime: AnimeItem | null
  voterToken: string
  defaultAuthorName?: string
  isInMyList: boolean
  toastMsg: string | null
  comments: CommunityComment[]
  vibeCounts: Record<number, Partial<Record<VibeTagId, number>>>
  userVibeVotes: Record<number, Partial<Record<VibeTagId, boolean>>>
  onClose: () => void
  onSelectAnimeId: (id: number, preview?: AnimeItem) => void
  onOpenCastTab: (animeId: number) => void
  onOpenStudioTab: (studioName: string) => void
  onToggleMyList: (anime: AnimeItem) => void
  onAddComment: (
    animeId: number,
    author: string,
    text: string,
    vibe: VibeTagId,
    isSpoiler?: boolean,
  ) => void
  onDeleteComment: (commentId: string) => void
  onToggleVibeVote: (animeId: number, vibe: VibeTagId) => void
}

type ModalTabId = 'overview' | 'similar' | 'community'

function formatCompactCount(num: number): string {
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace('.', ',')} Mn`
  }
  if (num >= 1_000) {
    return `${Math.round(num / 1_000).toLocaleString('tr-TR')} B`
  }
  return num.toLocaleString('tr-TR')
}

export function AnimeDetailModal({
  anime,
  voterToken,
  defaultAuthorName,
  isInMyList,
  toastMsg,
  comments,
  vibeCounts,
  userVibeVotes,
  onClose,
  onSelectAnimeId,
  onOpenCastTab,
  onOpenStudioTab,
  onToggleMyList,
  onAddComment,
  onDeleteComment,
  onToggleVibeVote,
}: AnimeDetailModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const lastSubmitRef = useRef<{ text: string; at: number } | null>(null)
  const headingId = useId()

  const [activeTab, setActiveTab] = useState<ModalTabId>('overview')
  const [hydratedState, setHydratedState] = useState<{
    id: number
    bundle: ModalHydratedBundle
  } | null>(null)
  const [loadedBannerUrl, setLoadedBannerUrl] = useState<string | null>(null)
  const [trailerAnimeId, setTrailerAnimeId] = useState<number | null>(null)
  const [authorDraft, setAuthorDraft] = useState<string | null>(null)
  const [commentText, setCommentText] = useState('')
  const [selectedVibe, setSelectedVibe] = useState<VibeTagId>('hikaye')
  const [isSpoiler, setIsSpoiler] = useState(false)
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({})

  const effectiveAuthorName = authorDraft ?? defaultAuthorName ?? ''

  const cachedBundle = anime ? getCachedModalHydratedBundle(anime.id) : null
  const activeBundle =
    cachedBundle ??
    (anime && hydratedState?.id === anime.id ? hydratedState.bundle : null)

  // Always render immediately from `anime` (instant 0ms open); seamlessly enrich synopsis & recommendations
  const displayAnime = activeBundle?.anime ?? anime
  const showTrailer = Boolean(anime && trailerAnimeId === anime.id)
  const countdown = useCountdown(displayAnime?.nextAiringEpisode?.airingAt)

  useEffect(() => {
    if (!anime) return
    let active = true
    if (getCachedModalHydratedBundle(anime.id)) {
      return () => {
        active = false
      }
    }

    void fetchModalHydratedBundle(anime.id, anime).then((bundle) => {
      if (!active || !bundle) return
      startTransition(() => {
        setHydratedState({ id: anime.id, bundle })
      })
    })

    return () => {
      active = false
    }
  }, [anime])

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (anime) {
      if (!dialog.open) {
        dialog.showModal()
      }
    } else if (dialog.open) {
      void closeTopLayerDialog(dialog)
    }
  }, [anime])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    const handleClose = () => {
      dialog.returnValue = ''
      setActiveTab('overview')
      setTrailerAnimeId(null)
      onClose()
    }

    const handleCancel = (event: Event) => {
      event.preventDefault()
      void closeTopLayerDialog(dialog)
    }

    dialog.addEventListener('close', handleClose)
    dialog.addEventListener('cancel', handleCancel)
    const detachFallback = attachDialogLightDismissFallback(dialog, () => {
      void closeTopLayerDialog(dialog)
    })

    return () => {
      dialog.removeEventListener('close', handleClose)
      dialog.removeEventListener('cancel', handleCancel)
      detachFallback()
    }
  }, [onClose])

  // Only show verified full canonical franchise — NEVER show incomplete 1-hop card relations (like AoT "2 Sezon")!
  const resolvedFranchise = useMemo(() => {
    if (!displayAnime) return null
    const canonical = getCanonicalFranchise(displayAnime.id)
    if (canonical && canonical.seasons.length > 0) return canonical
    if (activeBundle) return activeBundle.franchise
    if (displayAnime.franchise && displayAnime.franchise.seasons.length > 0) {
      return displayAnime.franchise
    }
    return null
  }, [activeBundle, displayAnime])

  const activeSeasons = useMemo(
    () => resolvedFranchise?.seasons ?? [],
    [resolvedFranchise],
  )
  const activeFollowUps = useMemo(
    () => resolvedFranchise?.followUps ?? [],
    [resolvedFranchise],
  )

  const seasonAnalysis = useMemo(
    () => analyzeLogicalSeasons(activeSeasons),
    [activeSeasons],
  )

  // Real translated synopsis when ready (zero synthetic summary flash during calm season switch)
  const resolvedTurkishBody = displayAnime
    ? (activeBundle?.turkishSynopsis ?? getCachedTurkishSynopsis(displayAnime.id) ?? null)
    : null
  const isSynopsisPending = Boolean(displayAnime && !resolvedTurkishBody && !activeBundle)
  const turkishBody = displayAnime
    ? (resolvedTurkishBody ?? buildTurkishSummary(displayAnime))
    : ''

  const switchToAnimeId = (id: number, seasonSeed?: FranchiseRelation) => {
    setActiveTab('overview')
    setTrailerAnimeId(null)
    if (seasonSeed && displayAnime) {
      const known = getKnownAnimeById(id)
      const preview: AnimeItem = known
        ? { ...known, franchise: resolvedFranchise ?? known.franchise }
        : {
            ...displayAnime,
            id: seasonSeed.id,
            idMal: seasonSeed.idMal ?? null,
            title: {
              romaji: seasonSeed.title,
              english: seasonSeed.title,
              native: null,
            },
            description: '',
            coverImage: seasonSeed.coverImage || displayAnime.coverImage,
            averageScore: seasonSeed.averageScore ?? displayAnime.averageScore,
            popularity: seasonSeed.popularity || displayAnime.popularity,
            episodes: seasonSeed.episodes,
            format: seasonSeed.format ?? displayAnime.format,
            seasonYear: seasonSeed.seasonYear,
            nextAiringEpisode: null,
            trailerId: null,
            trailerSite: null,
            franchise: resolvedFranchise ?? undefined,
          }
      onSelectAnimeId(id, preview)
      return
    }
    onSelectAnimeId(id)
  }

  const requestClose = () => {
    const dialog = dialogRef.current
    if (!dialog) return
    void closeTopLayerDialog(dialog)
  }

  const handleCommentSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!displayAnime) return
    const cleanText = commentText.trim()
    if (!cleanText) return

    const now = Date.now()
    if (
      lastSubmitRef.current &&
      lastSubmitRef.current.text === cleanText &&
      now - lastSubmitRef.current.at < 5000
    ) {
      return
    }
    lastSubmitRef.current = { text: cleanText, at: now }
    onAddComment(
      displayAnime.id,
      effectiveAuthorName.trim() || 'Misafir İzleyici',
      cleanText,
      selectedVibe,
      isSpoiler,
    )
    setCommentText('')
    setIsSpoiler(false)
  }

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (isImeComposing(event)) return
      formRef.current?.requestSubmit()
    }
  }

  const animeComments = displayAnime
    ? comments.filter((c) => c.animeId === displayAnime.id)
    : []
  const animeVibes = displayAnime ? vibeCounts[displayAnime.id] ?? {} : {}
  const myAnimeVibeVotes = displayAnime ? userVibeVotes[displayAnime.id] ?? {} : {}

  const bannerUrl = displayAnime?.bannerImage ?? null
  const coverUrl = displayAnime?.coverImage ?? null
  const isBannerReady = Boolean(bannerUrl && loadedBannerUrl === bannerUrl)
  const seasonLabel = displayAnime
    ? translateSeason(displayAnime.season, displayAnime.seasonYear)
    : null
  const safeExternalLinks = displayAnime
    ? displayAnime.externalLinks.filter((link) => /^https:\/\//i.test(link.url)).slice(0, 4)
    : []
  const hasTrailer = Boolean(
    displayAnime?.trailerSite === 'youtube' &&
      displayAnime.trailerId &&
      /^[A-Za-z0-9_-]{6,20}$/.test(displayAnime.trailerId),
  )

  return (
    <dialog
      ref={dialogRef}
      className="anime-dialog"
      aria-labelledby={headingId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {displayAnime && (
        <div className="flex max-h-[89dvh] flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#0b0e18] shadow-[0_24px_64px_rgba(0,0,0,0.88)] md:h-[536px]">
          {/* Generous Cinematic Ambient Top Banner Transition */}
          <div className="relative h-24 w-full shrink-0 overflow-hidden bg-[#101423] sm:h-32">
            {coverUrl && (
              <img
                src={coverUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full scale-110 object-cover object-center opacity-50 blur-xl"
              />
            )}
            {bannerUrl && (
              <img
                key={bannerUrl}
                src={bannerUrl}
                alt=""
                decoding="async"
                onLoad={() => setLoadedBannerUrl(bannerUrl)}
                className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-250 ${
                  isBannerReady ? 'opacity-72' : 'opacity-0'
                }`}
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-px -bottom-1 top-0 bg-gradient-to-t from-[#0b0e18] from-8% via-[#0b0e18]/50 to-black/15"
            />

            {displayAnime.nextAiringEpisode && (
              <div className="absolute bottom-3 left-5 hidden items-center gap-1.5 rounded-full border border-rose-400/35 bg-black/70 px-3.5 py-1 text-[11px] font-semibold text-rose-100 sm:inline-flex">
                <Clock size={12} weight="light" className="text-rose-400" aria-hidden="true" />
                <span>
                  {displayAnime.nextAiringEpisode.episode}. Bölüm •{' '}
                  <strong className="text-white">{countdown ?? 'Yakında'}</strong>
                </span>
                <span className="text-slate-400">
                  ({formatAiringDateIstanbul(displayAnime.nextAiringEpisode.airingAt)})
                </span>
              </div>
            )}

            <button
              type="button"
              autoFocus
              onClick={requestClose}
              aria-label="Detay penceresini kapat"
              className="absolute right-4 top-3.5 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-black/65 text-white fluid-transition hover:bg-white/20 active:scale-95"
            >
              <X size={16} weight="bold" aria-hidden="true" />
            </button>
          </div>

          {/* Spacious Single-Screen 2-Column Editorial Layout (Airy, Uncramped, Zero Outer Scroll) */}
          <div className="grid flex-1 gap-5 overflow-y-auto px-5 pb-6 pt-3 sm:gap-7 sm:px-7 sm:pb-7 sm:pt-4 md:grid-cols-[220px_1fr] md:overflow-hidden">
            {/* LEFT RAIL: Poster + Stacked Action Buttons */}
            <div className="flex items-start gap-4 md:flex-col md:gap-0">
              <img
                src={coverUrl || getPosterPlaceholderSvg(getDisplayTitle(displayAnime))}
                alt={`${getDisplayTitle(displayAnime)} kapak`}
                onError={(e) => {
                  const img = e.currentTarget
                  if (!img.dataset.proxied && coverUrl && /^https?:\/\//.test(coverUrl)) {
                    img.dataset.proxied = '1'
                    img.src = `/api/img-proxy?url=${encodeURIComponent(coverUrl)}`
                  } else {
                    img.src = getPosterPlaceholderSvg(getDisplayTitle(displayAnime))
                  }
                }}
                className="relative z-10 aspect-[2/3] w-24 shrink-0 rounded-xl border border-white/15 bg-slate-900 object-cover shadow-[0_18px_42px_rgba(0,0,0,0.82)] md:-mt-20 md:w-full"
              />

              <div className="flex min-w-0 flex-1 flex-col gap-2.5 md:mt-3.5 md:w-full">
                {/* Mobile title visible only on <md */}
                <h1 className="font-display line-clamp-2 text-lg font-extrabold leading-tight text-white md:hidden">
                  {getDisplayTitle(displayAnime)}
                </h1>

                <button
                  type="button"
                  onClick={() => onToggleMyList(displayAnime)}
                  className={`inline-flex h-9.5 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold fluid-transition active:scale-[0.98] ${
                    isInMyList
                      ? 'border border-emerald-400/45 bg-emerald-500/18 text-emerald-100 hover:bg-emerald-500/25'
                      : 'bg-rose-600 text-white hover:bg-rose-500'
                  }`}
                >
                  {isInMyList ? (
                    <Check size={14} weight="bold" aria-hidden="true" />
                  ) : (
                    <Plus size={14} weight="bold" aria-hidden="true" />
                  )}
                  <span>{isInMyList ? 'Listemde' : 'Listeme Ekle'}</span>
                </button>

                <div className={`grid gap-2 ${hasTrailer ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {hasTrailer && (
                    <button
                      type="button"
                      onClick={() =>
                        setTrailerAnimeId((prev) =>
                          prev === displayAnime.id ? null : displayAnime.id,
                        )
                      }
                      className={`inline-flex h-8.5 cursor-pointer items-center justify-center gap-1 rounded-xl border px-2.5 text-[11px] font-semibold fluid-transition active:scale-[0.98] ${
                        showTrailer
                          ? 'border-rose-400/65 bg-rose-500/20 text-white'
                          : 'border-white/12 bg-white/[0.04] text-slate-200 hover:bg-white/[0.09] hover:text-white'
                      }`}
                    >
                      <Play size={12} weight="fill" aria-hidden="true" />
                      <span>{showTrailer ? 'Kapat' : 'Fragman'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenCastTab(displayAnime.id)}
                    className="inline-flex h-8.5 cursor-pointer items-center justify-center gap-1 rounded-xl border border-white/12 bg-white/[0.04] px-2.5 text-[11px] font-semibold text-slate-200 fluid-transition hover:bg-white/[0.09] hover:text-white active:scale-[0.98]"
                  >
                    <MicrophoneStage size={13} weight="light" aria-hidden="true" />
                    <span>Kadro &amp; OST</span>
                  </button>
                </div>

                {displayAnime.popularity > 0 && (
                  <p className="hidden text-center text-[11px] text-slate-400 md:block">
                    {formatCompactCount(displayAnime.popularity)} AniList üyesi
                  </p>
                )}
              </div>
            </div>

            {/* RIGHT MAIN COLUMN: Stable Instant Header + 3 Fixed Tabs + Compact Body */}
            <div className="flex min-w-0 flex-col">
              {/* Desktop Title */}
              <h1
                id={headingId}
                className="hidden font-display line-clamp-2 text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-[27px] md:block"
              >
                {getDisplayTitle(displayAnime)}
              </h1>

              {/* 100% Instant, Stable Key Facts Row (Never jumps or waits for slow external APIs) */}
              <div className="mt-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300 md:mt-1.5">
                {displayAnime.averageScore && (
                  <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                    <Star size={12} weight="fill" aria-hidden="true" />
                    %{displayAnime.averageScore}
                  </span>
                )}

                <span className="text-slate-600">•</span>
                <span>
                  {translateFormat(displayAnime.format)}
                  {displayAnime.episodes ? ` • ${displayAnime.episodes} Böl` : ''}
                </span>

                {displayAnime.duration && (
                  <>
                    <span className="text-slate-600">•</span>
                    <span>{displayAnime.duration} dk</span>
                  </>
                )}

                {(seasonLabel || displayAnime.seasonYear) && (
                  <>
                    <span className="text-slate-600">•</span>
                    <span>{seasonLabel ?? displayAnime.seasonYear}</span>
                  </>
                )}

                <span className="text-slate-600">•</span>
                <span>{translateStatus(displayAnime.status)}</span>
              </div>

              {/* Studio + Clean Genre Chips on One Compact Row */}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {displayAnime.studios.slice(0, 1).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onOpenStudioTab(st)}
                    className="cursor-pointer rounded-md border border-rose-400/30 bg-rose-500/12 px-2 py-0.5 text-[11px] font-semibold text-rose-200 fluid-transition hover:border-rose-400/60 hover:bg-rose-500/20"
                  >
                    {st}
                  </button>
                ))}
                {displayAnime.genres.slice(0, 4).map((genre) => (
                  <span
                    key={genre}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                      genre === 'Ecchi'
                        ? 'border-rose-500/35 bg-rose-500/12 text-rose-200'
                        : 'border-white/10 bg-white/[0.04] text-slate-200'
                    }`}
                  >
                    {translateGenre(genre)}
                  </span>
                ))}
              </div>

              {/* Stable 3-Tab Underline Bar (Always 3 Tabs — Zero Pop-In!) */}
              <div
                role="tablist"
                aria-label="Anime detay sekmeleri"
                className="hub-tablist mt-3.5 flex items-center gap-5 border-b border-white/10"
              >
                {(
                  [
                    { id: 'overview' as const, label: 'Genel Bakış' },
                    { id: 'similar' as const, label: 'Benzerleri' },
                    {
                      id: 'community' as const,
                      label: `Topluluk${animeComments.length > 0 ? ` (${animeComments.length})` : ''}`,
                    },
                  ]
                ).map((tab) => {
                  const isSelected = activeTab === tab.id && !showTrailer
                  return (
                    <button
                      key={tab.id}
                      id={`modal-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      tabIndex={isSelected ? 0 : -1}
                      onClick={() => {
                        setTrailerAnimeId(null)
                        setActiveTab(tab.id)
                      }}
                      className={`hub-tab relative cursor-pointer pb-2 text-xs font-semibold fluid-transition sm:text-[13px] ${
                        isSelected
                          ? 'text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>

              {/* FIXED-HEIGHT SINGLE-SCREEN CONTENT ZONE (Locked height so switching seasons never jumps!) */}
              <div className="mt-3.5 flex min-h-0 flex-1 flex-col">
                {showTrailer && hasTrailer && displayAnime.trailerId ? (
                  <div className="panel-animate flex flex-col gap-2">
                    <div className="overflow-hidden rounded-xl border border-white/12 bg-black">
                      <iframe
                        title={`${getDisplayTitle(displayAnime)} resmi fragman`}
                        src={`https://www.youtube-nocookie.com/embed/${displayAnime.trailerId}`}
                        className="aspect-video max-h-[290px] w-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  </div>
                ) : activeTab === 'overview' ? (
                  <div
                    role="tabpanel"
                    aria-labelledby="modal-tab-overview"
                    className="flex flex-col gap-3.5"
                  >
                    {/* Concise Editorial Turkish Synopsis with Snug Fixed Slot (Zero Gap, Zero Jump) */}
                    <div className="h-[106px] overflow-hidden">
                      <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Hikaye Özeti
                      </h2>
                      <p
                        className={`line-clamp-4 text-[13.5px] leading-relaxed text-slate-200 transition-opacity duration-200 ${
                          isSynopsisPending ? 'opacity-55' : 'opacity-100'
                        }`}
                      >
                        {turkishBody}
                      </p>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      {/* Verified Canonical Main Seasons Strip (Pinned cleanly at bottom of Overview) */}
                      {activeSeasons.length > 1 && (
                        <div className="border-t border-white/8 pt-3">
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              Ana Seri • {seasonAnalysis.logicalCount} Sezon
                            </h2>
                            {activeFollowUps.length > 0 && (
                              <span className="text-[10.5px] text-slate-500">
                                +{activeFollowUps.length} film / özel
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {activeSeasons.slice(0, 8).map((seasonEntry) => {
                              const isCurrent = seasonEntry.id === displayAnime.id
                              const shortLabel =
                                seasonAnalysis.labels.get(seasonEntry.id) ?? 'S1'
                              const epLabel = seasonEntry.episodes
                                ? `${seasonEntry.episodes}B`
                                : 'Sürüyor'
                              return (
                                <button
                                  key={seasonEntry.id}
                                  type="button"
                                  aria-pressed={isCurrent}
                                  title={seasonEntry.title}
                                  onClick={() => switchToAnimeId(seasonEntry.id, seasonEntry)}
                                  className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold fluid-transition active:scale-[0.98] ${
                                    isCurrent
                                      ? 'border-rose-500 bg-rose-600 text-white'
                                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:bg-white/[0.08] hover:text-white'
                                  }`}
                                >
                                  <span>{shortLabel}</span>
                                  <span className="opacity-45">•</span>
                                  <span className="font-normal opacity-85">{epLabel}</span>
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {/* Compact Official Platforms Row */}
                      {safeExternalLinks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 border-t border-white/8 pt-2.5">
                          <span className="text-[11px] font-medium text-slate-500">
                            Platformlar:
                          </span>
                          {safeExternalLinks.map((link) => (
                            <a
                              key={link.url}
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[11px] font-medium text-slate-200 fluid-transition hover:border-white/25 hover:text-white"
                            >
                              <span>{link.site}</span>
                              <ArrowSquareOut size={10} weight="light" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : activeTab === 'similar' ? (
                  <div
                    role="tabpanel"
                    aria-labelledby="modal-tab-similar"
                    className="panel-animate"
                  >
                    {displayAnime.recommendations.length === 0 ? (
                      !activeBundle ? (
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                          {Array.from({ length: 6 }).map((_, idx) => (
                            <div
                              key={idx}
                              className="h-[74px] animate-pulse rounded-xl border border-white/8 bg-white/[0.03]"
                            />
                          ))}
                        </div>
                      ) : (
                        <p className="py-8 text-center text-xs text-slate-400">
                          Bu yapım için henüz benzer öneri listelenmemiş.
                        </p>
                      )
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                        {displayAnime.recommendations.slice(0, 6).map((rec) => (
                          <button
                            key={rec.id}
                            type="button"
                            onClick={() => switchToAnimeId(rec.id)}
                            className="group flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/8 bg-white/[0.025] p-2 text-left fluid-transition hover:border-white/20 hover:bg-white/[0.06]"
                          >
                            <img
                              src={rec.coverImage || getPosterPlaceholderSvg(rec.title)}
                              alt=""
                              width={40}
                              height={56}
                              loading="lazy"
                              decoding="async"
                              className="h-14 w-10 shrink-0 rounded-lg object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="line-clamp-2 text-[11.5px] font-semibold text-slate-100 group-hover:text-white">
                                {rec.title}
                              </p>
                              {rec.score && (
                                <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-amber-300">
                                  <Star size={10} weight="fill" aria-hidden="true" />%{rec.score}
                                </span>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    role="tabpanel"
                    aria-labelledby="modal-tab-community"
                    className="panel-animate grid gap-4 sm:grid-cols-[1.05fr_0.95fr]"
                  >
                    {/* Left: Compact Vibe + Composer */}
                    <div className="flex flex-col gap-2.5">
                      <div className="flex flex-wrap gap-1">
                        {(Object.keys(VIBE_TAGS) as VibeTagId[]).map((vibeKey) => {
                          const count = animeVibes[vibeKey] ?? 0
                          const voted = Boolean(myAnimeVibeVotes[vibeKey])
                          return (
                            <button
                              key={vibeKey}
                              type="button"
                              aria-pressed={voted}
                              onClick={() => onToggleVibeVote(displayAnime.id, vibeKey)}
                              className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-medium fluid-transition ${
                                voted
                                  ? 'border-rose-500/70 bg-rose-600/25 text-white'
                                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                              }`}
                              title={VIBE_TAGS[vibeKey].hint}
                            >
                              <span>{VIBE_TAGS[vibeKey].label}</span>
                              {count > 0 && (
                                <span className="text-[10px] font-bold opacity-75">{count}</span>
                              )}
                            </button>
                          )
                        })}
                      </div>

                      <form
                        ref={formRef}
                        onSubmit={handleCommentSubmit}
                        className="flex flex-col gap-2 rounded-xl border border-white/8 bg-white/[0.025] p-3"
                      >
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            maxLength={28}
                            value={effectiveAuthorName}
                            onChange={(e) => setAuthorDraft(e.target.value)}
                            placeholder="Adın"
                            aria-label="Adın"
                            className="h-8 rounded-lg border border-white/10 bg-black/30 px-2.5 text-xs text-white placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                          />
                          <select
                            value={selectedVibe}
                            onChange={(e) => setSelectedVibe(e.target.value as VibeTagId)}
                            aria-label="Yorum etiketi"
                            className="h-8 rounded-lg border border-white/10 bg-[#0d111e] px-2 text-xs text-slate-200 focus:border-rose-400 focus:outline-none"
                          >
                            {(Object.keys(VIBE_TAGS) as VibeTagId[]).map((key) => (
                              <option key={key} value={key}>
                                {VIBE_TAGS[key].label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <textarea
                          rows={2}
                          maxLength={320}
                          required
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          onKeyDown={handleTextareaKeyDown}
                          placeholder="Kısa bir yorum yaz..."
                          aria-label="Yorumun"
                          className="w-full resize-none rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                        />

                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-400 hover:text-slate-200">
                            <input
                              type="checkbox"
                              checked={isSpoiler}
                              onChange={(e) => setIsSpoiler(e.target.checked)}
                              className="h-3.5 w-3.5 rounded accent-amber-400"
                            />
                            <span>Spoiler</span>
                          </label>

                          <button
                            type="submit"
                            className="inline-flex h-7 cursor-pointer items-center rounded-lg bg-rose-600 px-3 text-[11px] font-semibold text-white fluid-transition hover:bg-rose-500"
                          >
                            Gönder
                          </button>
                        </div>
                      </form>
                    </div>

                    {/* Right: Contained Recent Comments List */}
                    <div className="custom-scroller max-h-[245px] overflow-y-auto pr-1">
                      {animeComments.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-white/10 px-3 py-8 text-center text-xs text-slate-500">
                          Henüz yorum yok. İlk yorumu sen yaz!
                        </p>
                      ) : (
                        <div className="flex flex-col divide-y divide-white/8">
                          {animeComments.map((comment) => {
                            const isMine =
                              Boolean(comment.isMine) ||
                              (Boolean(comment.authorToken) &&
                                comment.authorToken === voterToken)
                            const isHiddenSpoiler =
                              Boolean(comment.isSpoiler) && !revealedSpoilers[comment.id]

                            return (
                              <div key={comment.id} className="py-2 first:pt-0">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex min-w-0 items-center gap-1.5 text-[11px]">
                                    <span className="truncate font-semibold text-white">
                                      {comment.author}
                                    </span>
                                    <span className="shrink-0 text-[10px] text-rose-300">
                                      {VIBE_TAGS[comment.vibe].label}
                                    </span>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <span className="text-[10px] text-slate-500">
                                      {comment.createdAt}
                                    </span>
                                    {isMine && (
                                      <button
                                        type="button"
                                        onClick={() => onDeleteComment(comment.id)}
                                        aria-label="Yorumu sil"
                                        className="cursor-pointer text-slate-500 fluid-transition hover:text-rose-400"
                                      >
                                        <Trash size={12} weight="light" aria-hidden="true" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {isHiddenSpoiler ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedSpoilers((prev) => ({
                                        ...prev,
                                        [comment.id]: true,
                                      }))
                                    }
                                    className="mt-1 inline-flex cursor-pointer items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-1 text-[10.5px] font-medium text-amber-200 hover:bg-amber-500/20"
                                  >
                                    <WarningCircle size={12} weight="fill" aria-hidden="true" />
                                    <span>Spoiler — Görmek için tıkla</span>
                                  </button>
                                ) : (
                                  <p className="mt-1 text-[11.5px] leading-relaxed text-slate-300">
                                    {comment.text}
                                  </p>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="toast-enter fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-[#0e1424]/95 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_14px_36px_rgba(0,0,0,0.65)] backdrop-blur-md"
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
            <Check size={12} weight="bold" aria-hidden="true" />
          </span>
          <span>{toastMsg}</span>
        </div>
      )}
    </dialog>
  )
}

export default AnimeDetailModal
