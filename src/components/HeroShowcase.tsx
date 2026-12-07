import {
  ArrowUpRight,
  Check,
  Clock,
  Pause,
  Play,
  Plus,
  Star,
  Trophy,
} from './icons'
import { memo, useEffect, useState } from 'react'
import {
  buildTurkishSummary,
  getCurrentAnimeSeason,
  getDisplayTitle,
  getPosterPlaceholderSvg,
  translateFormat,
  translateGenre,
} from '../data/turkishTaxonomy'
import { useCountdown } from '../hooks/useCountdown'
import type { AnimeItem } from '../types/anime'
import { isSlowNetwork } from '../utils/webPlatform'

interface HeroShowcaseProps {
  isActive?: boolean
  spotlightList: AnimeItem[]
  upcomingList: AnimeItem[]
  pollLeader: { anime: AnimeItem; votes: number } | null
  myListIds: Set<number>
  onOpenDetail: (anime: AnimeItem) => void
  onPrefetchDetail?: (anime: AnimeItem) => void
  onToggleMyList: (anime: AnimeItem) => void
}

function UpcomingChip({
  anime,
  onOpenDetail,
  onPrefetchDetail,
}: {
  anime: AnimeItem
  onOpenDetail: (anime: AnimeItem) => void
  onPrefetchDetail?: (anime: AnimeItem) => void
}) {
  const countdown = useCountdown(anime.nextAiringEpisode?.airingAt)
  const title = getDisplayTitle(anime)
  return (
    <button
      type="button"
      onPointerEnter={() => onPrefetchDetail?.(anime)}
      onPointerDown={() => onPrefetchDetail?.(anime)}
      onClick={() => onOpenDetail(anime)}
      className="flex w-[245px] shrink-0 snap-start min-w-0 cursor-pointer items-center gap-2.5 rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-2 text-left fluid-transition hover:-translate-y-0.5 hover:border-rose-500/40 hover:bg-white/[0.07] sm:w-auto sm:shrink"
    >
      <img
        src={anime.coverImage || getPosterPlaceholderSvg(title)}
        alt=""
        width={32}
        height={44}
        loading="lazy"
        fetchPriority="low"
        decoding="async"
        className="h-11 w-8 shrink-0 rounded object-cover"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-slate-100">{title}</p>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-rose-300">
          <span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />
          <span className="truncate">
            {anime.nextAiringEpisode?.episode}. Böl • {countdown ?? 'Yakında'}
          </span>
        </div>
      </div>
    </button>
  )
}

