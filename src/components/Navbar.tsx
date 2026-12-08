import {
  CalendarDots,
  Check,
  Compass,
  Crown,
  DiceFive,
  Eye,
  EyeSlash,
  FilmStrip,
  List,
  ListChecks,
  MagnifyingGlass,
  MicrophoneStage,
  Palette,
  Scales,
  Snowflake,
  Sparkle,
  Star,
  UsersThree,
  X,
} from './icons'
import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { SITE_THEMES, type SiteThemeId } from '../data/themes'
import {
  getDisplayTitle,
  getPosterPlaceholderSvg,
  translateFormat,
} from '../data/turkishTaxonomy'
import {
  searchAniListAnime,
  searchLocalIndexInstant,
} from '../services/anilist'
import type { AuthUser } from '../services/authApi'
import type { AnimeItem, AppView, HubTabId } from '../types/anime'
import { isImeComposing } from '../utils/webPlatform'
import { BrandLogo } from './BrandLogo'

function GoogleMark() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.88-3c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.1-6.7-4.93H1.29v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.32a7.22 7.22 0 0 1 0-4.64v-3.1H1.29a12 12 0 0 0 0 10.84l4.01-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.58l4.01 3.1c.94-2.83 3.58-4.93 6.7-4.93z"
      />
    </svg>
  )
}

interface NavbarProps {
  activeView: AppView
  activeHubTab: HubTabId
  siteTheme: SiteThemeId
  onSelectSiteTheme: (theme: SiteThemeId) => void
  onNavigateHomeSection: (sectionId: string) => void
  onOpenHubTab: (tab: HubTabId) => void
  onOpenDetail: (anime: AnimeItem) => void
  onPrefetchDetail?: (anime: AnimeItem) => void
  safeMode: boolean
  onToggleSafeMode: () => void
  snowEnabled: boolean
  onToggleSnow: () => void
  myListCount: number
  authUser: AuthUser | null
  onSignOut: () => void
}

const HOME_NAV_ITEMS = [
  { id: 'vitrin', label: 'Vitrin', icon: Sparkle },
  { id: 'yayinda', label: 'Yayında', icon: FilmStrip },
  { id: 'top10', label: 'Top Listeler', icon: Crown },
  { id: 'topluluk', label: 'Topluluk & Oylama', icon: UsersThree },
  { id: 'kesfet', label: 'Keşfet & Ara', icon: Compass },
] as const

const HUB_NAV_ITEMS: Array<{
  id: HubTabId
  label: string
  sub: string
  icon: typeof CalendarDots
}> = [
  {
    id: 'schedule',
    label: 'Yayın Takvimi',
    sub: 'Gün gün TSİ saatleri',
    icon: CalendarDots,
  },
  {
    id: 'picker',
    label: 'Ne İzlesem?',
    sub: 'Moda göre & sevdiğine benzer',
    icon: DiceFive,
  },
  {
    id: 'cast',
    label: 'Kadro & OST',
    sub: 'Seslendirenler & açılışlar',
    icon: MicrophoneStage,
  },
  {
    id: 'explore',
    label: 'Kıyasla & Rehber',
    sub: 'Karşılaştır, izleme sırası & arşiv',
    icon: Scales,
  },
  {
    id: 'mylist',
    label: 'Listem & Takip',
    sub: 'Top 10, 3×3 Kolaj & Story PNG',
    icon: ListChecks,
  },
]

