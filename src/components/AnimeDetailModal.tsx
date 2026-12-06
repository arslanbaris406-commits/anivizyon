import {
  ArrowSquareOut,
  CaretDown,
  ChatCircleText,
  Check,
  Clock,
  FilmStrip,
  MicrophoneStage,
  Play,
  Plus,
  Sparkle,
  Star,
  Tag,
  Translate,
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
  extendFranchiseTail,
  extractInstantFranchiseFromItem,
  fetchAnimeDetailById,
} from '../services/anilist'
import { getCachedTurkishSynopsis, getTurkishSynopsis } from '../services/translateTr'
import type {
  AnimeItem,
  CommunityComment,
  FranchiseSplit,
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

export function AnimeDetailModal({
  anime,
  voterToken,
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

  const [fetchedDetail, setFetchedDetail] = useState<{
    id: number
    data: AnimeItem
  } | null>(null)
  const [franchiseData, setFranchiseData] = useState<FranchiseSplit | null>(null)
  const [seasonsOpen, setSeasonsOpen] = useState(false)
  const [translatedSynopsis, setTranslatedSynopsis] = useState<{
    id: number
    text: string
  } | null>(null)
  const [trailerAnimeId, setTrailerAnimeId] = useState<number | null>(null)
  const [authorName, setAuthorName] = useState('')
  const [commentText, setCommentText] = useState('')
  const [selectedVibe, setSelectedVibe] = useState<VibeTagId>('hikaye')
  const [isSpoiler, setIsSpoiler] = useState(false)
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({})

  const detail =
    anime && fetchedDetail?.id === anime.id ? fetchedDetail.data : anime
  const showTrailer = Boolean(anime && trailerAnimeId === anime.id)
  const countdown = useCountdown(detail?.nextAiringEpisode?.airingAt)

  useEffect(() => {
    if (!anime) return
    let active = true
    let tailTimer = 0
    void fetchAnimeDetailById(anime.id).then((rich) => {
      if (!active || !rich) return
      startTransition(() => {
        setFetchedDetail({ id: anime.id, data: rich })
        if (rich.franchise) {
          const nextFranchise = rich.franchise
          setFranchiseData((prev) => {
            if (
              prev &&
              prev.seasons.length >= nextFranchise.seasons.length &&
              prev.seasons.some((s) => s.id === rich.id)
            ) {
              return prev
            }
            return nextFranchise
          })
        }
      })

      if (rich.franchise && rich.franchise.seasons.length >= 2) {
        const seedFranchise = rich.franchise
        // Defer secondary franchise hops until after the 210ms entrance animation finishes
        tailTimer = window.setTimeout(() => {
          void (async () => {
            let current = seedFranchise
            for (let hop = 0; hop < 3; hop++) {
              const extended = await extendFranchiseTail(current)
              if (!active) return
              if (extended.seasons.length <= current.seasons.length) break
              current = extended
              startTransition(() => {
                setFranchiseData(current)
              })
            }
          })()
        }, 240)
      }
    })
    return () => {
      active = false
      window.clearTimeout(tailTimer)
    }
  }, [anime])

  useEffect(() => {
    if (!detail) return
    const syncCached = getCachedTurkishSynopsis(detail.id)
    if (syncCached) return
    let active = true
    const timer = window.setTimeout(() => {
      void getTurkishSynopsis(detail).then((trText) => {
        if (active) {
          startTransition(() => {
            setTranslatedSynopsis({ id: detail.id, text: trText })
          })
        }
      })
    }, 180)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [detail])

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
      setFranchiseData(null)
      setSeasonsOpen(false)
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

  const turkishBody = detail
    ? (translatedSynopsis?.id === detail.id
        ? translatedSynopsis.text
        : getCachedTurkishSynopsis(detail.id))
    : null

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

  const displayAnime = detail ?? anime
  const animeComments = displayAnime
    ? comments.filter((c) => c.animeId === displayAnime.id)
    : []
  const animeVibes = displayAnime ? vibeCounts[displayAnime.id] ?? {} : {}
  const myAnimeVibeVotes = displayAnime ? userVibeVotes[displayAnime.id] ?? {} : {}
  const seasonText = displayAnime
    ? translateSeason(displayAnime.season, displayAnime.seasonYear)
    : null

  const instantFranchise = displayAnime
    ? extractInstantFranchiseFromItem(displayAnime)
    : null

  const resolvedFranchise =
    displayAnime &&
    franchiseData &&
    (franchiseData.seasons.some((s) => s.id === displayAnime.id) ||
      franchiseData.followUps.some((f) => f.id === displayAnime.id))
      ? franchiseData
      : instantFranchise

  const activeSeasons = resolvedFranchise?.seasons ?? []
  const activeFollowUps = resolvedFranchise?.followUps ?? []
  const overallSeriesEpisodes =
    activeSeasons.length > 1 &&
    activeSeasons.every((s) => typeof s.episodes === 'number' && s.episodes > 0)
      ? activeSeasons.reduce((sum, s) => sum + (s.episodes ?? 0), 0)
      : 0

  const youtubeOfficialSearchUrl = displayAnime
    ? `https://www.youtube.com/results?search_query=${encodeURIComponent(
        `${getDisplayTitle(displayAnime)} official episode Muse Ani-One`,
      )}`
    : '#'

  const bannerSrc =
    displayAnime?.bannerImage || displayAnime?.coverImage || null

  return (
    <dialog
      ref={dialogRef}
      className="anime-dialog"
      aria-labelledby={headingId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {displayAnime && (
        <div className="bezel-outer shadow-[0_32px_96px_rgba(0,0,0,0.95)]">
          <div
            ref={scrollBodyRef}
            className="bezel-inner custom-scroller modal-scroll-body max-h-[89dvh] overflow-y-auto overflow-x-hidden sm:max-h-[86dvh]"
          >
            {/* Full-Bleed Cinema Modal Header Banner */}
            <div className="relative h-28 w-full overflow-hidden sm:h-44">
              {bannerSrc ? (
                <img
                  src={bannerSrc}
                  alt=""
                  className="h-full w-full object-cover object-center opacity-55"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-rose-950/60 via-[#121629] to-[#0a0c16]" />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d101c] via-[#0d101c]/55 to-black/30"
              />

              <button
                type="button"
                autoFocus
                onClick={requestClose}
                aria-label="Detay penceresini kapat"
                className="absolute right-4 top-4 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-black/65 text-white backdrop-blur-md fluid-transition hover:bg-rose-600"
              >
                <X size={18} weight="light" aria-hidden="true" />
              </button>
            </div>

            {/* Overlapping Poster + Title + Primary CTA Bar */}
            <div className="relative px-4 pb-6 sm:px-8 sm:pb-8">
              <div className="-mt-12 flex flex-row items-end gap-3.5 sm:-mt-20 sm:gap-6">
                <img
                  src={
                    displayAnime.coverImage ||
                    getPosterPlaceholderSvg(getDisplayTitle(displayAnime))
                  }
                  alt={`${getDisplayTitle(displayAnime)} kapak görseli`}
                  className="aspect-[3/4] w-24 shrink-0 rounded-xl border border-white/20 object-cover shadow-[0_20px_45px_rgba(0,0,0,0.85)] sm:w-36"
                />

                <div className="min-w-0 flex-1 pb-0.5 sm:pb-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center rounded border border-rose-500/40 bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-100 sm:px-2.5 sm:text-[11px]">
                      {translateFormat(displayAnime.format)} •{' '}
                      {translateStatus(displayAnime.status)}
                    </span>
                    {seasonText && (
                      <span className="rounded border border-white/15 bg-black/50 px-2 py-0.5 text-[10px] text-slate-200 sm:px-2.5 sm:text-[11px]">
                        {seasonText}
                      </span>
                    )}
                    {displayAnime.averageScore && (
                      <span className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300 sm:px-2.5 sm:text-[11px]">
                        <Star size={12} weight="fill" aria-hidden="true" />
                        %{displayAnime.averageScore}
                      </span>
                    )}
                  </div>

                  <h1
                    id={headingId}
                    className="font-display mt-1.5 text-xl font-extrabold leading-tight tracking-tight text-white sm:mt-2 sm:text-3xl"
                  >
                    {getDisplayTitle(displayAnime)}
                  </h1>
                  {displayAnime.title.native && (
                    <p className="mt-0.5 truncate text-[11px] text-slate-400 sm:text-xs">
                      {displayAnime.title.romaji} • {displayAnime.title.native}
                    </p>
                  )}

                  <div className="mt-3 hidden flex-wrap items-center gap-2.5 sm:flex sm:mt-3.5">
                    {displayAnime.trailerSite === 'youtube' &&
                      displayAnime.trailerId && (
                        <button
                          type="button"
                          onClick={() =>
                            setTrailerAnimeId((prev) =>
                              prev === displayAnime.id ? null : displayAnime.id,
                            )
                          }
                          className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg bg-gradient-to-r from-rose-600 to-violet-600 px-4 py-1.5 text-xs font-bold text-white shadow-lg fluid-transition hover:opacity-95"
                        >
                          <Play size={14} weight="fill" aria-hidden="true" />
                          <span>
                            {showTrailer ? 'Fragmanı Gizle' : 'Resmi Fragmanı İzle'}
                          </span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => onToggleMyList(displayAnime)}
                      className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border px-4 py-1.5 text-xs font-semibold fluid-transition ${
                        isInMyList
                          ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                          : 'border-white/15 bg-white/[0.06] text-white hover:bg-white/12'
                      }`}
                    >
                      {isInMyList ? (
                        <Check size={14} weight="bold" aria-hidden="true" />
                      ) : (
                        <Plus size={14} weight="light" aria-hidden="true" />
                      )}
                      <span>
                        {isInMyList ? 'Top 10 Listemde' : 'Top 10 Listeme Ekle'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onOpenCastTab(displayAnime.id)
                      }}
                      className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl border border-violet-400/45 bg-violet-500/15 px-3.5 py-1.5 text-xs font-semibold text-violet-100 fluid-transition hover:bg-violet-500/25"
                    >
                      <MicrophoneStage size={14} weight="light" aria-hidden="true" />
                      <span>Kadro &amp; Opening</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Mobile Action Bar right below Poster + Title row */}
              <div className="mt-3.5 flex flex-wrap items-center gap-2 sm:hidden">
                {displayAnime.trailerSite === 'youtube' &&
                  displayAnime.trailerId && (
                    <button
                      type="button"
                      onClick={() =>
                        setTrailerAnimeId((prev) =>
                          prev === displayAnime.id ? null : displayAnime.id,
                        )
                      }
                      className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-rose-600 to-violet-600 px-3 py-1.5 text-xs font-bold text-white shadow-lg fluid-transition"
                    >
                      <Play size={13} weight="fill" aria-hidden="true" />
                      <span>{showTrailer ? 'Fragmanı Gizle' : 'Fragman'}</span>
                    </button>
                  )}

                <button
                  type="button"
                  onClick={() => onToggleMyList(displayAnime)}
                  className={`inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold fluid-transition ${
                    isInMyList
                      ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                      : 'border-white/15 bg-white/[0.06] text-white'
                  }`}
                >
                  {isInMyList ? (
                    <Check size={13} weight="bold" aria-hidden="true" />
                  ) : (
                    <Plus size={13} weight="light" aria-hidden="true" />
                  )}
                  <span>{isInMyList ? 'Listemde' : 'Listeme Ekle'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onOpenCastTab(displayAnime.id)
                  }}
                  className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-violet-400/45 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-100 fluid-transition"
                >
                  <MicrophoneStage size={13} weight="light" aria-hidden="true" />
                  <span>Kadro &amp; OST</span>
                </button>
              </div>

              {/* Structured 2-Column Editorial Detail Layout (PC & Tablet side-by-side) */}
              <div className="mt-5 grid grid-cols-1 gap-5 sm:mt-6 sm:gap-6 md:grid-cols-12">
                {/* Left Sidebar: Quick Facts, Genres, Streaming & Vibe Tags */}
                <aside className="flex flex-col gap-4 md:col-span-4">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Bölüm
                      </div>
                      <div className="mt-1 font-display text-lg font-bold text-white">
                        {displayAnime.episodes ?? 'Sürüyor'}
                      </div>
                      {overallSeriesEpisodes > (displayAnime.episodes ?? 0) && (
                        <div className="mt-0.5 text-[10px] font-medium text-rose-300">
                          Genel: {overallSeriesEpisodes} Böl
                        </div>
                      )}
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Süre
                      </div>
                      <div className="mt-1 font-display text-lg font-bold text-white">
                        {displayAnime.duration ? `${displayAnime.duration} dk` : '24 dk'}
                      </div>
                    </div>
                    <div className="col-span-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Yapım Stüdyosu (Keşfetmek için tıkla)
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {displayAnime.studios.length > 0 ? (
                          displayAnime.studios.map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => onOpenStudioTab(st)}
                              className="cursor-pointer rounded-lg border border-violet-400/35 bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-100 fluid-transition hover:bg-violet-500/30"
                            >
                              {st}
                            </button>
                          ))
                        ) : (
                          <span className="text-sm font-semibold text-white">Belirtilmedi</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {displayAnime.nextAiringEpisode && (
                    <div className="rounded-xl border border-rose-500/35 bg-rose-500/12 p-3 text-xs text-rose-100">
                      <div className="flex items-center gap-1.5 font-semibold text-rose-200">
                        <Clock size={14} weight="light" aria-hidden="true" />
                        <span>{displayAnime.nextAiringEpisode.episode}. Bölüm Yayını</span>
                      </div>
                      <p className="mt-1 font-medium text-white">
                        {countdown ?? 'Hesaplanıyor'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-rose-200/80">
                        {formatAiringDateIstanbul(displayAnime.nextAiringEpisode.airingAt)}
                      </p>
                    </div>
                  )}

                  <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3.5">
                    <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Türler
                    </h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {displayAnime.genres.map((genre) => (
                        <span
                          key={genre}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                            genre === 'Ecchi'
                              ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                              : 'border-white/10 bg-white/[0.05] text-slate-200'
                          }`}
                        >
                          {translateGenre(genre)}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3.5">
                    <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Nerede İzlenir? (Resmi)
                    </h2>
                    <div className="mt-2 flex flex-col gap-1.5">
                      {displayAnime.externalLinks
                        .filter((link) => /^https:\/\//i.test(link.url))
                        .map((link) => (
                        <a
                          key={link.url}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[34px] items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-100 fluid-transition hover:border-sky-400/50 hover:bg-sky-500/15"
                        >
                          <span>{link.site}</span>
                          <ArrowSquareOut size={13} weight="light" aria-hidden="true" />
                        </a>
                      ))}
                      <a
                        href={youtubeOfficialSearchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[34px] items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 fluid-transition hover:bg-emerald-500/20"
                      >
                        <span>YouTube Resmi Kanallar</span>
                        <ArrowSquareOut size={13} weight="light" aria-hidden="true" />
                      </a>
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3.5">
                    <h2 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <Tag size={13} weight="light" aria-hidden="true" />
                      Topluluk Etiketi Oyla (Tek Seçim)
                    </h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(Object.keys(VIBE_TAGS) as VibeTagId[]).map((vibeKey) => {
                        const count = animeVibes[vibeKey] ?? 0
                        const voted = Boolean(myAnimeVibeVotes[vibeKey])
                        return (
                          <button
                            key={vibeKey}
                            type="button"
                            aria-pressed={voted}
                            onClick={() => onToggleVibeVote(displayAnime.id, vibeKey)}
                            className={`inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] fluid-transition ${
                              voted
                                ? 'border-rose-500/75 bg-rose-600/30 text-white'
                                : 'border-white/12 bg-white/[0.04] text-slate-200 hover:border-rose-400/50 hover:bg-rose-500/15'
                            }`}
                            title={VIBE_TAGS[vibeKey].hint}
                          >
                            <span>{VIBE_TAGS[vibeKey].label}</span>
                            {count > 0 && (
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  voted
                                    ? 'bg-rose-500 text-white'
                                    : 'bg-white/10 text-rose-200'
                                }`}
                              >
                                {count}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </aside>

                {/* Right Main Stage: Seasons, Trailer, Turkish Synopsis, Recs & Comments */}
                <div className="flex flex-col gap-5 md:col-span-8">
                  {/* Seasons & Separate Follow-ups */}
                  {activeSeasons.length > 0 && (
                    <div className="rounded-xl border border-white/12 bg-white/[0.03] p-4">
                      <button
                        type="button"
                        aria-expanded={seasonsOpen}
                        onClick={() => setSeasonsOpen((prev) => !prev)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-sm font-semibold text-white"
                      >
                        <span className="inline-flex items-center gap-2">
                          <FilmStrip
                            size={16}
                            weight="light"
                            className="text-rose-400"
                            aria-hidden="true"
                          />
                          <span>Sezonlar ({activeSeasons.length} Sezon)</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                          <span>{seasonsOpen ? 'Gizle' : 'S1 / S2 / S3 Aç'}</span>
                          <CaretDown
                            size={14}
                            weight="light"
                            aria-hidden="true"
                            className={`fluid-transition ${seasonsOpen ? 'rotate-180' : ''}`}
                          />
                        </span>
                      </button>

                      {seasonsOpen && (
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-3">
                          {activeSeasons.map((seasonEntry, idx) => {
                            const isCurrent = seasonEntry.id === displayAnime.id
                            const epLabel = seasonEntry.episodes
                              ? `${seasonEntry.episodes} Böl`
                              : 'Sürüyor'
                            return (
                              <button
                                key={seasonEntry.id}
                                type="button"
                                aria-pressed={isCurrent}
                                title={seasonEntry.title}
                                onClick={() => onSelectAnimeId(seasonEntry.id)}
                                className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold fluid-transition ${
                                  isCurrent
                                    ? 'border-rose-500 bg-rose-600 text-white shadow-sm'
                                    : 'border-white/12 bg-white/[0.04] text-slate-200 hover:border-rose-400/50 hover:bg-rose-500/15'
                                }`}
                              >
                                <span>S{idx + 1}</span>
                                <span className="opacity-55">•</span>
                                <span className="text-[11px] font-medium opacity-90">
                                  {epLabel}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {activeFollowUps.length > 0 && (
                    <div className="rounded-xl border border-violet-500/25 bg-violet-500/[0.06] p-4">
                      <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-violet-200">
                        <Sparkle size={14} weight="light" aria-hidden="true" />
                        <span>Devam &amp; Yan Yapımlar ({activeFollowUps.length})</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {activeFollowUps.map((item) => {
                          const isCurrent = item.id === displayAnime.id
                          return (
                            <button
                              key={item.id}
                              type="button"
                              aria-pressed={isCurrent}
                              onClick={() => onSelectAnimeId(item.id)}
                              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium fluid-transition ${
                                isCurrent
                                  ? 'border-violet-400 bg-violet-600 text-white'
                                  : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                              }`}
                            >
                              <span className="max-w-[220px] truncate">{item.title}</span>
                              <span className="text-[10px] opacity-75">
                                {translateFormat(item.format)}
                                {item.episodes ? ` (${item.episodes} Böl)` : ''}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {showTrailer &&
                    displayAnime.trailerId &&
                    /^[A-Za-z0-9_-]{6,20}$/.test(displayAnime.trailerId) && (
                    <div className="overflow-hidden rounded-xl border border-white/15 bg-black shadow-xl">
                      <iframe
                        title={`${getDisplayTitle(displayAnime)} resmi fragman`}
                        src={`https://www.youtube-nocookie.com/embed/${displayAnime.trailerId}`}
                        className="aspect-video w-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  )}

                  {/* Spacious Turkish Synopsis */}
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-bold text-white">
                        Konu Özeti
                      </h2>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-medium text-slate-300">
                        <Translate size={12} weight="light" aria-hidden="true" />
                        Türkçe
                      </span>
                    </div>

                    <p className="text-sm font-medium text-rose-200">
                      {buildTurkishSummary(displayAnime)}
                    </p>

                    {turkishParagraphs.length === 0 ? (
                      <div className="mt-3 space-y-2">
                        <div className="h-3.5 w-full animate-pulse rounded bg-white/10" />
                        <div className="h-3.5 w-5/6 animate-pulse rounded bg-white/10" />
                        <p className="pt-1 text-xs text-slate-400">
                          Konu özeti Türkçeye çevriliyor...
                        </p>
                      </div>
                    ) : (
                      <div className="mt-3 text-[13.5px] leading-relaxed text-slate-300 [&_p]:mb-2.5 last:[&_p]:mb-0">
                        {turkishParagraphs.map((paragraph, idx) => (
                          <p key={idx}>{paragraph}</p>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Similar Anime Visual Mini-Cards */}
                  {displayAnime.recommendations.length > 0 && (
                    <div>
                      <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Benzer Önerilen Animeler
                      </h2>
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                        {displayAnime.recommendations.map((rec) => (
                          <button
                            key={rec.id}
                            type="button"
                            onClick={() => onSelectAnimeId(rec.id)}
                            className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-2 text-left fluid-transition hover:border-rose-400/45 hover:bg-white/[0.07]"
                          >
                            <img
                              src={rec.coverImage || getPosterPlaceholderSvg(rec.title)}
                              alt=""
                              width={36}
                              height={50}
                              loading="lazy"
                              decoding="async"
                              className="h-12 w-9 shrink-0 rounded object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="line-clamp-2 text-xs font-semibold text-slate-100">
                                {rec.title}
                              </p>
                              {rec.score && (
                                <span className="text-[10px] font-semibold text-amber-300">
                                  %{rec.score}
                                </span>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Community Mini Reviews */}
                  <div className="border-t border-white/10 pt-5">
                    <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold text-white">
                      <ChatCircleText size={17} weight="light" aria-hidden="true" />
                      Topluluk Mini Yorumları ({animeComments.length})
                    </h2>

                    <form
                      ref={formRef}
                      onSubmit={handleCommentSubmit}
                      className="mt-3 flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="comment-author"
                            className="block text-xs font-medium text-slate-400"
                          >
                            Kullanıcı Adın
                          </label>
                          <input
                            id="comment-author"
                            type="text"
                            maxLength={32}
                            value={authorName}
                            onChange={(e) => setAuthorName(e.target.value)}
                            placeholder="Örn: AnimeSever_TR"
                            className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="comment-vibe"
                            className="block text-xs font-medium text-slate-400"
                          >
                            İzlenimin
                          </label>
                          <select
                            id="comment-vibe"
                            value={selectedVibe}
                            onChange={(e) => setSelectedVibe(e.target.value as VibeTagId)}
                            className="mt-1 w-full rounded-lg border border-white/10 bg-[#0d101b] px-3 py-2 text-xs text-white focus:border-rose-400 focus:outline-none"
                          >
                            {(Object.keys(VIBE_TAGS) as VibeTagId[]).map((key) => (
                              <option key={key} value={key}>
                                {VIBE_TAGS[key].label} — {VIBE_TAGS[key].hint}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="comment-body"
                          className="block text-xs font-medium text-slate-400"
                        >
                          Kısa Yorumun (Enter ile gönder)
                        </label>
                        <textarea
                          id="comment-body"
                          rows={2}
                          maxLength={280}
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          onKeyDown={handleTextareaKeyDown}
                          placeholder="İzlemeye değer mi? Kısaca paylaş..."
                          className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300 select-none">
                          <input
                            type="checkbox"
                            checked={isSpoiler}
                            onChange={(e) => setIsSpoiler(e.target.checked)}
                            className="h-4 w-4 cursor-pointer rounded border-white/25 bg-black/50 accent-amber-500"
                          />
                          <WarningCircle
                            size={14}
                            weight="light"
                            className="text-amber-400"
                            aria-hidden="true"
                          />
                          <span>Spoiler içerir (yorum bulanık gizlensin)</span>
                        </label>

                        <button
                          type="submit"
                          disabled={!commentText.trim()}
                          className="min-h-[36px] cursor-pointer rounded-lg bg-rose-600 px-5 py-1.5 text-xs font-semibold text-white fluid-transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Yorumu Paylaş
                        </button>
                      </div>
                    </form>

                    <div className="mt-3 flex flex-col gap-2.5">
                      {animeComments.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          Henüz yorum yok. İlk mini incelemeyi sen yaz!
                        </p>
                      ) : (
                        animeComments.map((comment) => {
                          const isMine =
                            comment.isMine ??
                            (Boolean(comment.authorToken) && comment.authorToken === voterToken)
                          const isHiddenSpoiler =
                            Boolean(comment.isSpoiler) && !revealedSpoilers[comment.id]
                          return (
                            <div
                              key={comment.id}
                              className="rounded-xl border border-white/8 bg-white/[0.025] p-3.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-semibold text-white">
                                    {comment.author}
                                  </span>
                                  {comment.isSpoiler && (
                                    <span className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                                      <WarningCircle size={11} weight="fill" aria-hidden="true" />
                                      Spoiler
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <span className="rounded border border-rose-500/30 bg-rose-500/12 px-2 py-0.5 text-[10px] font-medium text-rose-200">
                                    {VIBE_TAGS[comment.vibe].label}
                                  </span>
                                  <span className="text-[10px] text-slate-500">
                                    {comment.createdAt}
                                  </span>
                                  {isMine && (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteComment(comment.id)}
                                      aria-label="Yorumu sil"
                                      title="Yorumu sil"
                                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-rose-500/25 bg-rose-500/10 text-rose-300 fluid-transition hover:bg-rose-600 hover:text-white"
                                    >
                                      <Trash size={12} weight="light" aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                              </div>
                              {isHiddenSpoiler ? (
                                <div className="relative mt-2 overflow-hidden rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2.5">
                                  <p
                                    aria-hidden="true"
                                    className="pointer-events-none select-none text-xs leading-relaxed text-slate-300 blur-[5px]"
                                  >
                                    {comment.text}
                                  </p>
                                  <div className="absolute inset-0 flex items-center justify-center bg-[#0d1120]/45">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRevealedSpoilers((prev) => ({
                                          ...prev,
                                          [comment.id]: true,
                                        }))
                                      }
                                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/55 bg-[#121628]/95 px-3 py-1 text-[11px] font-bold text-amber-200 shadow-md fluid-transition hover:bg-amber-500/20"
                                    >
                                      <WarningCircle size={13} weight="fill" aria-hidden="true" />
                                      <span>Spoiler — Görmek için tıkla</span>
                                    </button>
                                  </div>
                                </div>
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
                </div>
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
