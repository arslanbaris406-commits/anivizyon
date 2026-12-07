import { Compass, MagnifyingGlass, X } from './icons'
import { memo, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { translateGenre } from '../data/turkishTaxonomy'
import {
  prefetchPopularCatalog,
  searchAniListAnime,
  searchLocalIndexInstant,
} from '../services/anilist'
import type { AnimeItem } from '../types/anime'
import { isImeComposing } from '../utils/webPlatform'
import { AnimeCard } from './AnimeCard'
import { RevealOnScroll } from './RevealOnScroll'

interface SearchExplorerProps {
  safeMode: boolean
  myListIds: Set<number>
  onOpenDetail: (anime: AnimeItem) => void
  onPrefetchDetail?: (anime: AnimeItem) => void
  onToggleMyList: (anime: AnimeItem) => void
}

const EXPLORER_GENRES = [
  '',
  'Action',
  'Fantasy',
  'Romance',
  'Comedy',
  'Mystery',
  'Psychological',
  'Ecchi',
  'Sci-Fi',
  'Sports',
]

export const SearchExplorer = memo(function SearchExplorer({
  safeMode,
  myListIds,
  onOpenDetail,
  onPrefetchDetail,
  onToggleMyList,
}: SearchExplorerProps) {
  const [query, setQuery] = useState('')
  const [selectedGenre, setSelectedGenre] = useState('')
  const [catalogTick, setCatalogTick] = useState(0)
  const [isActivated, setIsActivated] = useState(false)
  const [remoteState, setRemoteState] = useState<{
    key: string
    items: AnimeItem[]
  } | null>(null)
  const [fetchingKey, setFetchingKey] = useState<string | null>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  // Defer SearchExplorer network fetches until user scrolls near #kesfet (eliminates 5 startup GraphQL requests!)
  useEffect(() => {
    if (isActivated) return
    const el = sectionRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsActivated(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsActivated(true)
          observer.disconnect()
        }
      },
      { rootMargin: '380px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [isActivated])

  // Warm the 200-anime popular local catalog once the section is approached
  useEffect(() => {
    if (!isActivated) return
    let active = true
    void prefetchPopularCatalog().then(() => {
      if (active) setCatalogTick((t) => t + 1)
    })
    return () => {
      active = false
    }
  }, [isActivated])

  const searchKey = `${query.trim().toLowerCase()}__${selectedGenre}`
  const instantResults = useMemo(() => {
    void catalogTick
    return searchLocalIndexInstant(query, selectedGenre)
  }, [query, selectedGenre, catalogTick])

  useEffect(() => {
    if (!isActivated && !query.trim() && !selectedGenre) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    const debounceMs = query.trim().length <= 1 ? 40 : 80
    const timer = window.setTimeout(() => {
      setFetchingKey(searchKey)
      void searchAniListAnime(query, selectedGenre, controller.signal)
        .then((res) => {
          if (controller.signal.aborted) return
          setRemoteState({ key: searchKey, items: res.items })
          setFetchingKey(null)
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return
          if (!controller.signal.aborted) {
            setRemoteState({ key: searchKey, items: [] })
            setFetchingKey(null)
          }
        })
    }, debounceMs)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [isActivated, query, selectedGenre, searchKey])

  const remoteSettled = remoteState !== null && remoteState.key === searchKey
  const isWaitingForRemote = !remoteSettled || fetchingKey === searchKey

  // Always show instant popularity-sorted local matches on every keystroke; merge with remote once settled.
  // Never wipe out popular matches or flash "not found" while typing letter-by-letter!
  const results = useMemo(() => {
    if (remoteSettled) {
      if (remoteState.items.length > 0) {
        // Keep instant local matches merged in case remote returned fewer items on short prefixes
        if (remoteState.items.length >= 12 || instantResults.length === 0) {
          return remoteState.items
        }
        const merged = new Map<number, AnimeItem>()
        for (const item of remoteState.items) merged.set(item.id, item)
        for (const item of instantResults) {
          if (!merged.has(item.id)) merged.set(item.id, item)
        }
        return Array.from(merged.values()).slice(0, 15)
      }
      return instantResults
    }
    if (instantResults.length > 0) return instantResults
    if (remoteState && remoteState.items.length > 0 && query.trim().length > 0) {
      const needle = query.trim().toLowerCase()
      const stillMatching = remoteState.items.filter((item) => {
        if (selectedGenre && !item.genres.includes(selectedGenre)) return false
        const en = (item.title.english ?? '').toLowerCase()
        const ro = item.title.romaji.toLowerCase()
        return en.includes(needle) || ro.includes(needle)
      })
      if (stillMatching.length > 0) return stillMatching
    }
    return []
  }, [instantResults, query, remoteSettled, remoteState, selectedGenre])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
  }

  return (
    <section
      ref={sectionRef}
      id="kesfet"
      className="cv-section deferred-section relative z-10 mx-auto max-w-6xl scroll-mt-20 px-4 py-9 sm:py-12 md:py-14"
    >
      <RevealOnScroll>
        <div className="mb-5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/35 bg-cyan-500/12 px-3 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-200">
            <Compass size={12} weight="light" aria-hidden="true" />
            Akıllı Katalog Arama
          </span>
          <h2 className="font-display mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Anime Keşfet ve Filtrele
          </h2>
          <p className="mt-1 max-w-2xl text-xs text-slate-300 sm:text-sm">
            Tek harfle bile yazmaya başla (<code className="text-rose-300">a</code>,{' '}
            <code className="text-rose-300">jjk</code>,{' '}
            <code className="text-rose-300">kny</code>,{' '}
            <code className="text-rose-300">dxd</code>): yazdığın anda en ünlü ana seriler gelir, devam sezonları detay içinde yer alır.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bezel-outer mb-4"
          role="search"
          aria-label="Anime arama formu"
        >
          <div className="bezel-inner flex flex-col gap-2 p-2.5 sm:flex-row sm:items-center">
            <label htmlFor="anime-search-input" className="sr-only">
              Anime adı ara
            </label>
            <div className="relative flex flex-1 items-center">
              <MagnifyingGlass
                size={16}
                weight="light"
                aria-hidden="true"
                className="pointer-events-none absolute left-3 text-slate-400"
              />
              <input
                id="anime-search-input"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && isImeComposing(e)) {
                    e.preventDefault()
                  }
                }}
                placeholder="Örn: jjk, kny, opm, naruto, dxd..."
                className="min-h-[40px] w-full rounded-lg bg-white/[0.05] pl-9 pr-9 text-xs text-white placeholder:text-slate-500 focus:outline-none sm:text-sm"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Aramayı temizle"
                  className="absolute right-2 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X size={13} weight="light" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="submit"
              className="min-h-[40px] cursor-pointer rounded-lg bg-gradient-to-r from-rose-600 to-violet-600 px-5 py-1.5 text-xs font-semibold text-white fluid-transition hover:opacity-95"
            >
              {isWaitingForRemote && results.length === 0 ? 'Aranıyor...' : 'Ara'}
            </button>
          </div>
        </form>

        <div className="no-scrollbar mb-5 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:mb-6 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {EXPLORER_GENRES.map((genre) => {
            const active = selectedGenre === genre
            return (
              <button
                key={genre || 'all'}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedGenre(genre)}
                className={`min-h-[34px] cursor-pointer rounded-lg border px-3.5 py-1 text-xs font-medium fluid-transition whitespace-nowrap ${
                  active
                    ? 'border-rose-500/70 bg-rose-600 text-white shadow-sm'
                    : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {genre ? translateGenre(genre) : 'Tüm Türler'}
              </button>
            )
          })}
        </div>
      </RevealOnScroll>

      {isWaitingForRemote && results.length === 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[340px] animate-pulse rounded-xl border border-white/8 bg-white/[0.03]"
            />
          ))}
        </div>
      ) : remoteSettled && results.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-5 py-10 text-center">
          <p className="font-display text-base font-semibold text-white">
            Aramana uygun sonuç bulunamadı.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Farklı bir yazım dene veya tür filtresini “Tüm Türler” olarak sıfırla.
          </p>
        </div>
      ) : (
        <div className="stagger-grid grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
          {results.slice(0, 15).map((anime) => (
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
      )}
    </section>
  )
})
