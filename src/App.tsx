import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Check } from './components/icons'
import { Footer } from './components/Footer'
import { HeroShowcase } from './components/HeroShowcase'
import { Navbar } from './components/Navbar'
import { SeasonalGrid } from './components/SeasonalGrid'
import { SnowfallOverlay } from './components/SnowfallOverlay'
import { getSiteThemeMeta, type SiteThemeId } from './data/themes'
import { getDisplayTitle } from './data/turkishTaxonomy'
import {
  fetchModalHydratedBundle,
  fetchSeasonalAiring,
  fetchThemeTopList,
  getKnownAnimeById,
} from './services/anilist'
import {
  fetchAuthMe,
  fetchCloudUserData,
  logoutGoogleSession,
  saveCloudUserData,
  type AuthUser,
} from './services/authApi'
import {
  deleteSharedComment,
  fetchSharedCommunity,
  getOrCreateVoterToken,
  postSharedComment,
  reportUniqueVisitOncePerDay,
  toggleSharedPollVote,
  toggleSharedVibeVote,
  type SharedCommunitySnapshot,
} from './services/communityApi'
import type {
  AnimeItem,
  AppView,
  CommunityComment,
  ExploreSubMode,
  HubTabId,
  ThemeCollectionId,
  VibeTagId,
  WatchProgressEntry,
  WatchStatus,
} from './types/anime'
import { isSlowNetwork } from './utils/webPlatform'

const loadAnimeDetailModal = () => import('./components/AnimeDetailModal')
const AnimeDetailModal = lazy(loadAnimeDetailModal)
const loadDiscoveryHub = () => import('./components/DiscoveryHub')
const DiscoveryHub = lazy(loadDiscoveryHub)
const loadThemeTop10Section = () =>
  import('./components/ThemeTop10Section').then((m) => ({ default: m.ThemeTop10Section }))
const ThemeTop10Section = lazy(loadThemeTop10Section)
const loadCommunityHub = () =>
  import('./components/CommunityHub').then((m) => ({ default: m.CommunityHub }))
const CommunityHub = lazy(loadCommunityHub)
const loadSearchExplorer = () =>
  import('./components/SearchExplorer').then((m) => ({ default: m.SearchExplorer }))
const SearchExplorer = lazy(loadSearchExplorer)
const EMPTY_ANIME_LIST: AnimeItem[] = []
const EMPTY_COMMENTS: CommunityComment[] = []

const STORAGE_KEYS = {
  theme: 'anivizyon_theme_v2',
  safeMode: 'anivizyon_safe_mode_v2',
  snowEnabled: 'anivizyon_snow_v1',
  myList: 'anivizyon_my_list_v1',
  watchProgress: 'anivizyon_watch_progress_v1',
  votes: 'anivizyon_poll_votes_v1',
  customPollAnimes: 'anivizyon_poll_custom_anime_v1',
  comments: 'anivizyon_comments_v1',
  vibes: 'anivizyon_vibe_counts_v1',
  userVibeVotes: 'anivizyon_user_vibe_votes_v1',
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Gracefully ignore storage quota errors so React never crashes
  }
}

// Store compact card fields in myList so localStorage stays tiny & fast
function toCompactListAnime(anime: AnimeItem): AnimeItem {
  return {
    id: anime.id,
    title: anime.title,
    turkishTagline: anime.turkishTagline,
    description: '',
    coverImage: anime.coverImage,
    bannerImage: anime.bannerImage,
    averageScore: anime.averageScore,
    popularity: anime.popularity,
    episodes: anime.episodes,
    duration: anime.duration,
    format: anime.format,
    status: anime.status,
    season: anime.season,
    seasonYear: anime.seasonYear,
    genres: anime.genres,
    tags: [],
    studios: anime.studios,
    isEcchi: anime.isEcchi,
    nextAiringEpisode: anime.nextAiringEpisode,
    trailerId: anime.trailerId,
    trailerSite: anime.trailerSite,
    externalLinks: [],
    recommendations: [],
    relations: [],
  }
}

function hydrateCompactPollAnime(raw: Partial<AnimeItem>): AnimeItem | null {
  if (!raw || typeof raw.id !== 'number' || !raw.title) return null
  return {
    id: raw.id,
    title: {
      romaji: raw.title.romaji ?? 'Anime',
      english: raw.title.english ?? null,
      native: raw.title.native ?? null,
    },
    description: '',
    coverImage: raw.coverImage ?? '',
    bannerImage: raw.bannerImage ?? null,
    averageScore: raw.averageScore ?? null,
    popularity: raw.popularity ?? 0,
    episodes: raw.episodes ?? null,
    duration: raw.duration ?? null,
    format: raw.format ?? null,
    status: raw.status ?? null,
    season: null,
    seasonYear: raw.seasonYear ?? null,
    genres: Array.isArray(raw.genres) ? raw.genres : [],
    tags: [],
    studios: Array.isArray(raw.studios) ? raw.studios : [],
    isEcchi: Boolean(raw.isEcchi),
    nextAiringEpisode: null,
    trailerId: null,
    trailerSite: null,
    externalLinks: [],
    recommendations: [],
    relations: [],
  }
}

