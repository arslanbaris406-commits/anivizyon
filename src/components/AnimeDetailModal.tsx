import {
  ArrowSquareOut,
  CaretDown,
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
  extractInstantFranchiseFromItem,
  fetchModalHydratedBundle,
  getCachedModalHydratedBundle,
  type ModalHydratedBundle,
} from '../services/anilist'
import type {
  AnimeItem,
  CommunityComment,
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
  onSelectAnimeId: (id: number) => void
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
  const scrollBodyRef = useRef<HTMLDivElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const lastSubmitRef = useRef<{ text: string; at: number } | null>(null)
  const headingId = useId()

  const [activeTab, setActiveTab] = useState<ModalTabId>('overview')
  const [hydratedState, setHydratedState] = useState<{
    id: number
    bundle: ModalHydratedBundle
  } | null>(null)
  const [extrasOpen, setExtrasOpen] = useState(false)
  const [loadedBannerUrl, setLoadedBannerUrl] = useState<string | null>(null)
  const [trailerAnimeId, setTrailerAnimeId] = useState<number | null>(null)
  const [authorName, setAuthorName] = useState(defaultAuthorName ?? '')

  useEffect(() => {
    if (defaultAuthorName && !authorName) {
      setAuthorName(defaultAuthorName)
    }
  }, [defaultAuthorName, authorName])
  const [commentText, setCommentText] = useState('')
  const [selectedVibe, setSelectedVibe] = useState<VibeTagId>('hikaye')
  const [isSpoiler, setIsSpoiler] = useState(false)
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({})

  const cachedBundle = anime ? getCachedModalHydratedBundle(anime.id) : null
  const activeBundle =
    cachedBundle ??
    (anime && hydratedState?.id === anime.id ? hydratedState.bundle : null)

  const detail = activeBundle?.anime ?? anime
  const isModalReady = Boolean(activeBundle)
  const showTrailer = Boolean(anime && trailerAnimeId === anime.id)
  const countdown = useCountdown(detail?.nextAiringEpisode?.airingAt)

  useEffect(() => {
    if (!anime) return
    let active = true
    const alreadyCached = getCachedModalHydratedBundle(anime.id)
    if (alreadyCached) {
      return () => {
        active = false
      }
    }

    void fetchModalHydratedBundle(anime.id, anime).then((bundle) => {
      if (!active || !bundle) return
      startTransition(() => {
        setActiveTab('overview')
        setExtrasOpen(false)
        setHydratedState({ id: anime.id, bundle })
      })
    })

    return () => {
      active = false
    }
  }, [anime])

  const displayAnime = detail ?? anime

  const resolvedFranchise = useMemo(() => {
    if (activeBundle) return activeBundle.franchise
    return displayAnime ? extractInstantFranchiseFromItem(displayAnime) : null
  }, [activeBundle, displayAnime])

  const activeSeasons = useMemo(
    () => resolvedFranchise?.seasons ?? [],
    [resolvedFranchise],
  )
  const activeFollowUps = useMemo(
    () => resolvedFranchise?.followUps ?? [],
    [resolvedFranchise],
  )

  const malStats = activeBundle?.malStats ?? null

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (anime) {
      if (!dialog.open) {
        dialog.showModal()
      }
      if (scrollBodyRef.current) {
        scrollBodyRef.current.scrollTop = 0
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
      setExtrasOpen(false)
      setActiveTab('overview')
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

  const turkishBody = activeBundle?.turkishSynopsis ?? null

  const turkishParagraphs = useMemo(
    () =>
      turkishBody
        ? turkishBody
            .split(/\n+/)
            .map((line) => line.trim())
            .filter((line) => line.length > 0)
        : [],
    [turkishBody],
  )

  const seasonAnalysis = useMemo(
    () => analyzeLogicalSeasons(activeSeasons),
    [activeSeasons],
  )

  const overallSeriesEpisodes = useMemo(() => {
    if (activeSeasons.length <= 1) return 0
    if (!activeSeasons.every((s) => typeof s.episodes === 'number' && s.episodes > 0)) {
      return 0
    }
    return activeSeasons.reduce((sum, s) => sum + (s.episodes ?? 0), 0)
  }, [activeSeasons])

  const peakAniListPopularity = useMemo(() => {
    let maxPop = displayAnime?.popularity ?? 0
    for (const s of activeSeasons) {
      if (s.popularity > maxPop) maxPop = s.popularity
    }
    return maxPop
  }, [displayAnime, activeSeasons])

  const verifiedViewers = malStats?.members ?? peakAniListPopularity
  const viewerSourceLabel = malStats?.members ? 'MAL' : 'AniList'

  const switchToAnimeId = (id: number) => {
    setActiveTab('overview')
    setExtrasOpen(false)
    onSelectAnimeId(id)
  }

  const requestClose = () => {
    const dialog = dialogRef.current
    if (!dialog) return
    void closeTopLayerDialog(dialog)
  }

  const handleCommentSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!detail) return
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
      detail.id,
      authorName.trim() || 'Misafir İzleyici',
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
    ? displayAnime.externalLinks.filter((link) => /^https:\/\//i.test(link.url))
    : []

  return (
    <dialog
      ref={dialogRef}
      className="anime-dialog"
      aria-labelledby={headingId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {displayAnime && (
        <div className="overflow-hidden rounded-2xl border border-white/12 bg-[#0b0e18] shadow-[0_32px_90px_rgba(0,0,0,0.92)]">
          <div
            ref={scrollBodyRef}
            className="custom-scroller modal-scroll-body max-h-[88dvh] overflow-y-auto overflow-x-hidden"
          >
            {/* Instant Zero-Latency Header Banner (Cached Cover Blur + Smooth Banner Crossfade) */}
            <div className="relative h-28 w-full overflow-hidden bg-[#101423] sm:h-40">
              {coverUrl && (
                <img
                  src={coverUrl}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full scale-110 object-cover object-center opacity-45 blur-xl"
                />
              )}
              {bannerUrl && (
                <img
                  key={bannerUrl}
                  src={bannerUrl}
                  alt=""
                  decoding="async"
                  onLoad={() => setLoadedBannerUrl(bannerUrl)}
                  className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-300 ${
                    isBannerReady ? 'opacity-55' : 'opacity-0'
                  }`}
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b0e18] via-[#0b0e18]/65 to-black/25"
              />

              <button
                type="button"
                autoFocus
                onClick={requestClose}
                aria-label="Detay penceresini kapat"
                className="absolute right-4 top-4 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md fluid-transition hover:bg-white/20 active:scale-95"
              >
                <X size={17} weight="bold" aria-hidden="true" />
              </button>
            </div>

            {/* Cohesive Hero Info Block */}
            <div className="relative px-5 pb-6 sm:px-8 sm:pb-8">
              <div className="-mt-12 flex items-end gap-4 sm:-mt-16 sm:gap-5">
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
                  className="aspect-[2/3] w-24 shrink-0 rounded-xl border border-white/15 bg-slate-900 object-cover shadow-[0_18px_40px_rgba(0,0,0,0.85)] sm:w-32"
                />

                <div className="min-w-0 flex-1 pb-0.5">
                  <h1
                    id={headingId}
                    className="font-display text-xl font-extrabold leading-tight tracking-tight text-white sm:text-2xl md:text-3xl"
                  >
                    {getDisplayTitle(displayAnime)}
                  </h1>

                  {!isModalReady ? (
                    <div className="mt-2.5 flex flex-col gap-2" aria-hidden="true">
                      <div className="h-3.5 w-64 max-w-full animate-pulse rounded bg-white/10" />
                      <div className="h-3 w-44 max-w-full animate-pulse rounded bg-white/8" />
                      <div className="mt-0.5 flex gap-1.5">
                        <div className="h-5 w-16 animate-pulse rounded-md bg-white/8" />
                        <div className="h-5 w-16 animate-pulse rounded-md bg-white/8" />
                        <div className="h-5 w-20 animate-pulse rounded-md bg-white/8" />
                      </div>
                    </div>
                  ) : (
                    <div className="panel-animate">
                      {/* Crisp Key Facts Row */}
                      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300">
                        {displayAnime.averageScore && (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                            <Star size={12} weight="fill" aria-hidden="true" />
                            %{displayAnime.averageScore}
                            {malStats?.score && (
                              <span className="font-medium text-slate-400">
                                (MAL {malStats.score.toFixed(2)})
                              </span>
                            )}
                          </span>
                        )}

                        <span className="text-slate-600">•</span>
                        <span>
                          {seasonAnalysis.logicalCount > 1
                            ? `${seasonAnalysis.logicalCount} Sezon`
                            : translateFormat(displayAnime.format)}
                          {overallSeriesEpisodes > 0
                            ? ` (${overallSeriesEpisodes} Böl)`
                            : displayAnime.episodes
                              ? ` • ${displayAnime.episodes} Böl`
                              : ''}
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

                      {/* Studio + Verified Community Member Count */}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-400">
                        {displayAnime.studios.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <span>Stüdyo:</span>
                            {displayAnime.studios.slice(0, 2).map((st, idx) => (
                              <span key={st} className="inline-flex items-center gap-1">
                                {idx > 0 && <span className="text-slate-600">/</span>}
                                <button
                                  type="button"
                                  onClick={() => onOpenStudioTab(st)}
                                  className="cursor-pointer font-semibold text-rose-300 underline decoration-rose-400/40 underline-offset-2 fluid-transition hover:text-rose-200"
                                >
                                  {st}
                                </button>
                              </span>
                            ))}
                          </span>
                        )}

                        {verifiedViewers > 0 && (
                          <>
                            {displayAnime.studios.length > 0 && (
                              <span className="text-slate-600">•</span>
                            )}
                            <span
                              title={`${viewerSourceLabel} kayıtlı liste üyesi (küresel TV/platform izlenmesi dahil değildir)`}
                            >
                              {formatCompactCount(verifiedViewers)} {viewerSourceLabel} üyesi
                            </span>
                          </>
                        )}
                      </div>

                      {/* Clean Genre Chips */}
                      {displayAnime.genres.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {displayAnime.genres.slice(0, 5).map((genre) => (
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
                      )}
                    </div>
                  )}
                </div>
              </div>

              {!isModalReady ? (
                <div className="mt-4 space-y-5" aria-busy="true" aria-label="Anime detayları yükleniyor">
                  <div className="flex gap-2">
                    <div className="h-9 w-28 animate-pulse rounded-xl bg-white/10" />
                    <div className="h-9 w-28 animate-pulse rounded-xl bg-white/8" />
                    <div className="h-9 w-28 animate-pulse rounded-xl bg-white/8" />
                  </div>
                  <div className="flex gap-5 border-b border-white/10 pb-2.5">
                    <div className="h-4 w-20 animate-pulse rounded bg-white/10" />
                    <div className="h-4 w-24 animate-pulse rounded bg-white/8" />
                    <div className="h-4 w-20 animate-pulse rounded bg-white/8" />
                  </div>
                  <div className="space-y-2.5 pt-1">
                    <div className="h-3.5 w-full animate-pulse rounded bg-white/10" />
                    <div className="h-3.5 w-11/12 animate-pulse rounded bg-white/8" />
                    <div className="h-3.5 w-3/4 animate-pulse rounded bg-white/8" />
                  </div>
                </div>
              ) : (
                <>

              {/* Clean Single Action Bar */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleMyList(displayAnime)}
                  className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold fluid-transition active:scale-[0.98] ${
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

                {displayAnime.trailerSite === 'youtube' && displayAnime.trailerId && (
                  <button
                    type="button"
                    onClick={() =>
                      setTrailerAnimeId((prev) =>
                        prev === displayAnime.id ? null : displayAnime.id,
                      )
                    }
                    className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold fluid-transition active:scale-[0.98] ${
                      showTrailer
                        ? 'border-rose-400/60 bg-rose-500/15 text-white'
                        : 'border-white/12 bg-white/[0.04] text-slate-200 hover:bg-white/[0.09] hover:text-white'
                    }`}
                  >
                    <Play size={13} weight="fill" aria-hidden="true" />
                    <span>{showTrailer ? 'Fragmanı Gizle' : 'Fragman'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onOpenCastTab(displayAnime.id)}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-xs font-semibold text-slate-200 fluid-transition hover:bg-white/[0.09] hover:text-white active:scale-[0.98]"
                >
                  <MicrophoneStage size={14} weight="light" aria-hidden="true" />
                  <span>Kadro &amp; OST</span>
                </button>

                {displayAnime.duration && (
                  <span className="ml-auto hidden text-xs text-slate-500 sm:inline">
                    Bölüm başı ~{displayAnime.duration} dk
                  </span>
                )}
              </div>

              {/* Optional Inline Trailer */}
              {showTrailer &&
                displayAnime.trailerId &&
                /^[A-Za-z0-9_-]{6,20}$/.test(displayAnime.trailerId) && (
                  <div className="panel-animate mt-4 overflow-hidden rounded-xl border border-white/12 bg-black">
                    <iframe
                      title={`${getDisplayTitle(displayAnime)} resmi fragman`}
                      src={`https://www.youtube-nocookie.com/embed/${displayAnime.trailerId}`}
                      className="aspect-video w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                )}

              {/* Clean Minimal Underline Tab Bar */}
              <div
                role="tablist"
                aria-label="Anime detay sekmeleri"
                className="hub-tablist mt-5 flex items-center gap-5 border-b border-white/10"
              >
                {(
                  [
                    { id: 'overview' as const, label: 'Genel Bakış' },
                    ...(displayAnime.recommendations.length > 0
                      ? [
                          {
                            id: 'similar' as const,
                            label: `Benzerleri (${displayAnime.recommendations.length})`,
                          },
                        ]
                      : []),
                    {
                      id: 'community' as const,
                      label: `Topluluk${animeComments.length > 0 ? ` (${animeComments.length})` : ''}`,
                    },
                  ]
                ).map((tab) => {
                  const isSelected = activeTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      id={`modal-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      tabIndex={isSelected ? 0 : -1}
                      onClick={() => setActiveTab(tab.id)}
                      className={`hub-tab relative cursor-pointer pb-2.5 text-xs font-semibold fluid-transition sm:text-[13px] ${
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

              {/* TAB 1: GENEL BAKIŞ (Clean, Airy, Zero Box Clutter) */}
              {activeTab === 'overview' && (
                <div
                  role="tabpanel"
                  aria-labelledby="modal-tab-overview"
                  className="panel-animate mt-5 flex flex-col gap-5"
                >
                  {/* Slim Next Episode Airing Strip (Only if currently airing) */}
                  {displayAnime.nextAiringEpisode && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-2.5 text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-rose-100">
                        <Clock size={14} weight="light" className="text-rose-400" aria-hidden="true" />
                        <span>
                          {displayAnime.nextAiringEpisode.episode}. Bölüm •{' '}
                          <strong className="text-white">{countdown ?? 'Yakında'}</strong>
                        </span>
                      </span>
                      <span className="text-[11px] text-slate-300">
                        {formatAiringDateIstanbul(displayAnime.nextAiringEpisode.airingAt)}
                      </span>
                    </div>
                  )}

                  {/* Clean Editorial Story Synopsis (Real Translated Main Story) */}
                  <div>
                    <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Hikaye Özeti
                    </h2>

                    {turkishParagraphs.length === 0 ? (
                      <p className="text-[13.5px] leading-relaxed text-slate-300">
                        {buildTurkishSummary(displayAnime)}
                      </p>
                    ) : (
                      <div className="space-y-2.5 text-[13.5px] leading-relaxed text-slate-200">
                        {turkishParagraphs.map((paragraph, idx) => (
                          <p key={idx}>{paragraph}</p>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Clean Main Seasons Bar (Only Main TV Series — No 1-Ep OVA Pollution!) */}
                  {activeSeasons.length > 1 && (
                    <div className="border-t border-white/8 pt-4">
                      <div className="mb-2.5 flex items-baseline justify-between gap-2">
                        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Ana Seri • {seasonAnalysis.logicalCount} Sezon
                        </h2>
                        {overallSeriesEpisodes > 0 && (
                          <span className="text-[11px] text-slate-500">
                            Toplam {overallSeriesEpisodes} bölüm
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeSeasons.map((seasonEntry) => {
                          const isCurrent = seasonEntry.id === displayAnime.id
                          const shortLabel =
                            seasonAnalysis.labels.get(seasonEntry.id) ?? 'S1'
                          const epLabel = seasonEntry.episodes
                            ? `${seasonEntry.episodes} Böl`
                            : 'Sürüyor'
                          return (
                            <button
                              key={seasonEntry.id}
                              type="button"
                              aria-pressed={isCurrent}
                              title={seasonEntry.title}
                              onMouseEnter={() => void fetchModalHydratedBundle(seasonEntry.id)}
                              onClick={() => switchToAnimeId(seasonEntry.id)}
                              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold fluid-transition active:scale-[0.98] ${
                                isCurrent
                                  ? 'border-rose-500 bg-rose-600 text-white'
                                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:bg-white/[0.07] hover:text-white'
                              }`}
                            >
                              <span>{shortLabel}</span>
                              <span className="opacity-45">•</span>
                              <span className="text-[11px] font-normal opacity-85">
                                {epLabel}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Subtle Collapsible Movies & Specials (Kept Out of the Way) */}
                  {activeFollowUps.length > 0 && (
                    <div className="border-t border-white/8 pt-3">
                      <button
                        type="button"
                        aria-expanded={extrasOpen}
                        onClick={() => setExtrasOpen((prev) => !prev)}
                        className="flex w-full cursor-pointer items-center justify-between text-xs font-medium text-slate-400 fluid-transition hover:text-slate-200"
                      >
                        <span>Filmler &amp; Özel Yapımlar ({activeFollowUps.length})</span>
                        <CaretDown
                          size={14}
                          weight="bold"
                          aria-hidden="true"
                          className={`fluid-transition ${extrasOpen ? 'rotate-180' : ''}`}
                        />
                      </button>

                      {extrasOpen && (
                        <div className="panel-animate mt-2.5 flex flex-wrap gap-1.5">
                          {activeFollowUps.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onMouseEnter={() => void fetchModalHydratedBundle(item.id)}
                              onClick={() => switchToAnimeId(item.id)}
                              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-xs text-slate-300 fluid-transition hover:border-white/25 hover:text-white"
                            >
                              <span className="max-w-[210px] truncate">{item.title}</span>
                              <span className="text-[10px] text-slate-500">
                                {translateFormat(item.format)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Official Streaming Links (Inline, Minimal) */}
                  {safeExternalLinks.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-white/8 pt-4">
                      <span className="text-[11px] font-medium text-slate-500">
                        Resmi Platformlar:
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
                          <ArrowSquareOut size={11} weight="light" aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: BENZERLERİ */}
              {activeTab === 'similar' && (
                <div
                  role="tabpanel"
                  aria-labelledby="modal-tab-similar"
                  className="panel-animate mt-5"
                >
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {displayAnime.recommendations.map((rec) => (
                      <button
                        key={rec.id}
                        type="button"
                        onMouseEnter={() => void fetchModalHydratedBundle(rec.id)}
                        onClick={() => switchToAnimeId(rec.id)}
                        className="group flex cursor-pointer items-center gap-3 rounded-xl border border-white/8 bg-white/[0.025] p-2 text-left fluid-transition hover:border-white/20 hover:bg-white/[0.06]"
                      >
                        <img
                          src={rec.coverImage || getPosterPlaceholderSvg(rec.title)}
                          alt=""
                          width={44}
                          height={62}
                          loading="lazy"
                          decoding="async"
                          className="h-15 w-11 shrink-0 rounded-lg object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-xs font-semibold text-slate-100 group-hover:text-white">
                            {rec.title}
                          </p>
                          {rec.score && (
                            <span className="mt-1 inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-300">
                              <Star size={10} weight="fill" aria-hidden="true" />%{rec.score}
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 3: TOPLULUK (Vibe Tags + Clean Comments) */}
              {activeTab === 'community' && (
                <div
                  role="tabpanel"
                  aria-labelledby="modal-tab-community"
                  className="panel-animate mt-5 flex flex-col gap-5"
                >
                  {/* Compact Vibe Tag Row */}
                  <div>
                    <p className="mb-2 text-xs font-medium text-slate-400">
                      Bu animeyi tek etiketle özetle
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(VIBE_TAGS) as VibeTagId[]).map((vibeKey) => {
                        const count = animeVibes[vibeKey] ?? 0
                        const voted = Boolean(myAnimeVibeVotes[vibeKey])
                        return (
                          <button
                            key={vibeKey}
                            type="button"
                            aria-pressed={voted}
                            onClick={() => onToggleVibeVote(displayAnime.id, vibeKey)}
                            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium fluid-transition ${
                              voted
                                ? 'border-rose-500/70 bg-rose-600/25 text-white'
                                : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                            }`}
                            title={VIBE_TAGS[vibeKey].hint}
                          >
                            <span>{VIBE_TAGS[vibeKey].label}</span>
                            {count > 0 && (
                              <span className="text-[10px] font-bold opacity-75">
                                {count}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Streamlined Comment Composer */}
                  <form
                    ref={formRef}
                    onSubmit={handleCommentSubmit}
                    className="flex flex-col gap-2.5 border-t border-white/8 pt-4"
                  >
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        id="comment-author"
                        type="text"
                        maxLength={32}
                        value={authorName}
                        onChange={(e) => setAuthorName(e.target.value)}
                        placeholder="Kullanıcı adın (opsiyonel)"
                        aria-label="Kullanıcı adın"
                        className="h-9 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-xs text-white placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                      />
                      <select
                        id="comment-vibe"
                        value={selectedVibe}
                        onChange={(e) => setSelectedVibe(e.target.value as VibeTagId)}
                        aria-label="İzlenimin"
                        className="h-9 rounded-lg border border-white/10 bg-[#0d101b] px-3 text-xs text-white focus:border-rose-400 focus:outline-none"
                      >
                        {(Object.keys(VIBE_TAGS) as VibeTagId[]).map((key) => (
                          <option key={key} value={key}>
                            {VIBE_TAGS[key].label} — {VIBE_TAGS[key].hint}
                          </option>
                        ))}
                      </select>
                    </div>

                    <textarea
                      id="comment-body"
                      rows={2}
                      maxLength={280}
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      onKeyDown={handleTextareaKeyDown}
                      placeholder="Kısa yorumun (Enter ile gönder)..."
                      aria-label="Kısa yorumun"
                      className="w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-400 select-none hover:text-slate-200">
                        <input
                          type="checkbox"
                          checked={isSpoiler}
                          onChange={(e) => setIsSpoiler(e.target.checked)}
                          className="h-3.5 w-3.5 cursor-pointer rounded accent-amber-500"
                        />
                        <span>Spoiler içerir</span>
                      </label>

                      <button
                        type="submit"
                        disabled={!commentText.trim()}
                        className="h-8 cursor-pointer rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white fluid-transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Gönder
                      </button>
                    </div>
                  </form>

                  {/* Comments List */}
                  <div className="flex flex-col divide-y divide-white/8">
                    {animeComments.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">
                        Henüz yorum yok. İlk yorumu sen bırakabilirsin.
                      </p>
                    ) : (
                      animeComments.map((comment) => {
                        const isMine =
                          comment.isMine ??
                          (Boolean(comment.authorToken) &&
                            comment.authorToken === voterToken)
                        const isHiddenSpoiler =
                          Boolean(comment.isSpoiler) && !revealedSpoilers[comment.id]

                        return (
                          <div key={comment.id} className="py-3 first:pt-0">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-semibold text-white">
                                  {comment.author}
                                </span>
                                <span className="text-[11px] text-rose-300">
                                  {VIBE_TAGS[comment.vibe].label}
                                </span>
                                {comment.isSpoiler && (
                                  <span className="text-[10px] font-semibold text-amber-300">
                                    Spoiler
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-slate-500">
                                  {comment.createdAt}
                                </span>
                                {isMine && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteComment(comment.id)}
                                    aria-label="Yorumu sil"
                                    className="cursor-pointer text-slate-500 fluid-transition hover:text-rose-400"
                                  >
                                    <Trash size={13} weight="light" aria-hidden="true" />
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
                                className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-[11px] font-medium text-amber-200 fluid-transition hover:bg-amber-500/20"
                              >
                                <WarningCircle size={13} weight="fill" aria-hidden="true" />
                                <span>Spoiler — Görmek için tıkla</span>
                              </button>
                            ) : (
                              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                                {comment.text}
                              </p>
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              )}
                </>
              )}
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