export const Navbar = memo(function Navbar({
  activeView,
  activeHubTab,
  siteTheme,
  onSelectSiteTheme,
  onNavigateHomeSection,
  onOpenHubTab,
  onOpenDetail,
  onPrefetchDetail,
  safeMode,
  onToggleSafeMode,
  snowEnabled,
  onToggleSnow,
  myListCount,
  authUser,
  onSignOut,
}: NavbarProps) {
  const drawerRef = useRef<HTMLDialogElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLElement>(null)
  const themePopoverRef = useRef<HTMLDivElement>(null)
  const accountPopoverRef = useRef<HTMLDivElement>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [activeSection, setActiveSection] = useState('vitrin')

  // Track active homepage section while scrolling
  useEffect(() => {
    const sections = HOME_NAV_ITEMS.map((l) => document.getElementById(l.id)).filter(
      (el): el is HTMLElement => Boolean(el),
    )
    if (sections.length === 0 || !('IntersectionObserver' in window)) return

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id)
          }
        }
      },
      { rootMargin: '-25% 0px -60% 0px', threshold: 0.01 },
    )

    sections.forEach((sec) => observer.observe(sec))
    return () => observer.disconnect()
  }, [])

  const closeTimerRef = useRef<number>(0)

  const openDrawer = useCallback(async () => {
    const drawer = drawerRef.current
    const scroller = scrollerRef.current
    if (!drawer || !scroller || drawer.open) return

    window.clearTimeout(closeTimerRef.current)
    drawer.showModal()

    if (
      typeof CSS === 'undefined' ||
      !CSS.supports('scroll-initial-target', 'nearest')
    ) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' })
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      )
    }

    scroller.scrollTo({ left: 0, behavior: 'auto' })
  }, [])

  const closeDrawer = useCallback(() => {
    const drawer = drawerRef.current
    const scroller = scrollerRef.current
    if (!drawer || !scroller || !drawer.open) return
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' })
    // Failsafe: never allow an invisible open <dialog> to remain trapping touch scroll on mobile
    window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = window.setTimeout(() => {
      if (drawer.open) {
        drawer.close()
        setDrawerOpen(false)
      }
    }, 360)
  }, [])

  // IntersectionObserver + fallback backdrop sync + light-dismiss/Escape per navigation-drawer guide
  useEffect(() => {
    const drawer = drawerRef.current
    const scroller = scrollerRef.current
    const sheet = sheetRef.current
    if (!drawer || !scroller || !sheet) return

    const visibleThreshold = Math.max(0.0005, 1 / Math.max(320, window.innerWidth))

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1)
        if (!entry) return
        if (entry.intersectionRatio < visibleThreshold) {
          if (drawer.open) drawer.close()
          setDrawerOpen(false)
        } else if (entry.intersectionRatio >= 0.99) {
          setDrawerOpen(true)
        }
      },
      { root: drawer, threshold: [visibleThreshold, 1] },
    )
    observer.observe(sheet)

    const onDialogClick = (event: MouseEvent) => {
      if (!sheet.contains(event.target as Node)) {
        closeDrawer()
      }
    }

    const onDialogCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault()
        closeDrawer()
      } else {
        setDrawerOpen(false)
      }
    }

    const onDialogClose = () => {
      window.clearTimeout(closeTimerRef.current)
      setDrawerOpen(false)
    }

    drawer.addEventListener('click', onDialogClick)
    drawer.addEventListener('cancel', onDialogCancel)
    drawer.addEventListener('close', onDialogClose)

    // Backdrop fade fallback when scroll-driven animations are not supported
    const supportsScrollTimeline =
      typeof CSS !== 'undefined' && CSS.supports('animation-timeline: scroll()')
    const onFallbackScroll = () => {
      const sheetW = Math.max(1, sheet.offsetWidth)
      const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / sheetW))
      drawer.style.setProperty('--drawer-backdrop', String(ratio))
    }
    if (!supportsScrollTimeline) {
      scroller.addEventListener('scroll', onFallbackScroll, { passive: true })
    }

    return () => {
      window.clearTimeout(closeTimerRef.current)
      observer.disconnect()
      drawer.removeEventListener('click', onDialogClick)
      drawer.removeEventListener('cancel', onDialogCancel)
      drawer.removeEventListener('close', onDialogClose)
      if (!supportsScrollTimeline) {
        scroller.removeEventListener('scroll', onFallbackScroll)
      }
    }
  }, [closeDrawer])

  const closeDrawerInstant = useCallback(() => {
    const drawer = drawerRef.current
    window.clearTimeout(closeTimerRef.current)
    if (drawer && drawer.open) {
      drawer.close()
    }
    setDrawerOpen(false)
  }, [])

  const handleSelectHomeSection = (sectionId: string) => {
    setActiveSection(sectionId)
    // Close modal <dialog> immediately BEFORE scrolling so top-layer modal never blocks or offsets page scroll
    closeDrawerInstant()
    onNavigateHomeSection(sectionId)
  }

  const handleSelectHubTab = (tab: HubTabId) => {
    closeDrawerInstant()
    onOpenHubTab(tab)
  }

  // ── Topbar Instant Search Box (0ms local index + 90ms live AniList) ────────
  const [navSearchText, setNavSearchText] = useState('')
  const [navSearchResults, setNavSearchResults] = useState<AnimeItem[]>([])
  const [navSearchOpen, setNavSearchOpen] = useState(false)
  const [navSearchLoading, setNavSearchLoading] = useState(false)
  const navSearchWrapRef = useRef<HTMLDivElement>(null)
  const navSearchInputRef = useRef<HTMLInputElement>(null)
  const navSearchAbortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!navSearchOpen) return
    const onPointerDown = (e: PointerEvent) => {
      if (navSearchWrapRef.current && !navSearchWrapRef.current.contains(e.target as Node)) {
        setNavSearchOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [navSearchOpen])

  // Press "/" anywhere outside an input to focus the topbar search box
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      e.preventDefault()
      navSearchInputRef.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    const trimmed = navSearchText.trim()
    if (!trimmed) {
      navSearchAbortRef.current?.abort()
      return
    }

    const timer = window.setTimeout(() => {
      navSearchAbortRef.current?.abort()
      const ctrl = new AbortController()
      navSearchAbortRef.current = ctrl
      setNavSearchLoading(true)
      void searchAniListAnime(trimmed, '', ctrl.signal)
        .then((res) => {
          if (!ctrl.signal.aborted) {
            setNavSearchResults(res.items.slice(0, 7))
          }
        })
        .catch(() => {
          // Ignore aborts
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setNavSearchLoading(false)
        })
    }, 90)

    return () => window.clearTimeout(timer)
  }, [navSearchText])

  const handleNavSearchChange = (value: string) => {
    setNavSearchText(value)
    const trimmed = value.trim()
    if (!trimmed) {
      navSearchAbortRef.current?.abort()
      setNavSearchResults([])
      setNavSearchLoading(false)
      setNavSearchOpen(false)
      return
    }
    const instant = searchLocalIndexInstant(trimmed, '').slice(0, 7)
    setNavSearchResults(instant)
    setNavSearchOpen(true)
  }

  const handleNavPickAnime = (anime: AnimeItem) => {
    navSearchAbortRef.current?.abort()
    setNavSearchOpen(false)
    setNavSearchText('')
    setNavSearchResults([])
    onOpenDetail(anime)
  }

  return (
    <>
      <header className="site-header">
        <div className="header-inner mx-auto flex h-14 max-w-7xl items-center justify-between gap-2.5 px-3 sm:gap-4 sm:px-5">
          {/* LEFT: Frameless Menu Trigger + Brand Logo + Airy Desktop Quick Links */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              id="drawer-open-btn"
              type="button"
              aria-label="Ana menüyü aç"
              aria-expanded={drawerOpen}
              aria-controls="site-nav-drawer"
              onClick={() => void openDrawer()}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-slate-200 fluid-transition hover:bg-white/[0.08] hover:text-white"
            >
              <List size={18} weight="bold" className="text-rose-400" aria-hidden="true" />
              <span className="hidden tracking-wide sm:inline">Menü</span>
            </button>

            <a
              href="#vitrin"
              onClick={(e) => {
                e.preventDefault()
                setActiveSection('vitrin')
                onNavigateHomeSection('vitrin')
              }}
              className="flex shrink-0 items-center fluid-transition hover:opacity-90"
            >
              <span className="hidden sm:inline-flex">
                <BrandLogo size="md" />
              </span>
              <span className="inline-flex sm:hidden">
                <BrandLogo size="sm" />
              </span>
            </a>

            <span
              aria-hidden="true"
              className="hidden h-4 w-px bg-white/12 xl:inline-block"
            />

            <nav aria-label="Hızlı erişim" className="hidden items-center gap-1 xl:flex">
              <button
                type="button"
                onClick={() => onOpenHubTab('schedule')}
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium fluid-transition ${
                  activeView === 'hub' && activeHubTab === 'schedule'
                    ? 'bg-white/10 text-white'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <CalendarDots size={14} weight="light" className="text-rose-400" aria-hidden="true" />
                <span>Takvim</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenHubTab('picker')}
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium fluid-transition ${
                  activeView === 'hub' && activeHubTab === 'picker'
                    ? 'bg-white/10 text-white'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <DiceFive size={14} weight="light" className="text-rose-400" aria-hidden="true" />
                <span>Ne İzlesem?</span>
              </button>
            </nav>
          </div>

          {/* CENTER: Sleek Pill Spotlight Search Bar */}
          <div ref={navSearchWrapRef} className="relative min-w-0 flex-1 max-w-md">
            <div className="relative flex items-center">
              <MagnifyingGlass
                size={15}
                weight="bold"
                className="pointer-events-none absolute left-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={navSearchInputRef}
                type="search"
                value={navSearchText}
                onFocus={() => {
                  if (navSearchText.trim()) setNavSearchOpen(true)
                }}
                onChange={(e) => handleNavSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (isImeComposing(e)) return
                  if (e.key === 'Escape') {
                    setNavSearchOpen(false)
                    navSearchInputRef.current?.blur()
                  }
                  if (e.key === 'Enter' && navSearchResults.length > 0) {
                    e.preventDefault()
                    handleNavPickAnime(navSearchResults[0])
                  }
                }}
                placeholder="Anime ara... (jjk, aot, frieren)"
                aria-label="Hızlı anime ara"
                className="h-9.5 w-full rounded-full border border-white/[0.09] bg-white/[0.045] pl-10 pr-9 text-xs text-white placeholder:text-slate-400 fluid-transition hover:border-white/18 hover:bg-white/[0.065] focus:border-rose-400/65 focus:bg-[#0d1122] focus:shadow-[0_0_0_3px_rgba(244,63,94,0.12)] focus:outline-none"
              />
              {navSearchText ? (
                <button
                  type="button"
                  onClick={() => handleNavSearchChange('')}
                  aria-label="Aramayı temizle"
                  className="absolute right-2 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X size={13} weight="bold" aria-hidden="true" />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 hidden rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-400 md:inline-block"
                >
                  /
                </kbd>
              )}
            </div>

            {navSearchOpen && navSearchText.trim().length > 0 && (
              <div className="panel-animate absolute left-0 right-0 top-[calc(100%+8px)] z-50 max-h-80 overflow-y-auto rounded-2xl border border-white/15 bg-[#0c1020]/98 p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.92)]">
                {navSearchLoading && navSearchResults.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-slate-400">Aranıyor...</p>
                ) : navSearchResults.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-slate-400">
                    “{navSearchText.trim()}” için sonuç bulunamadı.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-0.5">
                    {navSearchResults.map((item) => {
                      const title = getDisplayTitle(item)
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onMouseEnter={() => onPrefetchDetail?.(item)}
                            onClick={() => handleNavPickAnime(item)}
                            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-left fluid-transition hover:bg-white/[0.08]"
                          >
                            <img
                              src={item.coverImage || getPosterPlaceholderSvg(title)}
                              alt=""
                              width={32}
                              height={44}
                              loading="lazy"
                              className="h-11 w-8 shrink-0 rounded-lg border border-white/10 object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-white">{title}</p>
                              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                                <span>{translateFormat(item.format)}</span>
                                {item.seasonYear && <span>• {item.seasonYear}</span>}
                                {item.averageScore && (
                                  <span className="inline-flex items-center gap-0.5 font-semibold text-amber-300">
                                    <Star size={10} weight="fill" aria-hidden="true" />
                                    %{item.averageScore}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* RIGHT: Refined Unified Pill Controls (Theme + MyList + Account) */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              popoverTarget="theme-picker-popover"
              popoverTargetAction="toggle"
              className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-slate-200 fluid-transition hover:border-white/20 hover:bg-white/[0.09] hover:text-white"
              title="Renk temasını değiştir"
              aria-label="Tema seç"
            >
              <Palette size={16} weight="light" className="text-rose-400" aria-hidden="true" />
            </button>

            <div
              ref={themePopoverRef}
              id="theme-picker-popover"
              popover="auto"
              className="theme-popover"
            >
              <div className="mb-2 flex items-center justify-between px-2 pt-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Görünüm Teması
                </span>
                <span className="text-[10px] text-slate-500">4 Stil</span>
              </div>
              <div className="flex flex-col gap-1">
                {SITE_THEMES.map((theme) => {
                  const isSelected = siteTheme === theme.id
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        onSelectSiteTheme(theme.id)
                        const pop = themePopoverRef.current
                        if (pop && pop.matches(':popover-open')) {
                          pop.hidePopover()
                        }
                      }}
                      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left fluid-transition ${
                        isSelected
                          ? 'border-rose-400/65 bg-rose-500/18 text-white'
                          : 'border-transparent bg-white/[0.025] text-slate-200 hover:border-white/15 hover:bg-white/[0.07]'
                      }`}
                    >
                      <span className="flex shrink-0 items-center -space-x-1" aria-hidden="true">
                        {theme.swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="h-4 w-4 rounded-full border border-white/25 shadow-sm"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold">{theme.label}</span>
                        <span className="block truncate text-[10px] text-slate-400">
                          {theme.subtitle}
                        </span>
                      </span>
                      {isSelected && (
                        <Check
                          size={14}
                          weight="bold"
                          className="shrink-0 text-rose-400"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            <button
              type="button"
              aria-current={
                activeView === 'hub' && activeHubTab === 'mylist' ? 'page' : undefined
              }
              onClick={() => onOpenHubTab('mylist')}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold fluid-transition ${
                activeView === 'hub' && activeHubTab === 'mylist'
                  ? 'border-rose-400/75 bg-rose-500/20 text-white'
                  : 'border-white/[0.08] bg-white/[0.04] text-slate-200 hover:border-white/20 hover:bg-white/[0.09] hover:text-white'
              }`}
            >
              <ListChecks size={15} weight="light" className="text-rose-400" aria-hidden="true" />
              <span className="hidden sm:inline">Listem</span>
              <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                {myListCount}
              </span>
            </button>

            {authUser ? (
              <>
                <button
                  type="button"
                  popoverTarget="account-menu-popover"
                  popoverTargetAction="toggle"
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-2 text-xs font-semibold text-white fluid-transition hover:border-white/20 hover:bg-white/10 sm:pr-3"
                  aria-label="Hesap menüsü"
                >
                  {authUser.picture ? (
                    <img
                      src={authUser.picture}
                      alt=""
                      width={22}
                      height={22}
                      referrerPolicy="no-referrer"
                      className="h-5.5 w-5.5 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-5.5 w-5.5 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                      {authUser.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden max-w-[92px] truncate sm:inline">
                    {authUser.name.split(' ')[0]}
                  </span>
                </button>

                <div
                  ref={accountPopoverRef}
                  id="account-menu-popover"
                  popover="auto"
                  className="theme-popover"
                >
                  <div className="flex items-center gap-2.5 border-b border-white/10 px-2 pb-2.5 pt-1">
                    {authUser.picture ? (
                      <img
                        src={authUser.picture}
                        alt=""
                        width={32}
                        height={32}
                        referrerPolicy="no-referrer"
                        className="h-8 w-8 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-600 text-xs font-bold text-white">
                        {authUser.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-white">{authUser.name}</p>
                      {authUser.email && (
                        <p className="truncate text-[10px] text-slate-400">{authUser.email}</p>
                      )}
                    </div>
                  </div>
                  <p className="px-2 py-2 text-[10.5px] text-emerald-300/90">
                    Liste ve bölüm takibin bulutla senkronlanıyor.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const pop = accountPopoverRef.current
                      if (pop && pop.matches(':popover-open')) pop.hidePopover()
                      onSignOut()
                    }}
                    className="w-full cursor-pointer rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-left text-xs font-semibold text-rose-200 fluid-transition hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-white"
                  >
                    Çıkış Yap
                  </button>
                </div>
              </>
            ) : (
              <a
                href="/api/auth/google"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.07] px-3 text-xs font-semibold text-white fluid-transition hover:border-white/25 hover:bg-white/14"
                title="Google hesabınla giriş yap ve listeni bulutta sakla"
              >
                <GoogleMark />
                <span className="hidden sm:inline">Giriş</span>
              </a>
            )}
          </div>
        </div>
      </header>

      {/* LEFT SLIDE-OUT NAVIGATION DRAWER (<dialog> modal + scroll-snap per navigation-drawer guide) */}
      <dialog
        ref={drawerRef}
        id="site-nav-drawer"
        className="nav-drawer"
        aria-label="AniVizyon gezinme menüsü"
      >
        <div ref={scrollerRef} className="nav-drawer-scroller">
          <nav ref={sheetRef} className="nav-drawer-sheet" aria-label="Yan gezinme menüsü">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
              <a
                href="#vitrin"
                onClick={(e) => {
                  e.preventDefault()
                  handleSelectHomeSection('vitrin')
                }}
                className="flex items-center"
              >
                <BrandLogo size="sm" />
              </a>
              <button
                type="button"
                autoFocus
                onClick={closeDrawer}
                aria-label="Menüyü kapat"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.05] text-slate-300 fluid-transition hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-white"
              >
                <X size={15} weight="bold" aria-hidden="true" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-3.5 py-4">
              {/* Section 1: Home Sections */}
              <div>
                <p className="mb-2 px-2.5 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
                  Ana Sayfa
                </p>
                <ul className="flex flex-col gap-1">
                  {HOME_NAV_ITEMS.map((item) => {
                    const Icon = item.icon
                    const isCurrent = activeView === 'home' && activeSection === item.id
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          aria-current={isCurrent ? 'page' : undefined}
                          onClick={() => handleSelectHomeSection(item.id)}
                          className="drawer-nav-item cursor-pointer text-left"
                        >
                          <Icon
                            size={16}
                            weight={isCurrent ? 'fill' : 'light'}
                            className={isCurrent ? 'text-rose-400' : 'text-slate-400'}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>

              {/* Section 2: Discovery Hub Tabs */}
              <div>
                <p className="mb-2 px-2.5 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
                  Keşif &amp; Takip Merkezi
                </p>
                <ul className="flex flex-col gap-1">
                  {HUB_NAV_ITEMS.map((tab) => {
                    const Icon = tab.icon
                    const isCurrent = activeView === 'hub' && activeHubTab === tab.id
                    return (
                      <li key={tab.id}>
                        <button
                          type="button"
                          aria-current={isCurrent ? 'page' : undefined}
                          onClick={() => handleSelectHubTab(tab.id)}
                          className="drawer-nav-item cursor-pointer text-left"
                        >
                          <Icon
                            size={16}
                            weight={isCurrent ? 'fill' : 'light'}
                            className={isCurrent ? 'text-rose-400' : 'text-slate-400'}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2">
                              <span className="truncate">{tab.label}</span>
                              {tab.id === 'mylist' && (
                                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
                                  {myListCount}
                                </span>
                              )}
                            </span>
                            <span className="block truncate text-[10.5px] font-normal text-slate-400">
                              {tab.sub}
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </div>

            {/* Drawer Footer: Account + Quick Toggles */}
            <div className="border-t border-white/10 bg-black/35 px-3.5 py-3.5">
              {authUser ? (
                <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {authUser.picture ? (
                      <img
                        src={authUser.picture}
                        alt=""
                        width={26}
                        height={26}
                        referrerPolicy="no-referrer"
                        className="h-6.5 w-6.5 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                        {authUser.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">
                        {authUser.name}
                      </p>
                      <p className="truncate text-[10px] text-emerald-300/85">Bulut aktif</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeDrawerInstant()
                      onSignOut()
                    }}
                    className="shrink-0 cursor-pointer rounded-lg border border-white/10 px-2 py-1 text-[10.5px] font-semibold text-slate-300 hover:border-rose-400/50 hover:text-white"
                  >
                    Çıkış
                  </button>
                </div>
              ) : (
                <a
                  href="/api/auth/google"
                  className="mb-3 flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] text-xs font-semibold text-white fluid-transition hover:border-white/30 hover:bg-white/12"
                >
                  <GoogleMark />
                  <span>Google ile Giriş Yap</span>
                </a>
              )}

              <p className="mb-2 px-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Hızlı Ayarlar
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onToggleSnow}
                  aria-pressed={snowEnabled}
                  className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold fluid-transition ${
                    snowEnabled
                      ? 'border-cyan-400/45 bg-cyan-500/20 text-cyan-100'
                      : 'border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Snowflake size={14} weight="light" aria-hidden="true" />
                  <span>{snowEnabled ? 'Kar Açık' : 'Kar Kapalı'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleSafeMode}
                  aria-pressed={safeMode}
                  className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold fluid-transition ${
                    safeMode
                      ? 'border-sky-400/45 bg-sky-500/20 text-sky-100'
                      : 'border-rose-400/35 bg-rose-500/15 text-rose-100'
                  }`}
                >
                  {safeMode ? (
                    <EyeSlash size={14} weight="light" aria-hidden="true" />
                  ) : (
                    <Eye size={14} weight="light" aria-hidden="true" />
                  )}
                  <span>{safeMode ? '16+ Blur' : '16+ Açık'}</span>
                </button>
              </div>
            </div>
          </nav>
        </div>
      </dialog>
    </>
  )
})
