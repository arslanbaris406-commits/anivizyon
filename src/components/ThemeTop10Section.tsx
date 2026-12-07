import { Crown, Eye, EyeSlash, Medal } from './icons'
import { memo, useRef, useState, type KeyboardEvent } from 'react'
import { THEME_COLLECTIONS } from '../data/turkishTaxonomy'
import type { AnimeItem, ThemeCollectionId } from '../types/anime'
import { AnimeCard } from './AnimeCard'
import { RevealOnScroll } from './RevealOnScroll'

interface ThemeTop10SectionProps {
  activeTheme: ThemeCollectionId
  onSelectTheme: (themeId: ThemeCollectionId) => void
  items: AnimeItem[]
  loading: boolean
  safeMode: boolean
  onToggleSafeMode: () => void
  myListIds: Set<number>
  onOpenDetail: (anime: AnimeItem) => void
  onPrefetchDetail?: (anime: AnimeItem) => void
  onToggleMyList: (anime: AnimeItem) => void
}

export const ThemeTop10Section = memo(function ThemeTop10Section({
  activeTheme,
  onSelectTheme,
  items,
  loading,
  safeMode,
  onToggleSafeMode,
  myListIds,
  onOpenDetail,
  onPrefetchDetail,
  onToggleMyList,
}: ThemeTop10SectionProps) {
  const [listLimit, setListLimit] = useState<10 | 20>(10)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const activeMeta =
    THEME_COLLECTIONS.find((c) => c.id === activeTheme) ?? THEME_COLLECTIONS[0]

  const selectAndScrollTab = (index: number) => {
    const next = THEME_COLLECTIONS[index]
    if (!next) return
    onSelectTheme(next.id)
    const btn = tabRefs.current[index]
    if (btn) {
      btn.focus()
      btn.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
      })
    }
  }

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const count = THEME_COLLECTIONS.length
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      selectAndScrollTab((index + 1) % count)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      selectAndScrollTab((index - 1 + count) % count)
    } else if (event.key === 'Home') {
      event.preventDefault()
      selectAndScrollTab(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      selectAndScrollTab(count - 1)
    }
  }

  const displayedCount = Math.min(listLimit, items.length || listLimit)
  const themeTitleWithCount =
    listLimit === 20
      ? activeMeta.title.replace(/10/g, '20')
      : activeMeta.title
  const themeDescriptionWithCount =
    listLimit === 20
      ? activeMeta.description.replace(/10/g, '20')
      : activeMeta.description

  return (
    <section
      id="top10"
      className="cv-section deferred-section relative z-10 mx-auto max-w-6xl scroll-mt-20 px-4 py-9 sm:py-12 md:py-14"
    >
      <RevealOnScroll>
        <div className="mb-5 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/12 px-3 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-200">
              <Crown size={12} weight="light" aria-hidden="true" />
              Tematik Sıralamalar
            </span>
            <h2 className="font-display mt-2.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Temaya Göre En İyi {listLimit} Listeleri
            </h2>
            <p className="mt-1.5 max-w-xl text-xs text-slate-300 sm:text-sm">
              Temayı ve liste boyutunu seç (Top 10 veya Top 20), öne çıkan ana serileri gör ve karta tıklayarak sezonları incele.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Top 10 / Top 20 Toggle */}
            <div
              role="group"
              aria-label="Liste boyutu seçimi"
              className="inline-flex rounded-lg border border-white/15 bg-white/[0.04] p-0.5"
            >
              <button
                type="button"
                aria-pressed={listLimit === 10}
                onClick={() => setListLimit(10)}
                className={`min-h-[34px] cursor-pointer rounded-md px-3 text-xs font-semibold fluid-transition ${
                  listLimit === 10
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                En İyi 10
              </button>
              <button
                type="button"
                aria-pressed={listLimit === 20}
                onClick={() => setListLimit(20)}
                className={`min-h-[34px] cursor-pointer rounded-md px-3 text-xs font-semibold fluid-transition ${
                  listLimit === 20
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                En İyi 20
              </button>
            </div>

            {activeMeta.sensitive && (
              <button
                type="button"
                onClick={onToggleSafeMode}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-200 fluid-transition hover:bg-white/12"
              >
                {safeMode ? (
                  <Eye size={15} weight="light" aria-hidden="true" />
                ) : (
                  <EyeSlash size={15} weight="light" aria-hidden="true" />
                )}
                <span>
                  {safeMode
                    ? '16+ Bulanıklığı Kapat'
                    : '16+ Afişleri Bulanıklaştır'}
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="border-b border-white/10">
          <div
            role="tablist"
            aria-label="Top liste tema kategorileri"
            className="tab-scroller pb-1"
          >
            {THEME_COLLECTIONS.map((theme, idx) => {
              const selected = theme.id === activeTheme
              const label =
                listLimit === 20
                  ? theme.shortLabel.replace(/10/g, '20')
                  : theme.shortLabel
              return (
                <button
                  key={theme.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${theme.id}`}
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => selectAndScrollTab(idx)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className="genre-tab min-h-[42px] cursor-pointer px-3.5 py-2.5 text-xs font-medium text-slate-400 fluid-transition hover:text-slate-100 sm:text-sm"
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      </RevealOnScroll>

      <div
        key={`${activeTheme}-${listLimit}`}
        role="tabpanel"
        aria-labelledby={`tab-${activeTheme}`}
        tabIndex={0}
        className="panel-animate mt-5 outline-none"
      >
        <div className="bezel-outer mb-5">
          <div className="bezel-inner flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-rose-300">
                <Medal size={13} weight="light" aria-hidden="true" />
                {activeMeta.eyebrow}
              </span>
              <h3 className="font-display mt-0.5 text-lg font-bold text-white sm:text-xl">
                {themeTitleWithCount}
              </h3>
              <p className="mt-1 max-w-2xl text-xs text-slate-300 sm:text-sm">
                {themeDescriptionWithCount}
              </p>
            </div>
            <div className="shrink-0 rounded-xl border border-rose-500/25 bg-gradient-to-br from-rose-500/15 to-violet-500/15 px-4 py-2 text-center">
              <div className="font-display text-lg font-extrabold text-white">
                TOP {displayedCount}
              </div>
              <div className="text-[10px] text-slate-300">
                Popülerlik &amp; Puan
              </div>
            </div>
          </div>
        </div>

        {loading && items.length === 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: listLimit }).map((_, idx) => (
              <div
                key={idx}
                className="h-[340px] animate-pulse rounded-xl border border-white/8 bg-white/[0.03]"
              />
            ))}
          </div>
        ) : (
          <div className="stagger-grid grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
            {items.slice(0, listLimit).map((anime, index) => (
              <AnimeCard
                key={anime.id}
                anime={anime}
                rank={index + 1}
                safeMode={safeMode}
                isInMyList={myListIds.has(anime.id)}
                onOpenDetail={onOpenDetail}
                onPrefetchDetail={onPrefetchDetail}
                onToggleMyList={onToggleMyList}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
})