export const HeroShowcase = memo(function HeroShowcase({
  isActive = true,
  spotlightList,
  upcomingList,
  pollLeader,
  myListIds,
  onOpenDetail,
  onPrefetchDetail,
  onToggleMyList,
}: HeroShowcaseProps) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )
  const [tabVisible, setTabVisible] = useState(() =>
    typeof document !== 'undefined' ? !document.hidden : true,
  )
  const [resumeTick, setResumeTick] = useState(0)
  const [failedBannerIds, setFailedBannerIds] = useState<Set<number>>(new Set())

  const season = getCurrentAnimeSeason()
  const slides = spotlightList.slice(0, 5)
  const safeIndex = activeIndex < slides.length ? activeIndex : 0
  const activeAnime = slides[safeIndex] ?? null
  const countdown = useCountdown(activeAnime?.nextAiringEpisode?.airingAt)
  const effectivePaused = isPaused || !isActive || !tabVisible || slides.length <= 1

  useEffect(() => {
    const onVisibility = () => {
      const visible = !document.hidden
      setTabVisible(visible)
      if (visible) {
        setResumeTick((t) => t + 1)
      }
    }
    const onFocus = () => {
      if (!document.hidden) {
        setTabVisible(true)
        setResumeTick((t) => t + 1)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onFocus)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onFocus)
    }
  }, [])

  useEffect(() => {
    if (isActive && !document.hidden) {
      setResumeTick((t) => t + 1)
    }
  }, [isActive])

  // Defer preloading secondary spotlight slides (#2–#5) until after LCP settles (and skip on slow networks)
  useEffect(() => {
    if (slides.length <= 1 || isSlowNetwork()) return
    const timer = window.setTimeout(() => {
      for (const slide of slides.slice(1)) {
        const src = slide.bannerImage || slide.coverImage
        if (src && /^https?:\/\//.test(src)) {
          const img = new Image()
          img.decoding = 'async'
          img.src = src
        }
      }
    }, 1800)
    return () => window.clearTimeout(timer)
  }, [slides])

  // Reliable 6-second auto-advance synced 1:1 with progress bar; always resumes when returning to tab or Home
  useEffect(() => {
    if (effectivePaused) return
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        setActiveIndex((prev) => (prev + 1) % slides.length)
      }
    }, 6000)
    return () => window.clearInterval(timer)
  }, [safeIndex, effectivePaused, slides.length, resumeTick])

  const title = activeAnime ? getDisplayTitle(activeAnime) : 'Sezon Vitrini'
  const bannerFailed = activeAnime ? failedBannerIds.has(activeAnime.id) : false
  const backdropUrl =
    activeAnime && !bannerFailed && (activeAnime.bannerImage || activeAnime.coverImage)
      ? activeAnime.bannerImage || activeAnime.coverImage
      : null
  const posterUrl =
    activeAnime && activeAnime.coverImage
      ? activeAnime.coverImage
      : getPosterPlaceholderSvg(title)
  const inMyList = activeAnime ? myListIds.has(activeAnime.id) : false

  return (
    <section
      id="vitrin"
      aria-label="Sezon sinema vitrini"
      className="relative z-10 w-full scroll-mt-16 overflow-hidden border-b border-white/10 bg-[#07080f]"
    >
      {/* Full-Bleed Animated Cinema Backdrop */}
      <div className="relative min-h-[450px] lg:min-h-[490px]">
        {backdropUrl ? (
          <img
            key={`bg-${activeAnime?.id}`}
            src={backdropUrl}
            alt={`${title} sahne arka planı`}
            fetchPriority="high"
            decoding="async"
            onError={() => {
              if (!activeAnime) return
              setFailedBannerIds((prev) => new Set(prev).add(activeAnime.id))
            }}
            className="hero-backdrop-enter absolute inset-0 h-full w-full object-cover object-center opacity-76 brightness-110"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#14182a] via-[#0b0d17] to-[#07080f]" />
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#07080f]/82 via-[#07080f]/48 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07080f]/88 via-transparent to-[#07080f]/22"
        />

        <div className="relative z-10 mx-auto flex max-w-6xl flex-col justify-between gap-5 px-4 pt-6 pb-5 sm:gap-7 sm:pt-9 sm:pb-7 lg:min-h-[490px] lg:gap-8 lg:pt-12 lg:pb-8">
          {!activeAnime ? (
            <div className="flex max-w-2xl flex-col gap-3 py-10">
              <div className="h-4 w-40 animate-pulse rounded bg-white/10" />
              <div className="h-10 w-3/4 animate-pulse rounded bg-white/10" />
              <div className="h-4 w-full animate-pulse rounded bg-white/10" />
              <div className="mt-3 flex gap-3">
                <div className="h-10 w-36 animate-pulse rounded-lg bg-white/10" />
                <div className="h-10 w-32 animate-pulse rounded-lg bg-white/10" />
              </div>
            </div>
          ) : (
            <div
              key={`stage-${activeAnime.id}`}
              className="flex flex-col gap-4 md:flex-row md:items-end md:gap-7"
            >
              {/* Animated Vertical Poster (Desktop & Tablet full-size) */}
              <button
                type="button"
                onPointerEnter={() => onPrefetchDetail?.(activeAnime)}
                onPointerDown={() => onPrefetchDetail?.(activeAnime)}
                onClick={() => onOpenDetail(activeAnime)}
                aria-label={`${title} detayını aç`}
                className="hero-poster-enter group relative hidden shrink-0 cursor-pointer overflow-hidden rounded-xl border border-white/18 shadow-[0_24px_50px_rgba(0,0,0,0.85)] md:block"
              >
                <img
                  src={posterUrl}
                  alt={`${title} afişi`}
                  width={156}
                  height={220}
                  decoding="async"
                  className="h-[220px] w-[156px] object-cover fluid-transition duration-500 group-hover:scale-105"
                />
                <span className="absolute left-2 top-2 rounded bg-black/80 px-2 py-0.5 font-display text-[11px] font-bold text-white">
                  #{String(safeIndex + 1).padStart(2, '0')}
                </span>
              </button>

              {/* Animated Title, Metadata & Actions */}
              <div className="hero-content-enter max-w-2xl flex-1">
                {/* Mobile-only PC-style Poster + Title Side-by-Side Row */}
                <div className="flex items-end gap-3.5 md:block">
                  <button
                    type="button"
                    onPointerDown={() => onPrefetchDetail?.(activeAnime)}
                    onClick={() => onOpenDetail(activeAnime)}
                    aria-label={`${title} detayını aç`}
                    className="hero-poster-enter relative shrink-0 cursor-pointer overflow-hidden rounded-xl border border-white/20 shadow-[0_16px_36px_rgba(0,0,0,0.85)] md:hidden"
                  >
                    <img
                      src={posterUrl}
                      alt={`${title} afişi`}
                      width={96}
                      height={136}
                      decoding="async"
                      className="h-[136px] w-[96px] object-cover"
                    />
                    <span className="absolute left-1.5 top-1.5 rounded bg-black/80 px-1.5 py-0.5 font-display text-[10px] font-bold text-white">
                      #{String(safeIndex + 1).padStart(2, '0')}
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold sm:gap-2 sm:text-[11px]">
                      <span className="rounded bg-rose-600 px-2 py-0.5 uppercase tracking-wider text-white">
                        {season.labelTr} Vitrini
                      </span>
                      {activeAnime.averageScore && (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-400/30 bg-black/60 px-2 py-0.5 text-amber-300">
                          <Star size={12} weight="fill" aria-hidden="true" />
                          %{activeAnime.averageScore}
                        </span>
                      )}
                      <span className="rounded border border-white/12 bg-black/55 px-2 py-0.5 text-slate-200">
                        {translateFormat(activeAnime.format)}
                        {activeAnime.episodes ? ` • ${activeAnime.episodes} Böl` : ''}
                      </span>
                      {activeAnime.studios[0] && (
                        <span className="hidden rounded border border-white/12 bg-black/55 px-2 py-0.5 text-slate-300 sm:inline-block">
                          {activeAnime.studios[0]}
                        </span>
                      )}
                      {activeAnime.nextAiringEpisode && countdown && (
                        <span className="inline-flex items-center gap-1 rounded border border-rose-400/35 bg-rose-950/75 px-2 py-0.5 text-rose-200">
                          <Clock size={12} weight="light" aria-hidden="true" />
                          {activeAnime.nextAiringEpisode.episode}. Böl: {countdown}
                        </span>
                      )}
                    </div>

                    <h1 className="font-display mt-2 text-2xl font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.75)] sm:mt-3 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
                      {title}
                    </h1>
                  </div>
                </div>

                <p className="mt-2.5 max-w-xl text-xs leading-relaxed text-slate-200 sm:text-sm">
                  {buildTurkishSummary(activeAnime)}
                </p>

                <div className="mt-2.5 flex flex-wrap gap-1.5 sm:mt-3">
                  {activeAnime.genres.slice(0, 4).map((g) => (
                    <span
                      key={g}
                      className="rounded border border-white/15 bg-black/50 px-2.5 py-0.5 text-[11px] font-medium text-slate-200"
                    >
                      {translateGenre(g)}
                    </span>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 sm:mt-5 sm:gap-2.5">
                  <button
                    type="button"
                    onPointerEnter={() => onPrefetchDetail?.(activeAnime)}
                    onPointerDown={() => onPrefetchDetail?.(activeAnime)}
                    onClick={() => onOpenDetail(activeAnime)}
                    className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-[0_10px_28px_rgba(244,63,94,0.38)] fluid-transition hover:bg-rose-500 active:scale-[0.97] sm:min-h-[42px] sm:flex-none sm:px-5"
                  >
                    <Play size={14} weight="fill" aria-hidden="true" />
                    <span>İncele &amp; Sezonlar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleMyList(activeAnime)}
                    aria-pressed={inMyList}
                    className={`inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold fluid-transition active:scale-[0.97] sm:min-h-[42px] sm:flex-none sm:px-4 ${
                      inMyList
                        ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100'
                        : 'border-white/20 bg-black/55 text-white hover:bg-white/15'
                    }`}
                  >
                    {inMyList ? (
                      <Check size={14} weight="bold" aria-hidden="true" />
                    ) : (
                      <Plus size={14} weight="light" aria-hidden="true" />
                    )}
                    <span>{inMyList ? 'Listemde' : 'Listeme Ekle'}</span>
                  </button>

                  <a
                    href="#top10"
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-slate-100 fluid-transition hover:border-rose-400/50 hover:bg-white/12 sm:min-h-[42px] sm:w-auto"
                  >
                    <span>Top 10’daki Animeler</span>
                    <ArrowUpRight size={14} weight="light" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* Auto-Rotating 5-Anime Spotlight Filmstrip + Pause/Play Control (WCAG 2.2.2) */}
          {slides.length > 1 && (
            <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:pt-2">
              <div className="flex shrink-0 items-center gap-2.5">
                <span className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-300">
                  Sezonun Öne Çıkanları
                </span>
                <button
                  type="button"
                  onClick={() => setIsPaused((prev) => !prev)}
                  className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-black/55 px-2.5 text-[11px] font-medium text-slate-200 fluid-transition hover:border-rose-400/50 hover:text-white"
                  title={isPaused ? 'Otomatik geçişi başlat' : 'Otomatik geçişi duraklat'}
                >
                  {isPaused ? (
                    <>
                      <Play size={11} weight="fill" aria-hidden="true" />
                      <span>Oynat</span>
                    </>
                  ) : (
                    <>
                      <Pause size={11} weight="fill" aria-hidden="true" />
                      <span>Duraklat</span>
                    </>
                  )}
                </button>
              </div>

              <div
                role="group"
                aria-label="Vitrin animelerini değiştir"
                className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5"
              >
                {slides.map((slide, idx) => {
                  const selected = idx === safeIndex
                  const slideTitle = getDisplayTitle(slide)
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setActiveIndex(idx)}
                      className={`group relative flex shrink-0 cursor-pointer items-center gap-2 overflow-hidden rounded-lg border p-1.5 pr-3 text-left fluid-transition ${
                        selected
                          ? 'border-rose-500 bg-rose-600/22 text-white shadow-[0_6px_20px_rgba(244,63,94,0.22)]'
                          : 'border-white/12 bg-black/55 text-slate-300 hover:border-white/30 hover:bg-black/75'
                      }`}
                    >
                      <img
                        src={slide.coverImage || getPosterPlaceholderSvg(slideTitle)}
                        alt=""
                        width={28}
                        height={38}
                        loading={selected ? 'eager' : 'lazy'}
                        fetchPriority={selected ? undefined : 'low'}
                        decoding="async"
                        className="h-9 w-7 rounded object-cover"
                      />
                      <div className="max-w-[110px]">
                        <p className="truncate text-[11px] font-semibold">
                          {slideTitle}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {slide.averageScore ? `%${slide.averageScore}` : `#0${idx + 1}`}
                        </p>
                      </div>
                      {selected && (
                        <span
                          key={`prog-${slide.id}-${safeIndex}-${resumeTick}`}
                          aria-hidden="true"
                          data-paused={effectivePaused ? 'true' : 'false'}
                          className="spotlight-progress-bar pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-rose-500 to-violet-400"
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compact Live Airing Strip & Real Community Poll Card */}
      <div className="relative z-10 border-t border-white/8 bg-[#0a0c15]/95">
        <div className="mx-auto flex max-w-6xl flex-col gap-2.5 px-4 py-3 sm:gap-3 sm:py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar flex flex-1 snap-x snap-mandatory gap-2 overflow-x-auto sm:grid sm:grid-cols-3 sm:overflow-visible">
            {upcomingList.length === 0
              ? Array.from({ length: 3 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-14 w-[245px] shrink-0 animate-pulse rounded-lg border border-white/8 bg-white/[0.03] sm:w-auto"
                  />
                ))
              : upcomingList
                  .slice(0, 3)
                  .map((anime) => (
                    <UpcomingChip
                      key={anime.id}
                      anime={anime}
                      onOpenDetail={onOpenDetail}
                      onPrefetchDetail={onPrefetchDetail}
                    />
                  ))}
          </div>

          <a
            href="#topluluk"
            className="flex shrink-0 items-center justify-between gap-3 rounded-lg border border-amber-400/25 bg-amber-500/[0.08] px-3.5 py-2 fluid-transition hover:-translate-y-0.5 hover:border-amber-400/50 hover:bg-amber-500/15 lg:w-64"
          >
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                <Trophy size={12} weight="fill" aria-hidden="true" />
                {pollLeader ? 'Haftanın #1 Lideri' : 'Haftanın Oylaması'}
              </span>
              <p className="truncate text-xs font-bold text-white">
                {pollLeader ? getDisplayTitle(pollLeader.anime) : 'Henüz oy kullanılmadı'}
              </p>
              <p className="text-[10px] text-slate-300">
                {pollLeader
                  ? `${pollLeader.votes} gerçek topluluk oyu`
                  : 'İlk oyu sen ver, sıralamayı başlat'}
              </p>
            </div>
            <ArrowUpRight
              size={15}
              weight="light"
              className="shrink-0 text-amber-200"
              aria-hidden="true"
            />
          </a>
        </div>
      </div>
    </section>
  )
})