function scrollToExactHomeSection(sectionId: string): void {
  if (sectionId === 'vitrin') {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    return
  }
  const el = document.getElementById(sectionId)
  if (!el) return
  const headerH = document.querySelector<HTMLElement>('.site-header')?.offsetHeight ?? 60
  const targetTop = Math.max(0, el.getBoundingClientRect().top + window.scrollY - headerH - 10)
  window.scrollTo({ top: targetTop, behavior: 'smooth' })

  if (sectionId === 'kesfet' && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    window.setTimeout(() => {
      document.getElementById('anime-search-input')?.focus({ preventScroll: true })
    }, 320)
  }
}

function NearViewportMount({
  id,
  minHeightClass,
  forceMount,
  children,
}: {
  id: string
  minHeightClass: string
  forceMount: boolean
  children: React.ReactNode
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(forceMount)
  const isMounted = mounted || forceMount

  useEffect(() => {
    if (isMounted) return
    const el = hostRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setMounted(true)
          observer.disconnect()
        }
      },
      { rootMargin: '420px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [isMounted])

  if (isMounted) {
    return (
      <Suspense
        fallback={
          <section id={id} className={`cv-section mx-auto ${minHeightClass} max-w-6xl px-4 py-10`} />
        }
      >
        {children}
      </Suspense>
    )
  }

  return (
    <div
      ref={hostRef}
      id={id}
      className={`cv-section mx-auto ${minHeightClass} max-w-6xl px-4 py-10`}
    />
  )
}

export function App() {
  const [voterToken] = useState<string>(() => getOrCreateVoterToken())
  const [serverSessionKey, setServerSessionKey] = useState<string | null>(null)
  const effectiveSessionKey = serverSessionKey ?? voterToken
  const [seasonalItems, setSeasonalItems] = useState<AnimeItem[]>([])
  const [seasonalLoading, setSeasonalLoading] = useState(true)

  const [activeTheme, setActiveTheme] = useState<ThemeCollectionId>('sezon')
  const [themeCache, setThemeCache] = useState<
    Partial<Record<ThemeCollectionId, AnimeItem[]>>
  >({})

  const [siteTheme, setSiteTheme] = useState<SiteThemeId>(() => {
    const saved = readStorage<string>(STORAGE_KEYS.theme, 'amoled')
    if (
      saved === 'cinema' ||
      saved === 'cyberpunk' ||
      saved === 'sakura' ||
      saved === 'amoled'
    ) {
      return saved
    }
    return 'amoled'
  })
  const [safeMode, setSafeMode] = useState<boolean>(() =>
    readStorage(STORAGE_KEYS.safeMode, false),
  )
  const [snowEnabled, setSnowEnabled] = useState<boolean>(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    return readStorage(STORAGE_KEYS.snowEnabled, !prefersReduced)
  })
  const [myList, setMyList] = useState<AnimeItem[]>(() => {
    const saved = readStorage<unknown>(STORAGE_KEYS.myList, [])
    if (!Array.isArray(saved)) return []
    return saved
      .filter(
        (item): item is AnimeItem =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as AnimeItem).id === 'number' &&
          Boolean((item as AnimeItem).title),
      )
      .slice(0, 30)
      .map(toCompactListAnime)
  })
  const [watchProgress, setWatchProgress] = useState<
    Record<number, WatchProgressEntry>
  >(() => readStorage(STORAGE_KEYS.watchProgress, {}))
  const [activeView, setActiveView] = useState<AppView>('home')
  const [activeHubTab, setActiveHubTab] = useState<HubTabId>('schedule')
  const [castInitialAnimeId, setCastInitialAnimeId] = useState<number | null>(null)
  const [exploreSubMode, setExploreSubMode] = useState<ExploreSubMode>('compare')
  const [exploreStudioName, setExploreStudioName] = useState<string | null>(null)
  const [hubMounted, setHubMounted] = useState(false)
  const homeViewRef = useRef<HTMLDivElement>(null)
  const hubViewRef = useRef<HTMLDivElement>(null)
  const pendingScrollSectionRef = useRef<string | null>(null)
  const [sharedPollVoters, setSharedPollVoters] = useState<
    Record<string, string[]>
  >({})
  const [customPollAnimes, setCustomPollAnimes] = useState<
    Record<number, AnimeItem>
  >(() => readStorage(STORAGE_KEYS.customPollAnimes, {}))
  const [lastVotedAnimeId, setLastVotedAnimeId] = useState<number | null>(null)
  const [userVotes, setUserVotes] = useState<Record<number, boolean>>(() =>
    readStorage(STORAGE_KEYS.votes, {}),
  )
  const [comments, setComments] = useState<CommunityComment[]>(() =>
    readStorage(STORAGE_KEYS.comments, EMPTY_COMMENTS),
  )
  const [vibeCounts, setVibeCounts] = useState<
    Record<number, Partial<Record<VibeTagId, number>>>
  >(() => readStorage(STORAGE_KEYS.vibes, {}))
  const [userVibeVotes, setUserVibeVotes] = useState<
    Record<number, Partial<Record<VibeTagId, boolean>>>
  >(() => readStorage(STORAGE_KEYS.userVibeVotes, {}))

  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [selectedAnime, setSelectedAnime] = useState<AnimeItem | null>(null)
  const [modalWarmed, setModalWarmed] = useState(false)
  const [belowFoldForced, setBelowFoldForced] = useState(false)
  const [authUser, setAuthUser] = useState<AuthUser | null>(null)
  const cloudHydratedRef = useRef(false)
  const skipNextCloudPushRef = useRef(false)

  // Warm-preload interactive chunks right after initial paint so every click opens in 0ms
  useEffect(() => {
    let cancelled = false
    const warm = () => {
      void loadAnimeDetailModal().then(() => {
        if (!cancelled) setModalWarmed(true)
      })
      if (!isSlowNetwork()) {
        void loadDiscoveryHub()
        void loadThemeTop10Section()
        void loadCommunityHub()
        void loadSearchExplorer()
      }
    }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(warm, { timeout: 500 })
      return () => {
        cancelled = true
        window.cancelIdleCallback(id)
      }
    }
    const timer = globalThis.setTimeout(warm, 220)
    return () => {
      cancelled = true
      globalThis.clearTimeout(timer)
    }
  }, [])

  // Only warm JS chunk + browser image cache on hover (ZERO AniList API burst -> prevents HTTP 429 bans!)
  const handlePrefetchAnime = useCallback((anime: AnimeItem) => {
    void loadAnimeDetailModal()
    if (anime.bannerImage && /^https?:\/\//.test(anime.bannerImage)) {
      const bannerPreload = new Image()
      bannerPreload.decoding = 'async'
      bannerPreload.src = anime.bannerImage
    }
    if (anime.coverImage && /^https?:\/\//.test(anime.coverImage)) {
      const coverPreload = new Image()
      coverPreload.decoding = 'async'
      coverPreload.src = anime.coverImage
    }
  }, [])

  const lastSnapshotJsonRef = useRef<string>('')
  const myListRef = useRef<AnimeItem[]>(myList)
  const watchProgressRef = useRef<Record<number, WatchProgressEntry>>(watchProgress)
  useEffect(() => {
    myListRef.current = myList
  }, [myList])
  useEffect(() => {
    watchProgressRef.current = watchProgress
  }, [watchProgress])

  const showToast = useCallback((message: string) => {
    setToastMsg(message)
  }, [])

  // Handle Google OAuth return status + hydrate signed-in user & cloud list sync
  useEffect(() => {
    let active = true
    const params = new URLSearchParams(window.location.search)
    const authStatus = params.get('auth')
    if (authStatus) {
      params.delete('auth')
      const nextUrl =
        window.location.pathname +
        (params.toString() ? `?${params.toString()}` : '') +
        window.location.hash
      window.history.replaceState({}, '', nextUrl)

      if (authStatus === 'ok') {
        showToast('Google hesabınla giriş yapıldı!')
      } else if (authStatus === 'unconfigured') {
        showToast('Google giriş anahtarları henüz Vercel ortam değişkenlerine eklenmemiş.')
      } else if (authStatus === 'error') {
        showToast('Google girişi tamamlanamadı, tekrar dene.')
      }
    }

    void fetchAuthMe().then(async (me) => {
      if (!active) return
      setAuthUser(me.user)
      if (!me.user) {
        cloudHydratedRef.current = false
        return
      }

      const cloud = await fetchCloudUserData()
      if (!active) return
      const localList = myListRef.current
      const localProg = watchProgressRef.current

      if (cloud && (cloud.myList.length > 0 || Object.keys(cloud.watchProgress).length > 0)) {
        const mergedMap = new Map<number, AnimeItem>()
        for (const raw of cloud.myList) {
          const hydrated = hydrateCompactPollAnime(raw)
          if (hydrated) mergedMap.set(hydrated.id, hydrated)
        }
        let hadLocalExtras = false
        for (const localItem of localList) {
          if (!mergedMap.has(localItem.id) && mergedMap.size < 30) {
            mergedMap.set(localItem.id, localItem)
            hadLocalExtras = true
          }
        }
        const mergedList = Array.from(mergedMap.values()).slice(0, 30)

        const mergedProg: Record<number, WatchProgressEntry> = { ...localProg }
        for (const [idStr, entry] of Object.entries(cloud.watchProgress ?? {})) {
          const numId = Number(idStr)
          const prev = mergedProg[numId]
          if (!prev || entry.updatedAt >= prev.updatedAt) {
            mergedProg[numId] = entry
          } else {
            hadLocalExtras = true
          }
        }

        skipNextCloudPushRef.current = !hadLocalExtras
        cloudHydratedRef.current = true
        setMyList(mergedList)
        setWatchProgress(mergedProg)
        if (hadLocalExtras) {
          void saveCloudUserData(mergedList, mergedProg)
        }
      } else {
        cloudHydratedRef.current = true
        if (localList.length > 0 || Object.keys(localProg).length > 0) {
          void saveCloudUserData(localList, localProg)
        }
      }
    })

    return () => {
      active = false
    }
  }, [showToast])

  // Debounced cloud sync whenever signed-in user updates their list or episode progress
  useEffect(() => {
    if (!authUser || !cloudHydratedRef.current) return
    if (skipNextCloudPushRef.current) {
      skipNextCloudPushRef.current = false
      return
    }
    const timer = window.setTimeout(() => {
      void saveCloudUserData(myList, watchProgress)
    }, 850)
    return () => window.clearTimeout(timer)
  }, [authUser, myList, watchProgress])

  const handleSignOut = useCallback(() => {
    void logoutGoogleSession().then((ok) => {
      if (ok) {
        cloudHydratedRef.current = false
        setAuthUser(null)
        showToast('Hesabından çıkış yapıldı.')
      }
    })
  }, [showToast])

  const applySharedSnapshot = useCallback(
    (snapshot: SharedCommunitySnapshot | null) => {
      if (!snapshot) return
      if (snapshot.error) {
        showToast(snapshot.error)
        return
      }

      const serialized = JSON.stringify(snapshot)
      if (serialized === lastSnapshotJsonRef.current) return
      lastSnapshotJsonRef.current = serialized

      const activeKey = snapshot.mySessionKey || serverSessionKey || voterToken
      if (snapshot.mySessionKey && snapshot.mySessionKey !== serverSessionKey) {
        setServerSessionKey(snapshot.mySessionKey)
      }

      setSharedPollVoters(snapshot.pollVoters ?? {})
      if (snapshot.pollCustomAnime && typeof snapshot.pollCustomAnime === 'object') {
        setCustomPollAnimes((prev) => {
          let changed = false
          const next = { ...prev }
          for (const raw of Object.values(snapshot.pollCustomAnime ?? {})) {
            const hydrated = hydrateCompactPollAnime(raw)
            if (hydrated && !next[hydrated.id]) {
              next[hydrated.id] = hydrated
              changed = true
            }
          }
          return changed ? next : prev
        })
      }
      const nextUserVotes: Record<number, boolean> = {}
      for (const [idStr, voters] of Object.entries(snapshot.pollVoters ?? {})) {
        if (voters.includes(activeKey)) {
          nextUserVotes[Number(idStr)] = true
        }
      }
      setUserVotes(nextUserVotes)

      const nextCounts: Record<number, Partial<Record<VibeTagId, number>>> = {}
      const nextUserVibes: Record<
        number,
        Partial<Record<VibeTagId, boolean>>
      > = {}
      for (const [idStr, vibeMap] of Object.entries(snapshot.vibeVoters ?? {})) {
        const animeId = Number(idStr)
        nextCounts[animeId] = {}
        nextUserVibes[animeId] = {}
        for (const [vibeKey, voters] of Object.entries(vibeMap ?? {})) {
          const vk = vibeKey as VibeTagId
          const list = voters ?? []
          nextCounts[animeId][vk] = list.length
          if (list.includes(activeKey)) {
            nextUserVibes[animeId][vk] = true
          }
        }
      }
      setVibeCounts(nextCounts)
      setUserVibeVotes(nextUserVibes)

      if (Array.isArray(snapshot.comments)) {
        setComments(snapshot.comments)
      }
    },
    [serverSessionKey, voterToken, showToast],
  )

  // Defer non-critical community sync & visit beacon slightly so Hero LCP + seasonal API get 100% startup bandwidth
  useEffect(() => {
    let active = true
    const syncCommunity = async (background = false) => {
      const snapshot = await fetchSharedCommunity(background)
      if (active && snapshot) {
        applySharedSnapshot(snapshot)
      }
    }
    const initTimer = window.setTimeout(() => {
      if (!active) return
      void reportUniqueVisitOncePerDay()
      void syncCommunity(false)
    }, 350)
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        void syncCommunity(true)
      }
    }, 35_000)
    const onFocus = () => {
      void syncCommunity(true)
    }
    window.addEventListener('focus', onFocus)
    return () => {
      active = false
      window.clearTimeout(initTimer)
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [applySharedSnapshot])

  // Network-aware idle prefetch: skip heavy chunks on slow connections (2g/3g/Save-Data)
  useEffect(() => {
    if (isSlowNetwork()) return
    const startPrefetch = () => {
      void loadAnimeDetailModal()
    }
    const ric = globalThis.requestIdleCallback
    const cic = globalThis.cancelIdleCallback
    if (typeof ric === 'function' && typeof cic === 'function') {
      const idleId = ric(startPrefetch, { timeout: 2500 })
      return () => cic(idleId)
    }
    const timer = globalThis.setTimeout(startPrefetch, 1400)
    return () => globalThis.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!toastMsg) return
    const timer = window.setTimeout(() => setToastMsg(null), 2400)
    return () => window.clearTimeout(timer)
  }, [toastMsg])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.theme, siteTheme)
    document.documentElement.dataset.theme = siteTheme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', getSiteThemeMeta(siteTheme).metaColor)
    }
  }, [siteTheme])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.safeMode, safeMode)
  }, [safeMode])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.snowEnabled, snowEnabled)
  }, [snowEnabled])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.myList, myList)
  }, [myList])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.watchProgress, watchProgress)
  }, [watchProgress])

  // Manage inert + keyboard focus when toggling cached SPA views (faster-spa-view-transitions)
  useEffect(() => {
    const homeEl = homeViewRef.current
    const hubEl = hubViewRef.current

    if (activeView === 'home') {
      homeEl?.removeAttribute('inert')
      hubEl?.setAttribute('inert', '')
      const targetId = pendingScrollSectionRef.current
      if (targetId) {
        pendingScrollSectionRef.current = null
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            scrollToExactHomeSection(targetId)
          })
        })
      }
    } else {
      homeEl?.setAttribute('inert', '')
      hubEl?.removeAttribute('inert')
      window.scrollTo({ top: 0, behavior: 'instant' })
      requestAnimationFrame(() => {
        hubEl?.focus({ preventScroll: true })
      })
    }
  }, [activeView, activeHubTab])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.votes, userVotes)
  }, [userVotes])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.customPollAnimes, customPollAnimes)
  }, [customPollAnimes])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.comments, comments)
  }, [comments])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.vibes, vibeCounts)
  }, [vibeCounts])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.userVibeVotes, userVibeVotes)
  }, [userVibeVotes])

  useEffect(() => {
    let active = true
    void fetchSeasonalAiring().then((result) => {
      if (!active) return
      setSeasonalItems(result.items)
      setSeasonalLoading(false)
      // Reuse already-fetched seasonal items for the default 'sezon' Top10 tab (eliminates duplicate startup API call!)
      if (result.items.length > 0) {
        setThemeCache((prev) => (prev.sezon ? prev : { ...prev, sezon: result.items }))
      }
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (themeCache[activeTheme]) return
    // Wait for primary seasonal fetch instead of firing a duplicate 'sezon' GraphQL request on startup
    if (activeTheme === 'sezon' && seasonalLoading) return
    let active = true
    void fetchThemeTopList(activeTheme).then((result) => {
      if (!active) return
      setThemeCache((prev) => ({ ...prev, [activeTheme]: result.items }))
    })
    return () => {
      active = false
    }
  }, [activeTheme, themeCache, seasonalLoading])

  const themeLoading = !themeCache[activeTheme]
  const myListIds = useMemo(
    () => new Set(myList.map((item) => item.id)),
    [myList],
  )

  const upcomingList = useMemo(() => {
    return seasonalItems
      .filter((item) => Boolean(item.nextAiringEpisode))
      .sort(
        (a, b) =>
          (a.nextAiringEpisode?.airingAt ?? Number.MAX_SAFE_INTEGER) -
          (b.nextAiringEpisode?.airingAt ?? Number.MAX_SAFE_INTEGER),
      )
  }, [seasonalItems])

  const spotlightList = useMemo(() => {
    return [...seasonalItems]
      .sort((a, b) => {
        const scoreDiff = (b.averageScore ?? 0) - (a.averageScore ?? 0)
        if (scoreDiff !== 0) return scoreDiff
        return b.popularity - a.popularity
      })
      .slice(0, 5)
  }, [seasonalItems])

  const pollCandidates = useMemo(() => {
    const map = new Map<number, AnimeItem>()
    for (const anime of seasonalItems.slice(0, 10)) {
      map.set(anime.id, anime)
    }
    for (const anime of Object.values(customPollAnimes)) {
      if (!map.has(anime.id)) {
        map.set(anime.id, anime)
      }
    }
    return Array.from(map.values()).map((anime) => {
      const serverVoters = sharedPollVoters[String(anime.id)] ?? []
      const otherDevicesVotes = serverVoters.filter(
        (v) => v !== effectiveSessionKey,
      ).length
      return {
        anime,
        baseVotes: otherDevicesVotes,
      }
    })
  }, [seasonalItems, customPollAnimes, sharedPollVoters, effectiveSessionKey])

  const pollLeader = useMemo(() => {
    if (pollCandidates.length === 0) return null
    const ranked = pollCandidates
      .map((entry) => ({
        anime: entry.anime,
        votes: entry.baseVotes + (userVotes[entry.anime.id] ? 1 : 0),
      }))
      .sort((a, b) => b.votes - a.votes)
    const top = ranked[0]
    return top && top.votes > 0 ? top : null
  }, [pollCandidates, userVotes])

  const quickSuggestions = useMemo(
    () => [...(themeCache[activeTheme] ?? []), ...seasonalItems],
    [themeCache, activeTheme, seasonalItems],
  )

  const handleSelectSiteTheme = useCallback(
    (nextTheme: SiteThemeId) => {
      setSiteTheme(nextTheme)
      showToast(`Tema değiştirildi: ${getSiteThemeMeta(nextTheme).label}`)
    },
    [showToast],
  )

  const handleToggleSafeMode = useCallback(() => {
    setSafeMode((prev) => !prev)
  }, [])

  const handleToggleSnow = useCallback(() => {
    setSnowEnabled((prev) => !prev)
  }, [])

  // Pure handler: never call setToastMsg inside setMyList updater, and always store compact items
  const handleToggleMyList = useCallback(
    (anime: AnimeItem) => {
      const current = myListRef.current
      const exists = current.some((item) => item.id === anime.id)
      const title = getDisplayTitle(anime)

      if (exists) {
        setMyList(current.filter((item) => item.id !== anime.id))
        showToast(`${title} listenden çıkarıldı.`)
        return
      }

      if (current.length >= 30) {
        showToast('Listen dolu (30/30). Önce listeden bir anime çıkar.')
        return
      }

      setMyList([...current, toCompactListAnime(anime)])
      setWatchProgress((prev) =>
        prev[anime.id]
          ? prev
          : {
              ...prev,
              [anime.id]: {
                status: 'watching',
                watchedEpisodes: 0,
                updatedAt: Date.now(),
              },
            },
      )
      showToast(`${title} listene eklendi!`)
    },
    [showToast],
  )

  const handleUpdateWatchStatus = useCallback(
    (anime: AnimeItem, status: WatchStatus) => {
      const title = getDisplayTitle(anime)
      setWatchProgress((prev) => {
        const current = prev[anime.id] ?? {
          status: 'watching' as WatchStatus,
          watchedEpisodes: 0,
          updatedAt: Date.now(),
        }
        const nextWatched =
          status === 'completed' && anime.episodes
            ? anime.episodes
            : current.watchedEpisodes
        return {
          ...prev,
          [anime.id]: {
            status,
            watchedEpisodes: nextWatched,
            updatedAt: Date.now(),
          },
        }
      })
      const statusLabel =
        status === 'watching'
          ? 'İzliyorum'
          : status === 'plan'
            ? 'İzleyeceğim'
            : 'Tamamladım'
      showToast(`${title}: ${statusLabel}`)
    },
    [showToast],
  )

  const handleStepEpisode = useCallback(
    (anime: AnimeItem, delta: number) => {
      const title = getDisplayTitle(anime)
      let completedNow = false
      setWatchProgress((prev) => {
        const current = prev[anime.id] ?? {
          status: 'watching' as WatchStatus,
          watchedEpisodes: 0,
          updatedAt: Date.now(),
        }
        const rawNext = Math.max(0, current.watchedEpisodes + delta)
        const capped =
          anime.episodes && anime.episodes > 0
            ? Math.min(anime.episodes, rawNext)
            : rawNext

        let nextStatus: WatchStatus = current.status
        if (anime.episodes && capped >= anime.episodes) {
          nextStatus = 'completed'
          if (current.status !== 'completed') completedNow = true
        } else if (delta > 0 && current.status === 'plan') {
          nextStatus = 'watching'
        } else if (delta < 0 && current.status === 'completed') {
          nextStatus = 'watching'
        }

        return {
          ...prev,
          [anime.id]: {
            status: nextStatus,
            watchedEpisodes: capped,
            updatedAt: Date.now(),
          },
        }
      })

      if (completedNow) {
        showToast(`${title} tamamlandı!`)
      }
    },
    [showToast],
  )

  const handleOpenHubTab = useCallback((tab: HubTabId) => {
    setHubMounted(true)
    setActiveHubTab(tab)
    setActiveView('hub')
  }, [])

  const handleOpenCastForAnime = useCallback((animeId: number) => {
    setSelectedAnime(null)
    setCastInitialAnimeId(animeId)
    setHubMounted(true)
    setActiveHubTab('cast')
    setActiveView('hub')
  }, [])

  const handleOpenStudioTab = useCallback((studioName: string) => {
    setSelectedAnime(null)
    setExploreSubMode('studio')
    setExploreStudioName(studioName)
    setHubMounted(true)
    setActiveHubTab('explore')
    setActiveView('hub')
  }, [])

  const handleReorderMyList = useCallback((fromIndex: number, toIndex: number) => {
    setMyList((prev) => {
      if (
        fromIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex < 0 ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev
      }
      const next = [...prev]
      const [moved] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, moved)
      return next
    })
  }, [])

  const handleNavigateHomeSection = useCallback((sectionId: string) => {
    if (sectionId === 'top10' || sectionId === 'topluluk' || sectionId === 'kesfet') {
      setBelowFoldForced(true)
    }
    if (activeView !== 'home') {
      pendingScrollSectionRef.current = sectionId
      setActiveView('home')
      return
    }
    requestAnimationFrame(() => {
      scrollToExactHomeSection(sectionId)
    })
  }, [activeView])

  const handleBackHome = useCallback(() => {
    pendingScrollSectionRef.current = 'vitrin'
    setActiveView('home')
  }, [])

  const handleMoveMyList = useCallback((index: number, direction: -1 | 1) => {
    setMyList((prev) => {
      const target = index + direction
      if (target < 0 || target >= prev.length) return prev
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.splice(target, 0, moved)
      return next
    })
  }, [])

  const handleRemoveFromMyList = useCallback((animeId: number) => {
    setMyList((prev) => prev.filter((item) => item.id !== animeId))
  }, [])

  const handleToggleVote = useCallback(
    (animeId: number, anime?: AnimeItem) => {
      if (anime) {
        setCustomPollAnimes((prev) =>
          prev[animeId] ? prev : { ...prev, [animeId]: toCompactListAnime(anime) },
        )
      }
      setUserVotes((prev) => {
        const nextVoted = !prev[animeId]
        if (nextVoted) setLastVotedAnimeId(animeId)
        return { ...prev, [animeId]: nextVoted }
      })
      void toggleSharedPollVote(animeId, voterToken, anime).then((snapshot) => {
        if (snapshot) applySharedSnapshot(snapshot)
      })
    },
    [voterToken, applySharedSnapshot],
  )

  // Single-choice vibe vote per anime: selecting another tag moves the vote instead of voting all
  const handleToggleVibeVote = useCallback(
    (animeId: number, vibe: VibeTagId) => {
      const currentAnimeVotes = userVibeVotes[animeId] ?? {}
      const previousSelected = (
        Object.keys(currentAnimeVotes) as VibeTagId[]
      ).find((k) => Boolean(currentAnimeVotes[k]))
      const isUntoggle = previousSelected === vibe

      setUserVibeVotes((prevVotes) => ({
        ...prevVotes,
        [animeId]: isUntoggle ? {} : { [vibe]: true },
      }))

      setVibeCounts((prevCounts) => {
        const current = { ...(prevCounts[animeId] ?? {}) }
        if (previousSelected) {
          current[previousSelected] = Math.max(
            0,
            (current[previousSelected] ?? 0) - 1,
          )
        }
        if (!isUntoggle) {
          current[vibe] = (current[vibe] ?? 0) + 1
        }
        return {
          ...prevCounts,
          [animeId]: current,
        }
      })

      void toggleSharedVibeVote(animeId, vibe, voterToken).then((snapshot) => {
        if (snapshot) applySharedSnapshot(snapshot)
      })
    },
    [userVibeVotes, voterToken, applySharedSnapshot],
  )

  const handleAddComment = useCallback(
    (
      animeId: number,
      author: string,
      text: string,
      vibe: VibeTagId,
      isSpoiler = false,
    ) => {
      const time = new Intl.DateTimeFormat('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date())
      const createdAt = `Bugün ${time}`

      const optimisticComment: CommunityComment = {
        id: `c-${Date.now()}`,
        animeId,
        author,
        isMine: true,
        text,
        vibe,
        isSpoiler,
        createdAt,
      }
      setComments((prev) => [optimisticComment, ...prev])

      void postSharedComment({
        animeId,
        author,
        authorToken: voterToken,
        text,
        vibe,
        isSpoiler,
        createdAt,
      }).then((snapshot) => {
        if (snapshot) applySharedSnapshot(snapshot)
      })
    },
    [voterToken, applySharedSnapshot],
  )

  const handleDeleteComment = useCallback(
    (commentId: string) => {
      setComments((prev) => prev.filter((c) => c.id !== commentId))
      void deleteSharedComment(commentId, voterToken).then((snapshot) => {
        if (snapshot) applySharedSnapshot(snapshot)
      })
      showToast('Yorumun silindi.')
    },
    [voterToken, applySharedSnapshot, showToast],
  )

  const handleSelectAnimeById = useCallback(async (id: number, preview?: AnimeItem) => {
    const known = getKnownAnimeById(id) ?? preview ?? null
    if (known) {
      setSelectedAnime(known)
      void fetchModalHydratedBundle(id, known)
      return
    }
    const bundle = await fetchModalHydratedBundle(id)
    if (bundle) {
      setSelectedAnime(bundle.anime)
    }
  }, [])

  const closeModal = useCallback(() => {
    setSelectedAnime(null)
  }, [])

  return (
    <div className="relative min-h-[100dvh]">
      <a href="#main-content" className="sr-only sr-only-focusable">
        İçeriğe atla
      </a>

      <div className="ambient-canvas" aria-hidden="true" />
      <SnowfallOverlay enabled={snowEnabled} paused={Boolean(selectedAnime)} />

      <Navbar
        activeView={activeView}
        activeHubTab={activeHubTab}
        siteTheme={siteTheme}
        onSelectSiteTheme={handleSelectSiteTheme}
        onNavigateHomeSection={handleNavigateHomeSection}
        onOpenHubTab={handleOpenHubTab}
        onOpenDetail={setSelectedAnime}
        onPrefetchDetail={handlePrefetchAnime}
        safeMode={safeMode}
        onToggleSafeMode={handleToggleSafeMode}
        snowEnabled={snowEnabled}
        onToggleSnow={handleToggleSnow}
        myListCount={myList.length}
        authUser={authUser}
        onSignOut={handleSignOut}
      />

      <main id="main-content" className="relative">
        <div
          id="view-home"
          ref={homeViewRef}
          tabIndex={-1}
          aria-hidden={activeView !== 'home' ? 'true' : 'false'}
          className={`spa-view ${activeView === 'home' ? '' : 'inactive'}`}
        >
          <HeroShowcase
            isActive={activeView === 'home'}
            spotlightList={spotlightList}
            upcomingList={upcomingList}
            pollLeader={pollLeader}
            myListIds={myListIds}
            onOpenDetail={setSelectedAnime}
            onPrefetchDetail={handlePrefetchAnime}
            onToggleMyList={handleToggleMyList}
          />

          <SeasonalGrid
            items={seasonalItems}
            loading={seasonalLoading}
            safeMode={safeMode}
            myListIds={myListIds}
            onOpenDetail={setSelectedAnime}
            onPrefetchDetail={handlePrefetchAnime}
            onToggleMyList={handleToggleMyList}
          />

          <NearViewportMount id="top10" minHeightClass="min-h-[640px]" forceMount={belowFoldForced}>
            <ThemeTop10Section
              activeTheme={activeTheme}
              onSelectTheme={setActiveTheme}
              items={themeCache[activeTheme] ?? EMPTY_ANIME_LIST}
              loading={themeLoading}
              safeMode={safeMode}
              onToggleSafeMode={handleToggleSafeMode}
              myListIds={myListIds}
              onOpenDetail={setSelectedAnime}
              onPrefetchDetail={handlePrefetchAnime}
              onToggleMyList={handleToggleMyList}
            />
          </NearViewportMount>

          <NearViewportMount id="topluluk" minHeightClass="min-h-[680px]" forceMount={belowFoldForced}>
            <CommunityHub
              siteTheme={siteTheme}
              pollCandidates={pollCandidates}
              userVotes={userVotes}
              lastVotedAnimeId={lastVotedAnimeId}
              onToggleVote={handleToggleVote}
              myList={myList}
              onMoveMyList={handleMoveMyList}
              onReorderMyList={handleReorderMyList}
              onRemoveFromMyList={handleRemoveFromMyList}
              onAddQuickAnime={handleToggleMyList}
              quickSuggestions={quickSuggestions}
              onOpenDetail={setSelectedAnime}
              onPrefetchDetail={handlePrefetchAnime}
              onNotify={showToast}
            />
          </NearViewportMount>

          <NearViewportMount id="kesfet" minHeightClass="min-h-[560px]" forceMount={belowFoldForced}>
            <SearchExplorer
              safeMode={safeMode}
              myListIds={myListIds}
              onOpenDetail={setSelectedAnime}
              onPrefetchDetail={handlePrefetchAnime}
              onToggleMyList={handleToggleMyList}
            />
          </NearViewportMount>
        </div>

        {hubMounted && (
          <div
            id="view-hub"
            ref={hubViewRef}
            tabIndex={-1}
            aria-hidden={activeView !== 'hub' ? 'true' : 'false'}
            className={`spa-view ${activeView === 'hub' ? '' : 'inactive'}`}
          >
            <Suspense
              fallback={
                <div className="mx-auto flex min-h-[60vh] max-w-6xl items-center justify-center px-4 text-xs text-slate-400">
                  Keşif Merkezi yükleniyor...
                </div>
              }
            >
              <DiscoveryHub
                siteTheme={siteTheme}
                activeTab={activeHubTab}
                castInitialAnimeId={castInitialAnimeId}
                exploreInitialSubMode={exploreSubMode}
                exploreInitialStudio={exploreStudioName}
                onSelectTab={setActiveHubTab}
                onBackHome={handleBackHome}
                safeMode={safeMode}
                myList={myList}
                myListIds={myListIds}
                watchProgress={watchProgress}
                quickSuggestions={quickSuggestions}
                onOpenDetail={setSelectedAnime}
                onPrefetchDetail={handlePrefetchAnime}
                onSelectAnimeById={handleSelectAnimeById}
                onToggleMyList={handleToggleMyList}
                onRemoveFromMyList={handleRemoveFromMyList}
                onMoveMyList={handleMoveMyList}
                onReorderMyList={handleReorderMyList}
                onUpdateWatchStatus={handleUpdateWatchStatus}
                onStepEpisode={handleStepEpisode}
                onNotify={showToast}
              />
            </Suspense>
          </div>
        )}
      </main>

      <Footer />

      {toastMsg && !selectedAnime && (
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

      {(modalWarmed || selectedAnime) && (
        <Suspense fallback={null}>
          <AnimeDetailModal
            anime={selectedAnime}
            voterToken={voterToken}
            defaultAuthorName={authUser?.name}
            isInMyList={selectedAnime ? myListIds.has(selectedAnime.id) : false}
            toastMsg={toastMsg}
            comments={comments}
            vibeCounts={vibeCounts}
            userVibeVotes={userVibeVotes}
            onClose={closeModal}
            onSelectAnimeId={handleSelectAnimeById}
            onOpenCastTab={handleOpenCastForAnime}
            onOpenStudioTab={handleOpenStudioTab}
            onToggleMyList={handleToggleMyList}
            onAddComment={handleAddComment}
            onDeleteComment={handleDeleteComment}
            onToggleVibeVote={handleToggleVibeVote}
          />
        </Suspense>
      )}
    </div>
  )
}

export default App
