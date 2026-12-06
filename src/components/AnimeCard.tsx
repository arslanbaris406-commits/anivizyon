import { Check, Clock, Eye, Plus, Star, TelevisionSimple } from './icons'
import { memo, useState } from 'react'
import {
  buildTurkishSummary,
  getDisplayTitle,
  getPosterPlaceholderSvg,
  translateFormat,
  translateGenre,
} from '../data/turkishTaxonomy'
import { useCountdown } from '../hooks/useCountdown'
import type { AnimeItem } from '../types/anime'

interface AnimeCardProps {
  anime: AnimeItem
  rank?: number
  safeMode: boolean
  isInMyList: boolean
  onOpenDetail: (anime: AnimeItem) => void
  onPrefetchDetail?: (anime: AnimeItem) => void
  onToggleMyList: (anime: AnimeItem) => void
}

export const AnimeCard = memo(function AnimeCard({
  anime,
  rank,
  safeMode,
  isInMyList,
  onOpenDetail,
  onPrefetchDetail,
  onToggleMyList,
}: AnimeCardProps) {
  const [revealed, setRevealed] = useState(false)
  const [imgFailed, setImgFailed] = useState(false)
  const countdown = useCountdown(anime.nextAiringEpisode?.airingAt)

  const title = getDisplayTitle(anime)
  const shouldBlur = anime.isEcchi && safeMode && !revealed
  const imageSrc =
    !imgFailed && anime.coverImage
      ? anime.coverImage
      : getPosterPlaceholderSvg(title)

  return (
    <article
      onPointerEnter={() => onPrefetchDetail?.(anime)}
      onPointerDown={() => onPrefetchDetail?.(anime)}
      className="anime-card bezel-outer stagger-item scroll-card-item group flex h-full cursor-pointer flex-col fluid-transition hover:-translate-y-1.5"
    >
      <div className="bezel-inner flex h-full flex-col overflow-hidden p-2 sm:p-2.5">
        <div className="relative overflow-hidden rounded-[calc(1.25rem-0.45rem)] bg-slate-900">
          <img
            src={imageSrc}
            alt={`${title} afişi`}
            width={240}
            height={320}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className={`aspect-[3/4] w-full object-cover fluid-transition duration-500 ${
              shouldBlur
                ? 'scale-105 blur-xl brightness-50'
                : 'group-hover:scale-[1.04]'
            }`}
          />

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#090b12] via-[#090b12]/60 to-transparent" />

          {rank !== undefined && (
            <div className="pointer-events-none absolute left-2 top-2 inline-flex items-center rounded-full border border-white/15 bg-black/80 px-2.5 py-0.5 font-display text-[11px] font-bold tracking-wider text-white whitespace-nowrap">
              #{String(rank).padStart(2, '0')}
            </div>
          )}

          {anime.averageScore !== null && (
            <div className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/80 px-2 py-0.5 text-[11px] font-semibold text-amber-300 whitespace-nowrap">
              <Star size={11} weight="fill" aria-hidden="true" />
              <span>%{anime.averageScore}</span>
            </div>
          )}

          {anime.nextAiringEpisode && countdown && (
            <div className="pointer-events-none absolute bottom-1.5 left-1.5 right-1.5 inline-flex items-center justify-between gap-1 rounded-full border border-rose-400/25 bg-black/82 px-2 py-0.5 text-[9.5px] font-medium text-rose-100 sm:bottom-2 sm:left-2 sm:right-2 sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[10px]">
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap sm:gap-1.5">
                <span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />
                {anime.nextAiringEpisode.episode}. Böl
              </span>
              <span className="inline-flex min-w-0 items-center gap-0.5 truncate text-rose-300 whitespace-nowrap sm:gap-1">
                <Clock size={10} weight="light" className="shrink-0" aria-hidden="true" />
                <span className="truncate">{countdown}</span>
              </span>
            </div>
          )}

          {shouldBlur && (
            <div className="card-action absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center">
              <span className="rounded-full border border-rose-400/40 bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-rose-200 whitespace-nowrap">
                16+ Hassas
              </span>
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border border-white/20 bg-black/85 px-3 py-1 text-[11px] font-medium text-white fluid-transition hover:bg-rose-600"
              >
                <Eye size={13} weight="light" aria-hidden="true" />
                <span>Göster</span>
              </button>
            </div>
          )}
        </div>

        <header className="mt-2.5 flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-400">
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <TelevisionSimple size={11} weight="light" aria-hidden="true" />
                {translateFormat(anime.format)}
              </span>
              <span className="truncate">
                • {anime.episodes ? `${anime.episodes} Böl` : 'Yayında'}
              </span>
            </div>

            <h3 className="mt-1">
              <button
                type="button"
                onClick={() => onOpenDetail(anime)}
                className="card-link font-display line-clamp-2 cursor-pointer text-left text-sm font-semibold leading-snug text-slate-50 fluid-transition group-hover:text-rose-300"
              >
                {title}
              </button>
            </h3>
          </div>

          <button
            type="button"
            onClick={() => onToggleMyList(anime)}
            aria-label={
              isInMyList ? `${title} listemden çıkar` : `${title} listeme ekle`
            }
            aria-pressed={isInMyList}
            className={`card-action mt-0.5 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border fluid-transition active:scale-90 ${
              isInMyList
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                : 'border-white/12 bg-white/5 text-slate-200 hover:border-rose-400/50 hover:bg-rose-500/20'
            }`}
            title={isInMyList ? 'Top 10 Listende' : 'Top 10 Listene Ekle'}
          >
            {isInMyList ? (
              <Check size={14} weight="bold" aria-hidden="true" />
            ) : (
              <Plus size={14} weight="light" aria-hidden="true" />
            )}
          </button>
        </header>

        <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
          {buildTurkishSummary(anime)}
        </p>

        <div className="mt-auto flex flex-wrap gap-1 pt-2.5">
          {anime.genres.slice(0, 2).map((genre) => (
            <span
              key={genre}
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ${
                genre === 'Ecchi'
                  ? 'border-rose-500/35 bg-rose-500/12 text-rose-200'
                  : 'border-white/10 bg-white/5 text-slate-300'
              }`}
            >
              {translateGenre(genre)}
            </span>
          ))}
        </div>
      </div>
    </article>
  )
})
