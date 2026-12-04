export type SiteThemeId = 'cinema' | 'cyberpunk' | 'sakura' | 'amoled'

export interface SiteThemeMeta {
  id: SiteThemeId
  label: string
  subtitle: string
  swatches: [string, string, string]
  metaColor: string
  poster: {
    bgTop: string
    bgMid: string
    bgBottom: string
    glowPrimary: string
    glowSecondary: string
    brandFrom: string
    brandTo: string
    accentText: string
    rankBg: string
    rankText: string
    badgeBg: string
    badgeBorder: string
    badgeText: string
    dividerStart: string
    dividerMid: string
  }
}

export const SITE_THEMES: SiteThemeMeta[] = [
  {
    id: 'amoled',
    label: 'AMOLED Saf Siyah',
    subtitle: 'Varsayılan • Gerçek #000000 siyah & altın vurgu',
    swatches: ['#000000', '#fbbf24', '#94a3b8'],
    metaColor: '#000000',
    poster: {
      bgTop: '#000000',
      bgMid: '#070709',
      bgBottom: '#000000',
      glowPrimary: 'rgba(251, 191, 36, 0.18)',
      glowSecondary: 'rgba(148, 163, 184, 0.14)',
      brandFrom: '#f59e0b',
      brandTo: '#b45309',
      accentText: '#fbbf24',
      rankBg: 'rgba(245, 158, 11, 0.2)',
      rankText: '#fde68a',
      badgeBg: 'rgba(245, 158, 11, 0.16)',
      badgeBorder: 'rgba(251, 191, 36, 0.45)',
      badgeText: '#fef3c7',
      dividerStart: 'rgba(251, 191, 36, 0.75)',
      dividerMid: 'rgba(148, 163, 184, 0.35)',
    },
  },
  {
    id: 'cinema',
    label: 'Sinema Kızılı',
    subtitle: 'Koyu sinema ve yakut kırmızı',
    swatches: ['#07080f', '#f43f5e', '#8b5cf6'],
    metaColor: '#07080f',
    poster: {
      bgTop: '#070912',
      bgMid: '#0c1020',
      bgBottom: '#080b16',
      glowPrimary: 'rgba(244, 63, 94, 0.24)',
      glowSecondary: 'rgba(139, 92, 246, 0.22)',
      brandFrom: '#f43f5e',
      brandTo: '#7c3aed',
      accentText: '#fb7185',
      rankBg: 'rgba(244, 63, 94, 0.2)',
      rankText: '#fda4af',
      badgeBg: 'rgba(244, 63, 94, 0.16)',
      badgeBorder: 'rgba(244, 63, 94, 0.45)',
      badgeText: '#fecdd3',
      dividerStart: 'rgba(244, 63, 94, 0.7)',
      dividerMid: 'rgba(139, 92, 246, 0.4)',
    },
  },
  {
    id: 'cyberpunk',
    label: 'Cyberpunk Neon',
    subtitle: 'Elektrik camgöbeği & neon pembe',
    swatches: ['#040712', '#22d3ee', '#ec4899'],
    metaColor: '#040712',
    poster: {
      bgTop: '#040712',
      bgMid: '#081226',
      bgBottom: '#070818',
      glowPrimary: 'rgba(34, 211, 238, 0.25)',
      glowSecondary: 'rgba(236, 72, 153, 0.22)',
      brandFrom: '#06b6d4',
      brandTo: '#ec4899',
      accentText: '#22d3ee',
      rankBg: 'rgba(6, 182, 212, 0.22)',
      rankText: '#67e8f9',
      badgeBg: 'rgba(6, 182, 212, 0.16)',
      badgeBorder: 'rgba(34, 211, 238, 0.48)',
      badgeText: '#cffafe',
      dividerStart: 'rgba(34, 211, 238, 0.78)',
      dividerMid: 'rgba(236, 72, 153, 0.45)',
    },
  },
  {
    id: 'sakura',
    label: 'Sakura Gece',
    subtitle: 'Kiraz çiçeği pembesi & gece moru',
    swatches: ['#0e0814', '#f472b6', '#c084fc'],
    metaColor: '#0e0814',
    poster: {
      bgTop: '#0e0814',
      bgMid: '#190f24',
      bgBottom: '#110a1a',
      glowPrimary: 'rgba(244, 114, 182, 0.26)',
      glowSecondary: 'rgba(192, 132, 252, 0.22)',
      brandFrom: '#f472b6',
      brandTo: '#a855f7',
      accentText: '#f9a8d4',
      rankBg: 'rgba(244, 114, 182, 0.2)',
      rankText: '#fbcfe8',
      badgeBg: 'rgba(244, 114, 182, 0.16)',
      badgeBorder: 'rgba(244, 114, 182, 0.48)',
      badgeText: '#fce7f3',
      dividerStart: 'rgba(244, 114, 182, 0.75)',
      dividerMid: 'rgba(192, 132, 252, 0.45)',
    },
  },
]

export function getSiteThemeMeta(id: SiteThemeId): SiteThemeMeta {
  return SITE_THEMES.find((t) => t.id === id) ?? SITE_THEMES[0]
}
