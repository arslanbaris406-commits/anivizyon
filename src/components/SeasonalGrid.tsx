import { FunnelSimple, Television } from './icons'
import { memo, useMemo, useState } from 'react'
import type { AnimeItem } from '../types/anime'
import { AnimeCard } from './AnimeCard'
import { RevealOnScroll } from './RevealOnScroll'

interface SeasonalGridProps {
  items: AnimeItem[]
  loading: boolean
  safeMode: boolean
  myListIds: Set<number>
  onOpenDetail: (anime: AnimeItem) => void
  onPrefetchDetail?: (anime: AnimeItem) => void
  onToggleMyList: (anime: AnimeItem) => void
}

type FilterMode = 'all' | 'countdown' | 'high-score' | 'tv'
type SortMode = 'popularity' | 'score' | 'soonest'

const FILTER_OPTIONS: Array<{ id: FilterMode; label: string }> = [
  { id: 'all', label: 'Tümü' },
  { id: 'countdown', label: 'Geri Sayımlılar' },
  { id: 'high-score', label: 'Puan %80+' },
  { id: 'tv', label: 'TV Serileri' },
]

export const SeasonalGrid = memo(function SeasonalGrid({
  items,
  loading,
  safeMode,
  myListIds,
  onOpenDetail,
  onPrefetchDetail,
  onToggleMyList,
}: SeasonalGridProps) {
  const [filterMode, setFilterMode] = useState<FilterMode>('all')
  const [sortMode, setSortMode] = useState<SortMode>('popularity')
  const [showAll, setShowAll] = useState(false)

  const filtered = useMemo(() => {
    const base = items.filter((item) => {
      if (filterMode === 'countdown') return Boolean(item.nextAiringEpisode)
      if (filterMode === 'high-score') return (item.averageScore ?? 0) >= 80
      if (filterMode === 'tv') return item.format === 'TV'
      return true
    })

    return [...base].sort((a, b) => {
      if (sortMode === 'score') {
        return (b.averageScore ?? 0) - (a.averageScore ?? 0)
      }
      if (sortMode === 'soonest') {
        const aTime = a.nextAiringEpisode?.airingAt ?? Number.MAX_SAFE_INTEGER
        const bTime = b.nextAiringEpisode?.airingAt ?? Number.MAX_SAFE_INTEGER
        return aTime - bTime
      }
      return b.popularity - a.popularity
    })
  }, [items, filterMode, sortMode])

  const visibleItems = showAll ? filtered : filtered.slice(0, 10)

  return (
    <section
      id="yayinda"
      className="relative z-10 mx-auto max-w-6xl scroll-mt-20 px-4 py-9 sm:py-12 md:py-14"
    >
      <RevealOnScroll>
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/35 bg-cyan-500/12 px-3 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-200">
              <Television size={12} weight="light" aria-hidden="true" />
              Güncel Yayın Akışı
            </span>
            <h2 className="font-display mt-2.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Şu An Yayınlanan Animeler
            </h2>
            <p className="mt-1.5 max-w-xl text-xs text-slate-300 sm:text-sm">
              Yeni bölümü beklenen serileri Türkiye saatine göre canlı geri sayımlarla tek ekranda takip et. Kartın üstüne tıklayarak detayları açabilirsin.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="seasonal-sort" className="sr-only">
              Sıralama ölçütü
            </label>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/5 px-3.5 py-1.5 text-xs text-slate-300">
              <FunnelSimple size={14} weight="light" aria-hidden="true" />
              <select
                id="seasonal-sort"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="cursor-pointer bg-transparent text-xs font-medium text-white outline-none"
              >
                <option value="popularity" className="bg-[#0f1320]">
                  Popülerliğe Göre
                </option>
                <option value="score" className="bg-[#0f1320]">
                  Puana Göre
                </option>
                <option value="soonest" className="bg-[#0f1320]">
                  En Yakın Bölüme Göre
                </option>
              </select>
            </div>
          </div>
        </div>

        <div className="no-scrollbar mb-5 flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:mb-6 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {FILTER_OPTIONS.map((opt) => {
            const active = filterMode === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterMode(opt.id)}
                aria-pressed={active}
                className={`min-h-[36px] cursor-pointer rounded-full border px-3.5 py-1 text-xs font-semibold fluid-transition whitespace-nowrap ${
                  active
                    ? 'border-rose-500/60 bg-rose-600 text-white'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </RevealOnScroll>

      {loading && items.length === 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[340px] animate-pulse rounded-[1.25rem] border border-white/8 bg-white/[0.03]"
            />
          ))}
        </div>
      ) : (
        <>
          <div className="stagger-grid grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
            {visibleItems.map((anime) => (
              <AnimeCard
                key={anime.id}
                anime={anime}
                safeMode={safeMode}
                isInMyList={myListIds.has(anime.id)}
                onOpenDetail={onOpenDetail}
                onPrefetchDetail={onPrefetchDetail}
                onToggleMyList={onToggleMyList}
              />
            ))}
          </div>

          {filtered.length > 10 && (
            <div className="mt-7 flex justify-center">
              <button
                type="button"
                onClick={() => setShowAll((prev) => !prev)}
                className="min-h-[40px] cursor-pointer rounded-full border border-white/15 bg-white/6 px-5 py-2 text-xs font-semibold text-white fluid-transition hover:bg-white/12"
              >
                {showAll
                  ? 'Daha Az Göster'
                  : `Tümünü Göster (${filtered.length} Anime)`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
})
