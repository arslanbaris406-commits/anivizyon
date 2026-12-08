import { getCurrentAnimeSeason, translateGenre } from '../data/turkishTaxonomy'
import { getTurkishSynopsis } from './translateTr'

async function loadFallbackData() {
  return import('../data/fallbackAnime')
}
import type {
  AnimeCastAndMusic,
  AnimeCharacterEntry,
  AnimeItem,
  AnimeSeasonId,
  DataResult,
  EraPresetId,
  FranchiseRelation,
  FranchiseSplit,
  LengthPresetId,
  MalAnimeStats,
  MoodPresetId,
  MoodRecommendationItem,
  SeriesOverallStats,
  SimilarAnimeMatch,
  StudioSpotlight,
  ThemeCollectionId,
  VoiceActorDetail,
  VoiceActorNotableRole,
  WeeklyScheduleEntry,
} from '../types/anime'

const ANILIST_ENDPOINT = 'https://graphql.anilist.co'
const CACHE_PREFIX = 'anivizyon_cache_v9_'
const CACHE_TTL_MS = 25 * 60 * 1000

// Purge stale cache versions from localStorage on startup to prevent QuotaExceededError crashes
try {
  if (typeof localStorage !== 'undefined') {
    const staleKeys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith('anivizyon_cache_') && !k.startsWith(CACHE_PREFIX)) {
        staleKeys.push(k)
      }
    }
    for (const k of staleKeys) {
      localStorage.removeItem(k)
    }
  }
} catch {
  // Ignore storage inspection issues
}

const memoryCache = new Map<string, { expiresAt: number; data: unknown }>()
const inFlightRequests = new Map<string, Promise<unknown>>()
// IMPORTANT: Keep knownAnimeIndex strictly for real AniList items (never pre-seeded with SVG placeholders)
const knownAnimeIndex = new Map<number, AnimeItem>()

function isRealCoverUrl(url: string | null | undefined): boolean {
  return Boolean(url && /^https?:\/\//.test(url))
}

interface AniListRawRelationEdge {
  relationType: string
  node: {
    id: number
    idMal?: number | null
    type: string
    format: string | null
    seasonYear: number | null
    episodes: number | null
    averageScore: number | null
    popularity: number | null
    title: { romaji: string; english: string | null }
    coverImage: { large: string | null }
    relations?: {
      edges: AniListRawRelationEdge[]
    }
  } | null
}

interface AniListRawMedia {
  id: number
  idMal?: number | null
  title: {
    romaji: string
    english: string | null
    native: string | null
  }
  description?: string | null
  coverImage: {
    extraLarge?: string | null
    large: string | null
  }
  bannerImage?: string | null
  averageScore: number | null
  popularity: number
  favourites?: number | null
  episodes: number | null
  duration?: number | null
  format: string | null
  status: string | null
  season?: string | null
  seasonYear?: number | null
  genres: string[]
  tags?: Array<{ name: string; rank: number }>
  studios?: { nodes: Array<{ name: string }> }
  nextAiringEpisode?: {
    airingAt: number
    episode: number
    timeUntilAiring: number
  } | null
  trailer?: {
    id: string | null
    site: string | null
  } | null
  externalLinks?: Array<{
    site: string
    url: string
    type: string | null
    color: string | null
  }>
  recommendations?: {
    nodes: Array<{
      mediaRecommendation: {
        id: number
        title: { romaji: string; english: string | null }
        coverImage: { large: string | null }
        averageScore: number | null
        format: string | null
      } | null
    }>
  }
  relations?: {
    edges: AniListRawRelationEdge[]
  }
}

const RELATION_NODE_FIELDS = `
  id
  idMal
  type
  format
  seasonYear
  episodes
  averageScore
  popularity
  title {
    romaji
    english
  }
  coverImage {
    large
  }
`

const CARD_MEDIA_FRAGMENT = `
  id
  idMal
  title {
    romaji
    english
    native
  }
  coverImage {
    large
  }
  bannerImage
  averageScore
  popularity
  favourites
  episodes
  duration
  format
  status
  season
  seasonYear
  genres
  studios(isMain: true) {
    nodes {
      name
    }
  }
  trailer {
    id
    site
  }
  nextAiringEpisode {
    airingAt
    episode
    timeUntilAiring
  }
  relations {
    edges {
      relationType(version: 2)
      node {
        ${RELATION_NODE_FIELDS}
      }
    }
  }
`

// 3-level nested relations inside ONE fast GraphQL request (matches AniList depth limit cleanly)
const NESTED_RELATIONS_3 = `
  relations {
    edges {
      relationType(version: 2)
      node {
        ${RELATION_NODE_FIELDS}
        relations {
          edges {
            relationType(version: 2)
            node {
              ${RELATION_NODE_FIELDS}
              relations {
                edges {
                  relationType(version: 2)
                  node {
                    ${RELATION_NODE_FIELDS}
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`

const DETAIL_MEDIA_FRAGMENT = `
  id
  idMal
  title {
    romaji
    english
    native
  }
  description(asHtml: true)
  coverImage {
    extraLarge
    large
  }
  bannerImage
  averageScore
  popularity
  favourites
  episodes
  duration
  format
  status
  season
  seasonYear
  genres
  studios(isMain: true) {
    nodes {
      name
    }
  }
  nextAiringEpisode {
    airingAt
    episode
    timeUntilAiring
  }
  trailer {
    id
    site
  }
  externalLinks {
    site
    url
    type
    color
  }
  ${NESTED_RELATIONS_3}
`

const SEARCH_ALIASES: Record<string, string> = {
  jjk: 'Jujutsu Kaisen',
  aot: 'Attack on Titan',
  snk: 'Shingeki no Kyojin',
  kny: 'Demon Slayer',
  ds: 'Demon Slayer',
  mha: 'My Hero Academia',
  bnha: 'My Hero Academia',
  opm: 'One-Punch Man',
  hxh: 'Hunter x Hunter',
  fmab: 'Fullmetal Alchemist: Brotherhood',
  fma: 'Fullmetal Alchemist',
  sao: 'Sword Art Online',
  dxd: 'High School DxD',
  hsdxd: 'High School DxD',
  csm: 'Chainsaw Man',
  tg: 'Tokyo Ghoul',
  bc: 'Black Clover',
  ngnl: 'No Game No Life',
  rezero: 'Re:ZERO',
  're:zero': 'Re:ZERO',
  cg: 'Code Geass',
  dn: 'Death Note',
  sg: 'Steins;Gate',
  mp100: 'Mob Psycho 100',
  bllk: 'Blue Lock',
  hq: 'Haikyuu',
  onk: 'Oshi no Ko',
  ddd: 'DAN DA DAN',
  tensura: 'That Time I Got Reincarnated as a Slime',
  dbz: 'Dragon Ball Z',
  dbs: 'Dragon Ball Super',
  op: 'ONE PIECE',
  sl: 'Solo Leveling',
  sxf: 'SPY x FAMILY',
  jjba: "JoJo's Bizarre Adventure",
  jojo: "JoJo's Bizarre Adventure",
  nge: 'Neon Genesis Evangelion',
  eva: 'Neon Genesis Evangelion',
  mushoku: 'Mushoku Tensei',
  mt: 'Mushoku Tensei',
  vs: 'Vinland Saga',
  k8: 'Kaiju No. 8',
  bl: 'Bleach',
  fr: 'Frieren',
}

export function resolveExactAlias(rawInput: string): string | null {
  const normalized = rawInput.trim().toLowerCase()
  return SEARCH_ALIASES[normalized] ?? null
}

export function getKnownAnimeById(id: number): AnimeItem | null {
  return knownAnimeIndex.get(id) ?? null
}

function indexAnimeItems(items: AnimeItem[]): void {
  for (const item of items) {
    if (!isRealCoverUrl(item.coverImage)) continue
    const existing = knownAnimeIndex.get(item.id)
    if (!existing) {
      knownAnimeIndex.set(item.id, item)
    } else {
      knownAnimeIndex.set(item.id, {
        ...existing,
        ...item,
        coverImage: isRealCoverUrl(item.coverImage)
          ? item.coverImage
          : existing.coverImage,
        bannerImage: item.bannerImage || existing.bannerImage,
        description: item.description || existing.description,
        externalLinks:
          item.externalLinks.length > 0 ? item.externalLinks : existing.externalLinks,
        recommendations:
          item.recommendations.length > 0
            ? item.recommendations
            : existing.recommendations,
        franchise: item.franchise ?? existing.franchise,
      })
    }
  }
}

function toFranchiseRelation(
  node: NonNullable<AniListRawRelationEdge['node']>,
  relationType: string,
): FranchiseRelation {
  return {
    id: node.id,
    idMal: node.idMal ?? null,
    relationType,
    title: node.title.english || node.title.romaji,
    format: node.format,
    seasonYear: node.seasonYear,
    episodes: node.episodes,
    averageScore: node.averageScore,
    popularity: node.popularity ?? 0,
    coverImage: node.coverImage.large || '',
  }
}

const CONTINUATION_PART_RE =
  /\b(part\s*[2-9]|part\s*(?:ii|iii|iv)|cour\s*[2-9]|2nd\s+cour|3rd\s+cour|2nd\s+half|final\s+chapters|kanketsu-hen)\b/i

function extractExplicitSeasonNumber(title: string): string | null {
  const m = title.match(/\b(?:season\s*(\d+)|(\d+)(?:nd|rd|th)\s+season|(final\s+season))\b/i)
  if (!m) return null
  if (m[3]) return 'final'
  return m[1] || m[2] || null
}

/**
 * Computes human-accurate logical season count and clean pill labels (e.g. AoT = 4 seasons:
 * S1, S2, S3, S3 P2, S4, S4 P2; Spy x Family = 2 seasons: S1, S1 P2, S2) instead of counting
 * split cours or 1-episode specials as separate seasons.
 */
export function analyzeLogicalSeasons(seasons: FranchiseRelation[]): {
  logicalCount: number
  labels: Map<number, string>
} {
  const labels = new Map<number, string>()
  if (seasons.length === 0) {
    return { logicalCount: 0, labels }
  }

  let seasonNum = 0
  let partNum = 1
  let prevExplicitTag: string | null = null

  for (let i = 0; i < seasons.length; i++) {
    const entry = seasons[i]
    const explicitTag = extractExplicitSeasonNumber(entry.title)
    const isContinuationPart =
      i > 0 &&
      (CONTINUATION_PART_RE.test(entry.title) ||
        (explicitTag !== null && explicitTag === prevExplicitTag))

    if (isContinuationPart) {
      partNum += 1
      labels.set(entry.id, `S${seasonNum} P${partNum}`)
    } else {
      seasonNum += 1
      partNum = 1
      labels.set(entry.id, `S${seasonNum}`)
    }

    if (explicitTag !== null) {
      prevExplicitTag = explicitTag
    } else if (!isContinuationPart) {
      prevExplicitTag = null
    }
  }

  return { logicalCount: Math.max(1, seasonNum), labels }
}

const NON_MAIN_SEASON_TITLE_RE =
  /\b(pv|cm|promo|teaser|commercial|recap|summary|digest|chibi|mini|sanpo|picture drama|theater|theatre|prologue|oad|ova|preview|episode\s*0|recapitulation|chronicle|recollection|memories|specials?)\b/i

function isMainSeriesSeasonFormat(
  format: string | null,
  episodes: number | null,
  allowTvShort = false,
  title?: string | null,
  rootFormat?: string | null,
): boolean {
  if (title && NON_MAIN_SEASON_TITLE_RE.test(title)) {
    return false
  }
  if (format === 'TV') {
    if (typeof episodes === 'number' && episodes > 0 && episodes <= 3) {
      return false
    }
    return true
  }
  if (format === 'ONA') {
    if (typeof episodes === 'number' && episodes > 0 && episodes <= 5) {
      return false
    }
    // Only allow unknown-episode ONA as a main season if the root series itself is ONA (prevents PV/web promos)
    if (episodes === null && rootFormat !== 'ONA') {
      return false
    }
    return true
  }
  if (allowTvShort && format === 'TV_SHORT') {
    return typeof episodes !== 'number' || episodes >= 4
  }
  return false
}

const canonicalFranchiseCache = new Map<number, FranchiseSplit>()

export function getCanonicalFranchise(animeId: number): FranchiseSplit | null {
  return canonicalFranchiseCache.get(animeId) ?? null
}

function registerCanonicalFranchise(franchise: FranchiseSplit): FranchiseSplit {
  if (franchise.seasons.length === 0) return franchise
  for (const s of franchise.seasons) {
    const existing = canonicalFranchiseCache.get(s.id)
    if (!existing || franchise.seasons.length >= existing.seasons.length) {
      canonicalFranchiseCache.set(s.id, franchise)
    }
  }
  return franchise
}

function extractFranchiseFromNestedRaw(raw: AniListRawMedia): FranchiseSplit {
  const rootIsTvShort = raw.format === 'TV_SHORT'
  const visitedSeasons = new Set<number>([raw.id])
  const seasons: FranchiseRelation[] = [
    {
      id: raw.id,
      idMal: raw.idMal ?? null,
      relationType: 'MAIN',
      title: raw.title.english || raw.title.romaji,
      format: raw.format,
      seasonYear: raw.seasonYear ?? null,
      episodes: raw.episodes,
      averageScore: raw.averageScore,
      popularity: raw.popularity ?? 0,
      coverImage: raw.coverImage.large || '',
    },
  ]

  const followUpsMap = new Map<number, FranchiseRelation>()

  const collectFollowUps = (edges: AniListRawRelationEdge[] | undefined) => {
    for (const edge of edges ?? []) {
      const node = edge.node
      if (!node || node.type !== 'ANIME' || node.format === 'MUSIC') continue
      if (visitedSeasons.has(node.id)) continue
      const nodeTitle = node.title.english || node.title.romaji
      const isShortNonMain = !isMainSeriesSeasonFormat(
        node.format,
        node.episodes,
        rootIsTvShort,
        nodeTitle,
        raw.format,
      )
      if (
        edge.relationType === 'SIDE_STORY' ||
        edge.relationType === 'SPIN_OFF' ||
        edge.relationType === 'PARENT' ||
        isShortNonMain
      ) {
        followUpsMap.set(node.id, toFranchiseRelation(node, edge.relationType))
      }
    }
  }

  collectFollowUps(raw.relations?.edges)

  const isCanonicalSeasonNode = (
    node: NonNullable<AniListRawRelationEdge['node']>,
  ): boolean => {
    if (node.type !== 'ANIME') return false
    const nodeTitle = node.title.english || node.title.romaji
    return isMainSeriesSeasonFormat(
      node.format,
      node.episodes,
      rootIsTvShort,
      nodeTitle,
      raw.format,
    )
  }

  // Walk backwards along nested PREQUEL TV edges (bridging across a sequel/prequel MOVIE or SPECIAL if needed)
  let backEdges = raw.relations?.edges
  for (let i = 0; i < 6 && backEdges; i++) {
    let prevEdge = backEdges.find(
      (e) =>
        e.relationType === 'PREQUEL' &&
        e.node &&
        isCanonicalSeasonNode(e.node) &&
        !visitedSeasons.has(e.node.id),
    )
    if (!prevEdge) {
      const bridgeNode = backEdges.find(
        (e) =>
          e.relationType === 'PREQUEL' &&
          e.node?.type === 'ANIME' &&
          (e.node.format === 'MOVIE' || e.node.format === 'SPECIAL' || e.node.format === 'OVA') &&
          !visitedSeasons.has(e.node.id),
      )
      if (bridgeNode?.node) {
        const beforeBridge = bridgeNode.node.relations?.edges?.find(
          (e) =>
            e.relationType === 'PREQUEL' &&
            e.node &&
            isCanonicalSeasonNode(e.node) &&
            !visitedSeasons.has(e.node.id),
        )
        if (beforeBridge?.node) {
          followUpsMap.set(
            bridgeNode.node.id,
            toFranchiseRelation(bridgeNode.node, 'PREQUEL'),
          )
          prevEdge = beforeBridge
        }
      }
    }
    if (!prevEdge?.node) break
    visitedSeasons.add(prevEdge.node.id)
    seasons.unshift(toFranchiseRelation(prevEdge.node, 'PREQUEL'))
    collectFollowUps(prevEdge.node.relations?.edges)
    backEdges = prevEdge.node.relations?.edges
  }

  // Walk forwards along nested SEQUEL TV edges (bridges across MOVIE/SPECIAL/OVA to reach the next TV season without counting them as seasons)
  let forwardEdges = raw.relations?.edges
  for (let i = 0; i < 8 && forwardEdges; i++) {
    let nextEdge = forwardEdges.find(
      (e) =>
        e.relationType === 'SEQUEL' &&
        e.node &&
        isCanonicalSeasonNode(e.node) &&
        !visitedSeasons.has(e.node.id),
    )
    if (!nextEdge) {
      const bridgeNode = forwardEdges.find(
        (e) =>
          e.relationType === 'SEQUEL' &&
          e.node?.type === 'ANIME' &&
          (e.node.format === 'MOVIE' || e.node.format === 'SPECIAL' || e.node.format === 'OVA') &&
          !visitedSeasons.has(e.node.id),
      )
      if (bridgeNode?.node) {
        followUpsMap.set(
          bridgeNode.node.id,
          toFranchiseRelation(bridgeNode.node, 'SEQUEL'),
        )
        const afterBridge = bridgeNode.node.relations?.edges?.find(
          (e) =>
            e.relationType === 'SEQUEL' &&
            e.node &&
            isCanonicalSeasonNode(e.node) &&
            !visitedSeasons.has(e.node.id),
        )
        if (afterBridge?.node) {
          nextEdge = afterBridge
        }
      }
    }
    if (!nextEdge?.node) break
    visitedSeasons.add(nextEdge.node.id)
    seasons.push(toFranchiseRelation(nextEdge.node, 'SEQUEL'))
    collectFollowUps(nextEdge.node.relations?.edges)
    forwardEdges = nextEdge.node.relations?.edges
  }

  const seasonIds = new Set(seasons.map((s) => s.id))
  const followUps = Array.from(followUpsMap.values())
    .filter((f) => !seasonIds.has(f.id))
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, 6)

  return { seasons, followUps }
}

/**
 * 0ms synchronous initial season/follow-up extraction directly from the card's already-loaded relations.
 */
export function extractInstantFranchiseFromItem(item: AnimeItem): FranchiseSplit {
  const canonical = canonicalFranchiseCache.get(item.id)
  if (canonical) return canonical
  if (item.franchise) return item.franchise

  const rootIsTvShort = item.format === 'TV_SHORT'
  const visitedSeasons = new Set<number>([item.id])
  const seasons: FranchiseRelation[] = [
    {
      id: item.id,
      idMal: item.idMal ?? null,
      relationType: 'MAIN',
      title: item.title.english || item.title.romaji,
      format: item.format,
      seasonYear: item.seasonYear,
      episodes: item.episodes,
      averageScore: item.averageScore,
      popularity: item.popularity,
      coverImage: item.coverImage,
    },
  ]

  const followUps: FranchiseRelation[] = []
  for (const rel of item.relations) {
    if (
      (rel.relationType === 'PREQUEL' || rel.relationType === 'SEQUEL') &&
      isMainSeriesSeasonFormat(rel.format, rel.episodes, rootIsTvShort, rel.title, item.format) &&
      !visitedSeasons.has(rel.id)
    ) {
      visitedSeasons.add(rel.id)
      if (rel.relationType === 'PREQUEL') seasons.unshift(rel)
      else seasons.push(rel)
    } else if (
      rel.relationType === 'SIDE_STORY' ||
      rel.relationType === 'SPIN_OFF' ||
      rel.relationType === 'PARENT' ||
      rel.format === 'MOVIE' ||
      rel.format === 'OVA' ||
      rel.format === 'SPECIAL'
    ) {
      followUps.push(rel)
    }
  }

  return {
    seasons,
    followUps: followUps.sort((a, b) => b.popularity - a.popularity).slice(0, 6),
  }
}

function mapRawMedia(raw: AniListRawMedia, includeDeepFranchise = false): AnimeItem {
  const streamingLinks = (raw.externalLinks ?? [])
    .filter(
      (link) =>
        link.type === 'STREAMING' ||
        /crunchyroll|netflix|disney|amazon|youtube|hidive/i.test(link.site),
    )
    .slice(0, 5)
    .map((link) => ({
      site: link.site,
      url: link.url,
      color: link.color,
    }))

  const recs = (raw.recommendations?.nodes ?? [])
    .map((node) => node.mediaRecommendation)
    .filter((rec): rec is NonNullable<typeof rec> => Boolean(rec))
    .slice(0, 6)
    .map((rec) => ({
      id: rec.id,
      title: rec.title.english || rec.title.romaji,
      coverImage: rec.coverImage.large || '',
      score: rec.averageScore,
      format: rec.format,
    }))

  const relations: FranchiseRelation[] = (raw.relations?.edges ?? [])
    .filter(
      (edge): edge is AniListRawRelationEdge & { node: NonNullable<AniListRawRelationEdge['node']> } =>
        Boolean(edge.node) &&
        edge.node?.type === 'ANIME' &&
        edge.node?.format !== 'MUSIC' &&
        [
          'PREQUEL',
          'SEQUEL',
          'PARENT',
          'SIDE_STORY',
          'FULL_STORY',
          'SPIN_OFF',
          'SUMMARY',
        ].includes(edge.relationType),
    )
    .map((edge) => toFranchiseRelation(edge.node, edge.relationType))

  return {
    id: raw.id,
    idMal: raw.idMal ?? null,
    title: raw.title,
    description: raw.description || '',
    coverImage: raw.coverImage.extraLarge || raw.coverImage.large || '',
    bannerImage: raw.bannerImage ?? null,
    averageScore: raw.averageScore,
    popularity: raw.popularity ?? 0,
    favourites: raw.favourites ?? 0,
    episodes: raw.episodes,
    duration: raw.duration ?? null,
    format: raw.format,
    status: raw.status,
    season: raw.season ?? null,
    seasonYear: raw.seasonYear ?? null,
    genres: raw.genres ?? [],
    tags: (raw.tags ?? []).slice(0, 6).map((t) => t.name),
    studios: (raw.studios?.nodes ?? []).map((s) => s.name),
    isEcchi: raw.genres.includes('Ecchi'),
    nextAiringEpisode: raw.nextAiringEpisode ?? null,
    trailerId: raw.trailer?.id ?? null,
    trailerSite: raw.trailer?.site ?? null,
    externalLinks: streamingLinks,
    recommendations: recs,
    relations,
    franchise: includeDeepFranchise ? extractFranchiseFromNestedRaw(raw) : undefined,
  }
}

function readCache<T>(key: string): T | null {
  const mem = memoryCache.get(key)
  if (mem && mem.expiresAt > Date.now()) {
    return mem.data as T
  }

  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { expiresAt: number; data: T }
    if (parsed.expiresAt > Date.now()) {
      memoryCache.set(key, parsed)
      return parsed.data
    }
    localStorage.removeItem(CACHE_PREFIX + key)
  } catch {
    // Ignore storage read issues
  }
  return null
}

function writeCache<T>(key: string, data: T): void {
  const entry = { expiresAt: Date.now() + CACHE_TTL_MS, data }
  memoryCache.set(key, entry)
  // Only persist compact list caches in localStorage; keep heavy detail/search blobs in memory to stay light & quota-safe
  if (
    key.startsWith('detail_') ||
    key.startsWith('search_') ||
    key.startsWith('popular_raw_') ||
    key.startsWith('weekly_schedule_') ||
    key.startsWith('mood_pick_') ||
    key.startsWith('cast_music_') ||
    key.startsWith('cast_fast_') ||
    key.startsWith('va_roles_') ||
    key.startsWith('studio_v1_') ||
    key.startsWith('studio_v2_') ||
    key.startsWith('archive_v1_') ||
    key.startsWith('archive_v2_') ||
    key.startsWith('similar_vibe_')
  ) {
    return
  }
  try {
    const serialized = JSON.stringify(entry)
    if (serialized.length < 180_000) {
      localStorage.setItem(CACHE_PREFIX + key, serialized)
    }
  } catch {
    // Ignore quota issues
  }
}

function toBase64UrlUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function compactGraphqlQuery(query: string): string {
  return query.replace(/\s+/g, ' ').replace(/\s*([{}():,])\s*/g, '$1').trim()
}

async function queryAniList<T>(
  query: string,
  variables: Record<string, unknown>,
  cacheKey: string,
  options?: { signal?: AbortSignal; priority?: 'high' | 'low' | 'auto' },
): Promise<T> {
  const cached = readCache<T>(cacheKey)
  if (cached) return cached

  if (!options?.signal && inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey) as Promise<T>
  }

  const compactQuery = compactGraphqlQuery(query)

  const run = async (): Promise<T> => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8500)

    const onExternalAbort = () => controller.abort()
    options?.signal?.addEventListener('abort', onExternalAbort, { once: true })

    try {
      let response: Response | null = null

      // 1. Primary path: Same-origin Vercel Edge-cached GET /api/anilist (30–60ms CDN HIT, avoids client 429 bans!)
      if (import.meta.env.PROD && typeof window !== 'undefined') {
        try {
          const encoded = toBase64UrlUtf8(
            JSON.stringify({ query: compactQuery, variables }),
          )
          if (encoded.length <= 5500) {
            const proxyRes = await fetch(`/api/anilist?q=${encoded}`, {
              method: 'GET',
              headers: { Accept: 'application/json' },
              signal: controller.signal,
            })
            if (proxyRes.ok) {
              response = proxyRes
            }
          }
        } catch {
          // Fall back to direct AniList endpoint cleanly
        }
      }

      // 2. Fallback / Local Dev path: Direct AniList GraphQL with automatic 429 retry
      if (!response) {
        const body = JSON.stringify({ query: compactQuery, variables })
        for (let attempt = 0; attempt < 2; attempt++) {
          const fetchInit: RequestInit & { priority?: 'high' | 'low' | 'auto' } = {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body,
            signal: controller.signal,
          }
          if (options?.priority) {
            fetchInit.priority = options.priority
          }

          const directRes = await fetch(ANILIST_ENDPOINT, fetchInit)
          if (directRes.status === 429 && attempt === 0 && !controller.signal.aborted) {
            const retrySec = Number(directRes.headers.get('retry-after') || '1')
            const waitMs = Math.min(1800, Math.max(450, retrySec * 1000))
            await new Promise((r) => setTimeout(r, waitMs))
            continue
          }
          response = directRes
          break
        }
      }

      if (!response || !response.ok) {
        throw new Error(`AniList HTTP ${response?.status ?? 0}`)
      }

      const json = (await response.json()) as {
        data?: T
        errors?: Array<{ message: string }>
      }
      if (!json.data) {
        throw new Error(json.errors?.[0]?.message || 'AniList empty response')
      }

      writeCache(cacheKey, json.data)
      return json.data
    } finally {
      clearTimeout(timeout)
      options?.signal?.removeEventListener('abort', onExternalAbort)
      inFlightRequests.delete(cacheKey)
    }
  }

  const promise = run()
  if (!options?.signal) {
    inFlightRequests.set(cacheKey, promise)
  }
  return promise
}

const SEQUEL_TITLE_RE =
  /\b(season\s*[2-9]|part\s*[2-9]|part\s*[iv]+|cour\s*[2-9]|2nd\s+season|3rd\s+season|4th\s+season|final\s+season|the\s+final|the\s+movie|movie\s*\d+|recap|chronicle|recollection|no\s+regrets|hidden\s+inventory\s*\/\s*premature\s+death)\b/i

const PROMO_TITLE_RE = /\b(pv|cm|promo|teaser|commercial|sanpo)\b/i

const TRAILING_SEQUEL_SUFFIX_RE = /(?:\s+(?:[2-9]|II|III|IV|V|2nd|3rd|4th))$/i

function isSequelOrDerivative(
  item: AnimeItem,
  candidateIds?: Set<number>,
): boolean {
  if (item.format === 'MUSIC') return true
  const en = (item.title.english ?? '').trim()
  const ro = item.title.romaji.trim()
  const titleStr = `${en} ${ro}`
  if (PROMO_TITLE_RE.test(titleStr) && (item.episodes ?? 0) <= 2) return true

  const isMainFormat =
    item.format === 'TV' || item.format === 'TV_SHORT' || item.format === 'ONA'
  const isNonMainFormat =
    item.format === 'MOVIE' || item.format === 'OVA' || item.format === 'SPECIAL'

  // Only a TV/TV_SHORT/ONA prequel makes a TV series a later season.
  // A prequel MOVIE (like JJK 0 or Kizumonogatari) NEVER disqualifies Season 1 TV!
  const hasCanonicalPrequel = item.relations.some(
    (rel) =>
      rel.relationType === 'PREQUEL' &&
      (rel.format === 'TV' ||
        rel.format === 'TV_SHORT' ||
        rel.format === 'ONA' ||
        (!isMainFormat && rel.format === 'MOVIE')),
  )
  if (hasCanonicalPrequel) return true

  // Parent or Full Story always marks a spin-off / recap / side-story
  const hasParentOrFullStory = item.relations.some(
    (rel) => rel.relationType === 'PARENT' || rel.relationType === 'FULL_STORY',
  )
  if (hasParentOrFullStory) return true

  // Movies/OVAs/Specials attached to a TV series via SUMMARY/SIDE_STORY/SEQUEL are franchise derivatives,
  // NOT standalone original films (A Silent Voice, Your Name, LOOK BACK have no TV links and remain!)
  if (
    isNonMainFormat &&
    item.relations.some(
      (rel) =>
        (rel.relationType === 'SUMMARY' ||
          rel.relationType === 'SIDE_STORY' ||
          rel.relationType === 'SEQUEL' ||
          rel.relationType === 'SPIN_OFF') &&
        (rel.format === 'TV' ||
          rel.format === 'TV_SHORT' ||
          rel.format === 'ONA' ||
          (candidateIds?.has(rel.id) ?? false)),
    )
  ) {
    return true
  }

  if (SEQUEL_TITLE_RE.test(titleStr)) return true

  // Catch trailing sequel numbers / Roman numerals (e.g. "Sound! Euphonium 3", "Mob Psycho 100 II", "Overlord IV")
  if (
    isMainFormat &&
    ((en && TRAILING_SEQUEL_SUFFIX_RE.test(en)) ||
      (ro && TRAILING_SEQUEL_SUFFIX_RE.test(ro)))
  ) {
    return true
  }

  return false
}

function deduplicateMainSeriesFast(items: AnimeItem[]): AnimeItem[] {
  const unique = Array.from(new Map(items.map((m) => [m.id, m])).values())
  const candidateIds = new Set(unique.map((c) => c.id))
  const mainEntries = unique.filter(
    (item) => !isSequelOrDerivative(item, candidateIds),
  )
  const result = mainEntries.length > 0 ? mainEntries : unique
  return result.sort((a, b) => b.popularity - a.popularity)
}

function foldSearchText(text: string): string {
  return text
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/['’`\-:.,!?;:/()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeCompact(text: string): string {
  return foldSearchText(text).replace(/[^a-z0-9]/g, '')
}

function getWordInitials(folded: string): string {
  return folded
    .split(' ')
    .filter((w) => w.length > 0)
    .map((w) => w[0])
    .join('')
}

function isOrderedSubsequence(needle: string, haystack: string): boolean {
  if (needle.length < 3 || needle.length > haystack.length) return false
  let ni = 0
  let gaps = 0
  for (let hi = 0; hi < haystack.length && ni < needle.length; hi++) {
    if (haystack[hi] === needle[ni]) {
      ni++
    } else if (ni > 0) {
      gaps++
    }
  }
  return ni === needle.length && gaps <= Math.max(3, Math.floor(needle.length * 0.6))
}

const PARTICLE_WORDS = new Set([
  'no', 'of', 'on', 'in', 'to', 'wa', 'ga', 'ni', 'de', 'wo', 'a', 'an', 'the', 'and', 'or', 'x',
])

function titleMatchTier(item: AnimeItem, rawNeedle: string): number {
  const needle = foldSearchText(rawNeedle)
  if (!needle) return 4
  const compactNeedle = normalizeCompact(needle)
  const en = foldSearchText(item.title.english ?? '')
  const ro = foldSearchText(item.title.romaji)
  const cEn = normalizeCompact(en)
  const cRo = normalizeCompact(ro)

  // Tier 4 (Strongest): Title itself starts with the typed prefix (e.g. "n" -> Naruto, "b" -> Bleach/Black Clover)
  if (en.startsWith(needle) || ro.startsWith(needle)) return 4
  if (compactNeedle.length >= 2 && (cEn.startsWith(compactNeedle) || cRo.startsWith(compactNeedle))) {
    return 4
  }

  // Tier 3: Significant word starts with prefix OR multi-word initials (e.g. "aot", "jjk", "titan")
  const enWords = en ? en.split(' ') : []
  const roWords = ro ? ro.split(' ') : []
  const matchesWordPrefix = (words: string[]) =>
    words.some(
      (w) =>
        w.startsWith(needle) &&
        (needle.length > 1 || !PARTICLE_WORDS.has(w)),
    )
  if (matchesWordPrefix(enWords) || matchesWordPrefix(roWords)) {
    return 3
  }
  if (compactNeedle.length >= 2) {
    const enInit = getWordInitials(en)
    const roInit = getWordInitials(ro)
    if (
      (enInit.length >= 2 && enInit.startsWith(compactNeedle)) ||
      (roInit.length >= 2 && roInit.startsWith(compactNeedle))
    ) {
      return 3
    }
  }

  // Tier 2 (Substring): partial match anywhere in English, Romaji, or stripped title
  if (en.includes(needle) || ro.includes(needle)) return 2
  if (compactNeedle.length >= 2 && (cEn.includes(compactNeedle) || cRo.includes(compactNeedle))) {
    return 2
  }

  // Tier 1 (Typo-tolerant subsequence for 3+ chars, e.g. "atack", "narut", "jujtsu")
  if (compactNeedle.length >= 3) {
    if (isOrderedSubsequence(compactNeedle, cEn) || isOrderedSubsequence(compactNeedle, cRo)) {
      return 1
    }
  }

  return 0
}

/**
 * 0ms synchronous letter-by-letter instant search over real cached AniList items,
 * always ordered by match tier first and popularity descending ("en popülerler önce").
 */
export function searchLocalIndexInstant(
  searchText: string,
  genre: string,
): AnimeItem[] {
  const rawTrimmed = searchText.trim()
  const exactAlias = resolveExactAlias(rawTrimmed)
  const effectiveNeedle = exactAlias ?? rawTrimmed

  const realItems = Array.from(knownAnimeIndex.values()).filter((m) =>
    isRealCoverUrl(m.coverImage),
  )
  if (realItems.length === 0) return []

  const pool = deduplicateMainSeriesFast(realItems)
  const scored: Array<{ item: AnimeItem; tier: number }> = []

  for (const item of pool) {
    if (genre && !item.genres.includes(genre)) continue
    if (!effectiveNeedle) {
      scored.push({ item, tier: 3 })
      continue
    }
    const tierA = titleMatchTier(item, effectiveNeedle)
    const tierB = exactAlias ? titleMatchTier(item, rawTrimmed) : 0
    const tier = Math.max(tierA, tierB)
    if (tier > 0) {
      scored.push({ item, tier })
    }
  }

  scored.sort((a, b) => {
    if (a.tier !== b.tier) return b.tier - a.tier
    return b.item.popularity - a.item.popularity
  })

  return scored.slice(0, 15).map((entry) => entry.item)
}

export async function prefetchPopularCatalog(): Promise<AnimeItem[]> {
  const cached = readCache<AnimeItem[]>('popular_main_catalog_v6')
  if (cached && cached.length > 0) {
    indexAnimeItems(cached)
    return cached
  }

  const queryBatchA = `
    query {
      p1: Page(page: 1, perPage: 50) {
        media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC]) {
          ${CARD_MEDIA_FRAGMENT}
        }
      }
      p2: Page(page: 2, perPage: 50) {
        media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC]) {
          ${CARD_MEDIA_FRAGMENT}
        }
      }
      p3: Page(page: 3, perPage: 50) {
        media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC]) {
          ${CARD_MEDIA_FRAGMENT}
        }
      }
      p4: Page(page: 4, perPage: 50) {
        media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC]) {
          ${CARD_MEDIA_FRAGMENT}
        }
      }
    }
  `

  const queryBatchB = `
    query {
      p5: Page(page: 5, perPage: 50) {
        media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC]) {
          ${CARD_MEDIA_FRAGMENT}
        }
      }
      p6: Page(page: 6, perPage: 50) {
        media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC]) {
          ${CARD_MEDIA_FRAGMENT}
        }
      }
      p7: Page(page: 7, perPage: 50) {
        media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC]) {
          ${CARD_MEDIA_FRAGMENT}
        }
      }
      p8: Page(page: 8, perPage: 50) {
        media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC]) {
          ${CARD_MEDIA_FRAGMENT}
        }
      }
    }
  `

  try {
    const [dataA, dataB] = await Promise.all([
      queryAniList<{
        p1: { media: AniListRawMedia[] }
        p2: { media: AniListRawMedia[] }
        p3: { media: AniListRawMedia[] }
        p4: { media: AniListRawMedia[] }
      }>(queryBatchA, {}, 'popular_raw_v6_p1_4', { priority: 'low' }),
      queryAniList<{
        p5: { media: AniListRawMedia[] }
        p6: { media: AniListRawMedia[] }
        p7: { media: AniListRawMedia[] }
        p8: { media: AniListRawMedia[] }
      }>(queryBatchB, {}, 'popular_raw_v6_p5_8', { priority: 'low' }).catch(() => null),
    ])

    const combined = [
      ...(dataA.p1?.media ?? []),
      ...(dataA.p2?.media ?? []),
      ...(dataA.p3?.media ?? []),
      ...(dataA.p4?.media ?? []),
      ...(dataB?.p5?.media ?? []),
      ...(dataB?.p6?.media ?? []),
      ...(dataB?.p7?.media ?? []),
      ...(dataB?.p8?.media ?? []),
    ].map((r) => mapRawMedia(r, false))
    const main = deduplicateMainSeriesFast(combined)
    indexAnimeItems(main)
    writeCache('popular_main_catalog_v6', main)
    return main
  } catch {
    return Array.from(knownAnimeIndex.values())
  }
}

export async function fetchSeasonalAiring(): Promise<DataResult<AnimeItem[]>> {
  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        media(
          type: ANIME
          status: RELEASING
          isAdult: false
          sort: [POPULARITY_DESC, SCORE_DESC]
        ) {
          ${CARD_MEDIA_FRAGMENT}
        }
      }
    }
  `

  try {
    const data = await queryAniList<{ Page: { media: AniListRawMedia[] } }>(
      query,
      { page: 1, perPage: 16 },
      'seasonal_airing_v5',
    )
    const mapped = data.Page.media.map((r) => mapRawMedia(r, false))
    indexAnimeItems(mapped)
    if (mapped.length > 0) {
      return { items: mapped, source: 'anilist' }
    }
    const { FALLBACK_SEASONAL_ANIME } = await loadFallbackData()
    return { items: FALLBACK_SEASONAL_ANIME, source: 'fallback' }
  } catch {
    const { FALLBACK_SEASONAL_ANIME } = await loadFallbackData()
    return { items: FALLBACK_SEASONAL_ANIME, source: 'fallback' }
  }
}

export async function fetchThemeTopList(
  themeId: ThemeCollectionId,
): Promise<DataResult<AnimeItem[]>> {
  const { season, year } = getCurrentAnimeSeason()

  const query = `
    query (
      $perPage: Int
      $genre: String
      $tag: String
      $status: MediaStatus
      $season: MediaSeason
      $seasonYear: Int
      $popularityLesser: Int
      $sort: [MediaSort]
    ) {
      Page(page: 1, perPage: $perPage) {
        media(
          type: ANIME
          isAdult: false
          genre: $genre
          tag: $tag
          status: $status
          season: $season
          seasonYear: $seasonYear
          popularity_lesser: $popularityLesser
          averageScore_greater: 68
          sort: $sort
        ) {
          ${CARD_MEDIA_FRAGMENT}
        }
      }
    }
  `

  const variablesByTheme: Record<ThemeCollectionId, Record<string, unknown>> = {
    sezon: {
      perPage: 24,
      status: 'RELEASING',
      season,
      seasonYear: year,
      sort: ['POPULARITY_DESC', 'SCORE_DESC'],
    },
    ecchi: {
      perPage: 36,
      genre: 'Ecchi',
      sort: ['POPULARITY_DESC', 'SCORE_DESC'],
    },
    isekai: {
      perPage: 36,
      tag: 'Isekai',
      sort: ['POPULARITY_DESC', 'SCORE_DESC'],
    },
    aksiyon: {
      perPage: 36,
      genre: 'Action',
      sort: ['POPULARITY_DESC', 'SCORE_DESC'],
    },
    psikolojik: {
      perPage: 36,
      genre: 'Psychological',
      sort: ['POPULARITY_DESC', 'SCORE_DESC'],
    },
    cevher: {
      perPage: 30,
      popularityLesser: 75000,
      sort: ['SCORE_DESC'],
    },
  }

  try {
    const vars = variablesByTheme[themeId]
    const data = await queryAniList<{ Page: { media: AniListRawMedia[] } }>(
      query,
      vars,
      `theme_v6_${themeId}_${season}_${year}`,
    )

    let items = data.Page.media.map((r) => mapRawMedia(r, false))

    if (themeId === 'sezon' && items.length < 15) {
      const fallbackSeason = await queryAniList<{ Page: { media: AniListRawMedia[] } }>(
        query,
        { perPage: 24, status: 'RELEASING', sort: ['POPULARITY_DESC', 'SCORE_DESC'] },
        'theme_sezon_releasing_wide_v5',
      )
      items = fallbackSeason.Page.media.map((r) => mapRawMedia(r, false))
    }

    const deduped =
      themeId === 'sezon' ? items : deduplicateMainSeriesFast(items)
    indexAnimeItems(deduped)

    if (deduped.length > 0) {
      return { items: deduped.slice(0, 20), source: 'anilist' }
    }
    const { FALLBACK_THEME_LISTS } = await loadFallbackData()
    return { items: FALLBACK_THEME_LISTS[themeId], source: 'fallback' }
  } catch {
    const { FALLBACK_THEME_LISTS } = await loadFallbackData()
    return { items: FALLBACK_THEME_LISTS[themeId], source: 'fallback' }
  }
}

export async function searchAniListAnime(
  searchText: string,
  genre: string,
  signal?: AbortSignal,
): Promise<DataResult<AnimeItem[]>> {
  const rawTrimmed = searchText.trim()
  const exactAlias = resolveExactAlias(rawTrimmed)
  const effectiveNeedle = exactAlias ?? rawTrimmed

  // Ensure the 400-anime popular catalog is warm so 1-3 letter partial queries ALWAYS find popular hits
  if (knownAnimeIndex.size < 180) {
    await prefetchPopularCatalog()
  }

  const localMatches = searchLocalIndexInstant(rawTrimmed, genre)

  if (!rawTrimmed) {
    if (localMatches.length >= 15) {
      return { items: localMatches.slice(0, 15), source: 'anilist' }
    }
  } else if (effectiveNeedle.length === 1 && !exactAlias) {
    if (localMatches.length > 0) {
      return { items: localMatches.slice(0, 15), source: 'anilist' }
    }
  }

  try {
    const query = `
      query ($search: String, $genre: String, $sort: [MediaSort]) {
        Page(page: 1, perPage: 30) {
          media(
            type: ANIME
            isAdult: false
            search: $search
            genre: $genre
            sort: $sort
          ) {
            ${CARD_MEDIA_FRAGMENT}
          }
        }
      }
    `
    const searchParam = exactAlias ?? (rawTrimmed || undefined)
    const sortOrder = searchParam
      ? ['SEARCH_MATCH', 'POPULARITY_DESC']
      : ['POPULARITY_DESC', 'SCORE_DESC']

    const data = await queryAniList<{ Page: { media: AniListRawMedia[] } }>(
      query,
      {
        search: searchParam,
        genre: genre || undefined,
        sort: sortOrder,
      },
      `search_v8_${(searchParam ?? '').toLowerCase()}_${genre || 'all'}`,
      { signal },
    )
    const fetched = data.Page.media.map((r) => mapRawMedia(r, false))
    const deduped = deduplicateMainSeriesFast(fetched)
    indexAnimeItems(deduped)

    // Re-run local instant search now that new items are indexed, and union with remote matches
    const refreshedLocal = searchLocalIndexInstant(rawTrimmed, genre)
    const mergedMap = new Map<number, AnimeItem>()
    for (const item of refreshedLocal) mergedMap.set(item.id, item)
    for (const item of deduped) {
      if (!mergedMap.has(item.id)) mergedMap.set(item.id, item)
    }

    const merged = Array.from(mergedMap.values()).filter(
      (item) =>
        isRealCoverUrl(item.coverImage) &&
        (!genre || item.genres.includes(genre)),
    )

    const sorted = merged.sort((a, b) => {
      if (effectiveNeedle) {
        const tierA = Math.max(
          titleMatchTier(a, effectiveNeedle),
          exactAlias ? titleMatchTier(a, rawTrimmed) : 0,
        )
        const tierB = Math.max(
          titleMatchTier(b, effectiveNeedle),
          exactAlias ? titleMatchTier(b, rawTrimmed) : 0,
        )
        if (tierA !== tierB) return tierB - tierA
      }
      return b.popularity - a.popularity
    })

    return {
      items: sorted.slice(0, 15),
      source: 'anilist',
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    return { items: localMatches, source: 'fallback' }
  }
}

export async function fetchAnimeDetailById(id: number): Promise<AnimeItem | null> {
  const query = `
    query ($id: Int) {
      Media(id: $id, type: ANIME, isAdult: false) {
        ${DETAIL_MEDIA_FRAGMENT}
        tags {
          name
          rank
        }
        recommendations(perPage: 6, sort: [RATING_DESC]) {
          nodes {
            mediaRecommendation {
              id
              title {
                romaji
                english
              }
              coverImage {
                large
              }
              averageScore
              format
            }
          }
        }
      }
    }
  `

  try {
    const data = await queryAniList<{ Media: AniListRawMedia }>(
      query,
      { id },
      `detail_v7_${id}`,
    )
    const mapped = mapRawMedia(data.Media, true)
    indexAnimeItems([mapped])
    return mapped
  } catch {
    return knownAnimeIndex.get(id) ?? null
  }
}

/**
 * Fast lightweight 1-hop tail extension when a long franchise (4+ seasons like AoT)
 * reaches AniList's 3-level nested relation depth cap.
 */
export async function extendFranchiseTail(
  current: FranchiseSplit,
): Promise<FranchiseSplit> {
  if (current.seasons.length < 2) return current
  const tail = current.seasons[current.seasons.length - 1]
  if (!tail) return current

  const query = `
    query ($id: Int) {
      Media(id: $id, type: ANIME, isAdult: false) {
        ${RELATION_NODE_FIELDS}
        ${NESTED_RELATIONS_3}
      }
    }
  `

  try {
    const data = await queryAniList<{ Media: AniListRawMedia }>(
      query,
      { id: tail.id },
      `franchise_tail_v2_${tail.id}`,
      { priority: 'low' },
    )
    const tailSplit = extractFranchiseFromNestedRaw(data.Media)
    const seenIds = new Set(current.seasons.map((s) => s.id))
    const mergedSeasons = [...current.seasons]
    for (const s of tailSplit.seasons) {
      if (!seenIds.has(s.id)) {
        seenIds.add(s.id)
        mergedSeasons.push(s)
      }
    }

    const followUpMap = new Map(current.followUps.map((f) => [f.id, f]))
    for (const f of tailSplit.followUps) {
      if (!seenIds.has(f.id) && !followUpMap.has(f.id)) {
        followUpMap.set(f.id, f)
      }
    }

    return {
      seasons: mergedSeasons,
      followUps: Array.from(followUpMap.values())
        .sort((a, b) => b.popularity - a.popularity)
        .slice(0, 6),
    }
  } catch {
    return current
  }
}

interface RawAiringScheduleNode {
  id: number
  episode: number
  airingAt: number
  media: (AniListRawMedia & { isAdult?: boolean; countryOfOrigin?: string | null }) | null
}

export async function fetchWeeklyAiringSchedule(
  startSec: number,
  endSec: number,
): Promise<DataResult<WeeklyScheduleEntry[]>> {
  const scheduleNodeFields = `
    id
    episode
    airingAt
    media {
      isAdult
      countryOfOrigin
      ${CARD_MEDIA_FRAGMENT}
    }
  `

  const query = `
    query ($start: Int, $end: Int) {
      p1: Page(page: 1, perPage: 50) {
        airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: [TIME]) {
          ${scheduleNodeFields}
        }
      }
      p2: Page(page: 2, perPage: 50) {
        airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: [TIME]) {
          ${scheduleNodeFields}
        }
      }
      p3: Page(page: 3, perPage: 50) {
        airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: [TIME]) {
          ${scheduleNodeFields}
        }
      }
    }
  `

  const weekBucket = Math.floor(startSec / 86_400)
  try {
    const data = await queryAniList<{
      p1: { airingSchedules: RawAiringScheduleNode[] }
      p2: { airingSchedules: RawAiringScheduleNode[] }
      p3: { airingSchedules: RawAiringScheduleNode[] }
    }>(
      query,
      { start: startSec, end: endSec },
      `weekly_schedule_v1_${weekBucket}`,
    )

    const rawNodes = [
      ...(data.p1?.airingSchedules ?? []),
      ...(data.p2?.airingSchedules ?? []),
      ...(data.p3?.airingSchedules ?? []),
    ]

    const seenKeys = new Set<string>()
    const entries: WeeklyScheduleEntry[] = []
    const mappedAnimes: AnimeItem[] = []

    for (const node of rawNodes) {
      const m = node.media
      if (!m || m.isAdult) continue
      if (m.format === 'MUSIC') continue
      if (m.popularity < 800) continue
      if (!isRealCoverUrl(m.coverImage?.large)) continue

      const dedupeKey = `${m.id}_${node.episode}`
      if (seenKeys.has(dedupeKey)) continue
      seenKeys.add(dedupeKey)

      const anime = mapRawMedia(m)
      mappedAnimes.push(anime)
      entries.push({
        id: node.id,
        episode: node.episode,
        airingAt: node.airingAt,
        anime,
      })
    }

    indexAnimeItems(mappedAnimes)
    entries.sort((a, b) => a.airingAt - b.airingAt || b.anime.popularity - a.anime.popularity)
    return { items: entries, source: 'anilist' }
  } catch {
    const { FALLBACK_SEASONAL_ANIME } = await loadFallbackData()
    const fallbackPool = [
      ...Array.from(knownAnimeIndex.values()),
      ...FALLBACK_SEASONAL_ANIME,
    ]
    const seen = new Set<number>()
    const fallbackEntries: WeeklyScheduleEntry[] = []
    for (const anime of fallbackPool) {
      if (seen.has(anime.id) || !anime.nextAiringEpisode) continue
      seen.add(anime.id)
      fallbackEntries.push({
        id: anime.id * 1000 + anime.nextAiringEpisode.episode,
        episode: anime.nextAiringEpisode.episode,
        airingAt: anime.nextAiringEpisode.airingAt,
        anime,
      })
    }
    fallbackEntries.sort((a, b) => a.airingAt - b.airingAt)
    return { items: fallbackEntries, source: 'fallback' }
  }
}

const MOOD_GENRE_MAP: Record<MoodPresetId, string[] | undefined> = {
  all: undefined,
  action: ['Action', 'Adventure'],
  dark: ['Psychological', 'Thriller', 'Mystery', 'Horror'],
  comedy: ['Comedy', 'Slice of Life'],
  romance: ['Romance'],
  fantasy: ['Fantasy'],
  scifi: ['Sci-Fi', 'Mecha'],
  ecchi: ['Ecchi'],
}

interface MoodFitProfile {
  primaryGenres: string[]
  secondaryGenres: string[]
  penaltyGenres: string[]
  signatureTags: string[]
}

const MOOD_FIT_PROFILES: Record<MoodPresetId, MoodFitProfile> = {
  all: {
    primaryGenres: [],
    secondaryGenres: [],
    penaltyGenres: [],
    signatureTags: [],
  },
  action: {
    primaryGenres: ['Action'],
    secondaryGenres: ['Adventure', 'Supernatural', 'Sports'],
    penaltyGenres: ['Slice of Life', 'Music'],
    signatureTags: [
      'Battle Royale',
      'Martial Arts',
      'Swordplay',
      'Super Power',
      'Shounen',
      'Military',
      'Demons',
      'Gore',
      'Survival',
      'War',
      'Guns',
      'Assassins',
    ],
  },
  dark: {
    primaryGenres: ['Psychological', 'Thriller', 'Mystery', 'Horror'],
    secondaryGenres: ['Drama', 'Sci-Fi', 'Supernatural'],
    penaltyGenres: ['Comedy', 'Slice of Life', 'Ecchi', 'Sports'],
    signatureTags: [
      'Psychological',
      'Dark Fantasy',
      'Tragedy',
      'Conspiracy',
      'Anti-Hero',
      'Crime',
      'Detective',
      'Gore',
      'Revenge',
      'Survival',
      'Philosophy',
      'Dystopian',
      'Denpa',
      'Mind Games',
    ],
  },
  comedy: {
    primaryGenres: ['Comedy', 'Slice of Life'],
    secondaryGenres: ['Romance', 'Adventure'],
    penaltyGenres: ['Horror', 'Thriller', 'Psychological'],
    signatureTags: [
      'Parody',
      'Slapstick',
      'Gag Humor',
      'Surreal Comedy',
      'Satire',
      'Cute Girls Doing Cute Things',
      'Iyashikei',
      'School',
      'Work',
      'Meta',
      'Found Family',
    ],
  },
  romance: {
    primaryGenres: ['Romance'],
    secondaryGenres: ['Drama', 'Comedy', 'Slice of Life'],
    penaltyGenres: ['Horror', 'Mecha', 'Gore'],
    signatureTags: [
      'Love Triangle',
      'Heterosexual',
      'Couples',
      'Tsundere',
      'Coming of Age',
      'School',
      'Shoujo',
      'Josei',
      'Unrequited Love',
      'Marriage',
      'Co-habitation',
      'Tragedy',
    ],
  },
  fantasy: {
    primaryGenres: ['Fantasy'],
    secondaryGenres: ['Adventure', 'Action', 'Supernatural'],
    penaltyGenres: ['Sports', 'Mecha'],
    signatureTags: [
      'Magic',
      'Isekai',
      'Demons',
      'Mythology',
      'Reincarnation',
      'Swordplay',
      'Dark Fantasy',
      'Urban Fantasy',
      'Dungeon',
      'Dragons',
      'Elves',
      'Witch',
      'Alchemy',
    ],
  },
  scifi: {
    primaryGenres: ['Sci-Fi', 'Mecha'],
    secondaryGenres: ['Psychological', 'Action', 'Thriller'],
    penaltyGenres: ['Slice of Life', 'Sports'],
    signatureTags: [
      'Time Manipulation',
      'Cyberpunk',
      'Space',
      'Dystopian',
      'Real Robot',
      'Super Robot',
      'Post-Apocalyptic',
      'Virtual World',
      'Artificial Intelligence',
      'Space Opera',
      'Aliens',
      'Conspiracy',
    ],
  },
  ecchi: {
    primaryGenres: ['Ecchi'],
    secondaryGenres: ['Comedy', 'Romance', 'Fantasy', 'Action'],
    penaltyGenres: ['Horror'],
    signatureTags: [
      'Ecchi',
      'Harem',
      'Female Harem',
      'Nudity',
      'Monster Girl',
      'Succubus',
      'Nekomimi',
      'School',
      'Demons',
      'Magic',
    ],
  },
}

interface RawMoodMedia extends AniListRawMedia {
  tags?: Array<{ name: string; rank: number }>
}

function scoreMoodStyleFit(
  anime: AnimeItem,
  mood: MoodPresetId,
  tagRankMap: Map<string, number>,
): { sortScore: number; fitPercent: number; fitReason: string } {
  const avg = anime.averageScore ?? 72
  const popBoost = Math.min(10, Math.log10(Math.max(100, anime.popularity)) * 1.75)

  if (mood === 'all') {
    const sortScore = avg * 1.15 + popBoost
    const fitPercent = Math.min(99, Math.max(76, Math.round(avg + Math.min(9, popBoost * 0.85))))
    const topGenres = anime.genres.slice(0, 3).map(translateGenre)
    return {
      sortScore,
      fitPercent,
      fitReason: topGenres.join(' • ') || 'Yüksek Puanlı Başyapıt',
    }
  }

  const profile = MOOD_FIT_PROFILES[mood]
  const genreCount = Math.max(1, anime.genres.length)
  const matchedPrimary = anime.genres.filter((g) => profile.primaryGenres.includes(g))
  const matchedSecondary = anime.genres.filter((g) => profile.secondaryGenres.includes(g))
  const matchedPenalty = anime.genres.filter((g) => profile.penaltyGenres.includes(g))

  // 1) Genre relevance & purity (0–52 pts)
  const primaryPts = matchedPrimary.length > 0 ? 30 + Math.min(12, (matchedPrimary.length - 1) * 9) : 0
  const secondaryPts = Math.min(10, matchedSecondary.length * 5)
  const purityRatio = (matchedPrimary.length + matchedSecondary.length * 0.5) / genreCount
  const purityPts = purityRatio * 10
  const penaltyPts = matchedPenalty.length * 6.5

  // 2) Signature AniList vibe tag match (0–34 pts)
  const matchedTagLabels: string[] = []
  let tagPts = 0
  for (const sigTag of profile.signatureTags) {
    const rank = tagRankMap.get(sigTag) ?? (anime.tags.includes(sigTag) ? 68 : 0)
    if (rank >= 45) {
      tagPts += (rank / 100) * 11
      if (matchedTagLabels.length < 3) {
        matchedTagLabels.push(translateVibeTag(sigTag))
      }
    }
  }
  tagPts = Math.min(34, tagPts)

  // 3) Quality & credibility tie-breaker (0–28 pts)
  const qualityPts = Math.max(0, (avg - 60) * 0.58)
  const credPts = Math.min(6, popBoost * 0.6)

  const sortScore = primaryPts + secondaryPts + purityPts + tagPts + qualityPts + credPts - penaltyPts
  const fitPercent = Math.min(99, Math.max(72, Math.round(52 + sortScore * 0.45)))

  const reasonParts: string[] = []
  for (const g of matchedPrimary.slice(0, 2)) {
    reasonParts.push(translateGenre(g))
  }
  for (const t of matchedTagLabels) {
    if (!reasonParts.includes(t) && reasonParts.length < 3) {
      reasonParts.push(t)
    }
  }
  if (reasonParts.length === 0) {
    reasonParts.push(...anime.genres.slice(0, 2).map(translateGenre))
  }

  return {
    sortScore,
    fitPercent,
    fitReason: reasonParts.slice(0, 3).join(' • '),
  }
}

function matchesMoodAndLength(
  item: AnimeItem,
  mood: MoodPresetId,
  length: LengthPresetId,
  minScore: number,
  era: EraPresetId = 'any',
  finishedOnly = false,
): boolean {
  if (!isRealCoverUrl(item.coverImage)) return false
  if (item.averageScore !== null && item.averageScore < minScore) return false
  if (item.averageScore === null && minScore >= 75) return false
  if (finishedOnly && item.status !== 'FINISHED') return false

  const targetGenres = MOOD_GENRE_MAP[mood]
  if (targetGenres && !item.genres.some((g) => targetGenres.includes(g))) {
    return false
  }

  const eps = item.episodes
  if (length === 'short') {
    if (eps === null || eps > 14) return false
  } else if (length === 'medium') {
    if (eps === null || eps < 14 || eps > 28) return false
  } else if (length === 'long') {
    if (eps !== null && eps < 27) return false
  }

  const y = item.seasonYear
  if (era === 'modern' && (!y || y < 2020)) return false
  if (era === '2010s' && (!y || y < 2010 || y > 2019)) return false
  if (era === 'classic' && (!y || y > 2010)) return false

  return true
}

export async function fetchMoodRecommendations(
  mood: MoodPresetId,
  length: LengthPresetId,
  minScore: number,
  era: EraPresetId = 'any',
  finishedOnly = false,
  batchIndex = 0,
): Promise<DataResult<MoodRecommendationItem[]> & { hasMore: boolean }> {
  const genres = MOOD_GENRE_MAP[mood]
  const basePage = batchIndex * 4 + 1
  const variables: Record<string, unknown> = {
    p1: basePage,
    p2: basePage + 1,
    p3: basePage + 2,
    p4: basePage + 3,
    minScore: Math.max(50, minScore - 1),
    sort: mood === 'all' ? ['SCORE_DESC', 'POPULARITY_DESC'] : ['POPULARITY_DESC', 'SCORE_DESC'],
  }
  if (genres && genres.length > 0) {
    variables.genres = genres
  }
  if (length === 'short') {
    variables.maxEpisodes = 15
  } else if (length === 'medium') {
    variables.minEpisodes = 13
    variables.maxEpisodes = 29
  } else if (length === 'long') {
    variables.minEpisodes = 26
  }
  if (era === 'modern') {
    variables.startDateGreater = 20200000
  } else if (era === '2010s') {
    variables.startDateGreater = 20100000
    variables.startDateLesser = 20191231
  } else if (era === 'classic') {
    variables.startDateLesser = 20101231
  }
  if (finishedOnly) {
    variables.status = 'FINISHED'
  }

  const mediaFields = `
    ${CARD_MEDIA_FRAGMENT}
    tags {
      name
      rank
    }
  `

  const mediaArgs = `
    type: ANIME
    isAdult: false
    format_in: [TV, TV_SHORT, ONA, MOVIE]
    genre_in: $genres
    averageScore_greater: $minScore
    episodes_greater: $minEpisodes
    episodes_lesser: $maxEpisodes
    startDate_greater: $startDateGreater
    startDate_lesser: $startDateLesser
    status: $status
    sort: $sort
  `

  const query = `
    query (
      $p1: Int
      $p2: Int
      $p3: Int
      $p4: Int
      $genres: [String]
      $minScore: Int
      $minEpisodes: Int
      $maxEpisodes: Int
      $startDateGreater: FuzzyDateInt
      $startDateLesser: FuzzyDateInt
      $status: MediaStatus
      $sort: [MediaSort]
    ) {
      p1: Page(page: $p1, perPage: 50) {
        pageInfo { hasNextPage }
        media(${mediaArgs}) { ${mediaFields} }
      }
      p2: Page(page: $p2, perPage: 50) {
        pageInfo { hasNextPage }
        media(${mediaArgs}) { ${mediaFields} }
      }
      p3: Page(page: $p3, perPage: 50) {
        pageInfo { hasNextPage }
        media(${mediaArgs}) { ${mediaFields} }
      }
      p4: Page(page: $p4, perPage: 50) {
        pageInfo { hasNextPage }
        media(${mediaArgs}) { ${mediaFields} }
      }
    }
  `

  const localCandidates =
    batchIndex === 0
      ? deduplicateMainSeriesFast(
          Array.from(knownAnimeIndex.values()).filter((item) =>
            matchesMoodAndLength(item, mood, length, minScore, era, finishedOnly),
          ),
        )
      : []

  try {
    const data = await queryAniList<{
      p1: { pageInfo?: { hasNextPage?: boolean }; media: RawMoodMedia[] }
      p2: { pageInfo?: { hasNextPage?: boolean }; media: RawMoodMedia[] }
      p3: { pageInfo?: { hasNextPage?: boolean }; media: RawMoodMedia[] }
      p4: { pageInfo?: { hasNextPage?: boolean }; media: RawMoodMedia[] }
    }>(
      query,
      variables,
      `mood_pick_v4_${mood}_${length}_${minScore}_${era}_${finishedOnly ? 'fin' : 'all'}_b${batchIndex}`,
    )

    const allRaw: RawMoodMedia[] = [
      ...(data.p1?.media ?? []),
      ...(data.p2?.media ?? []),
      ...(data.p3?.media ?? []),
      ...(data.p4?.media ?? []),
    ]

    const tagRankByAnimeId = new Map<number, Map<string, number>>()
    const remoteItems: AnimeItem[] = []

    for (const raw of allRaw) {
      if (!isRealCoverUrl(raw.coverImage?.large)) continue
      const mapped = mapRawMedia(raw)
      if (raw.tags && raw.tags.length > 0) {
        const tagMap = new Map<string, number>()
        const topTags: string[] = []
        for (const t of raw.tags) {
          tagMap.set(t.name, t.rank)
          if (t.rank >= 50 && topTags.length < 10) {
            topTags.push(t.name)
          }
        }
        tagRankByAnimeId.set(mapped.id, tagMap)
        if (mapped.tags.length === 0) {
          mapped.tags = topTags
        }
      }
      remoteItems.push(mapped)
    }

    indexAnimeItems(remoteItems)

    const merged = deduplicateMainSeriesFast([...remoteItems, ...localCandidates]).filter(
      (item) => matchesMoodAndLength(item, mood, length, minScore, era, finishedOnly),
    )
    const pool = merged.length > 0 ? merged : deduplicateMainSeriesFast(remoteItems)

    const ranked = pool
      .map((anime) => {
        const tagMap = tagRankByAnimeId.get(anime.id) ?? new Map<string, number>()
        const scored = scoreMoodStyleFit(anime, mood, tagMap)
        return {
          anime,
          fitPercent: scored.fitPercent,
          fitReason: scored.fitReason,
          sortScore: scored.sortScore,
        }
      })
      .sort(
        (a, b) =>
          b.sortScore - a.sortScore ||
          (b.anime.averageScore ?? 0) - (a.anime.averageScore ?? 0) ||
          b.anime.popularity - a.anime.popularity,
      )
      .map(({ anime, fitPercent, fitReason }) => ({ anime, fitPercent, fitReason }))

    const hasMore = Boolean(data.p4?.pageInfo?.hasNextPage) && batchIndex < 4

    return {
      items: ranked,
      source: 'anilist',
      hasMore,
    }
  } catch {
    const fallbackRanked = localCandidates
      .map((anime) => {
        const scored = scoreMoodStyleFit(anime, mood, new Map())
        return { anime, fitPercent: scored.fitPercent, fitReason: scored.fitReason, sortScore: scored.sortScore }
      })
      .sort((a, b) => b.sortScore - a.sortScore)
      .map(({ anime, fitPercent, fitReason }) => ({ anime, fitPercent, fitReason }))
    return {
      items: fallbackRanked,
      source: 'fallback',
      hasMore: false,
    }
  }
}

const TAG_TR_MAP: Record<string, string> = {
  'Dark Fantasy': 'Karanlık Fantezi',
  Revenge: 'İntikam',
  Survival: 'Hayatta Kalma',
  Military: 'Askeri',
  'Time Manipulation': 'Zaman Yolculuğu',
  'Anti-Hero': 'Anti-Kahraman',
  Tragedy: 'Trajedi',
  Gore: 'Sert Aksiyon',
  Magic: 'Büyü',
  Demons: 'Şeytanlar',
  Isekai: 'Başka Dünya',
  Reincarnation: 'Reenkarnasyon',
  'Super Power': 'Süper Güç',
  Swordplay: 'Kılıç Sanatı',
  'Martial Arts': 'Dövüş Sanatları',
  School: 'Okul',
  Harem: 'Harem',
  'Female Harem': 'Harem',
  'Male Harem': 'Ters Harem',
  Detective: 'Dedektiflik',
  Crime: 'Suç & Gizem',
  'Coming of Age': 'Büyüme Hikayesi',
  'Urban Fantasy': 'Şehir Fantezisi',
  Conspiracy: 'Komplo',
  Philosophy: 'Felsefi',
  'Post-Apocalyptic': 'Kıyamet Sonrası',
  Space: 'Uzay',
  'Space Opera': 'Uzay Operası',
  Cyberpunk: 'Siberpunk',
  Dystopian: 'Distopya',
  'Found Family': 'Seçilmiş Aile',
  Vampire: 'Vampir',
  Mythology: 'Mitoloji',
  'Battle Royale': 'Hayatta Kalma Savaşı',
  'Ensemble Cast': 'Güçlü Ekip',
  'Female Protagonist': 'Kadın Başrol',
  'Male Protagonist': 'Erkek Başrol',
  Shounen: 'Shounen',
  Shoujo: 'Shoujo',
  Josei: 'Josei',
  War: 'Savaş',
  Guns: 'Silahlı Aksiyon',
  Assassins: 'Suikastçı',
  Psychological: 'Psikolojik',
  'Mind Games': 'Akıl Oyunları',
  Denpa: 'Sürreal Gerilim',
  Parody: 'Parodi',
  Slapstick: 'Absürt Komedi',
  'Gag Humor': 'Esprili Mizah',
  'Surreal Comedy': 'Sürreal Komedi',
  Satire: 'Hiciv',
  'Cute Girls Doing Cute Things': 'Sıcak Günlük Yaşam',
  Iyashikei: 'Huzurlu Atmosfer',
  Work: 'İş Yaşamı',
  Meta: 'Meta Mizah',
  'Love Triangle': 'Aşk Üçgeni',
  Heterosexual: 'Romantik İlişki',
  Couples: 'Çift Hikayesi',
  Tsundere: 'Tsundere',
  'Unrequited Love': 'Karşılıksız Aşk',
  Marriage: 'Evlilik',
  'Co-habitation': 'Aynı Evde Yaşam',
  Dungeon: 'Zindan Macerası',
  Dragons: 'Ejderhalar',
  Elves: 'Elfler',
  Witch: 'Cadı & Büyü',
  Alchemy: 'Simya',
  'Real Robot': 'Gerçekçi Mecha',
  'Super Robot': 'Süper Robot',
  'Virtual World': 'Sanal Dünya',
  'Artificial Intelligence': 'Yapay Zeka',
  Aliens: 'Uzaylılar',
  Ecchi: '16+ Ecchi',
  Nudity: 'Cesur Sahneler',
  'Monster Girl': 'Canavar Kızlar',
  Succubus: 'Succubus',
  Nekomimi: 'Nekomimi',
}

function translateVibeTag(tag: string): string {
  return TAG_TR_MAP[tag] ?? tag
}

interface RawSimilarMediaResponse {
  Media: (Omit<AniListRawMedia, 'recommendations'> & {
    tags?: Array<{ name: string; rank: number }>
    recommendations?: {
      nodes: Array<{
        rating: number
        mediaRecommendation: (AniListRawMedia & {
          isAdult?: boolean
          tags?: Array<{ name: string; rank: number }>
        }) | null
      }>
    }
  }) | null
}

/**
 * Finds the closest anime in tone, atmosphere, genres, and community taste to a user-selected anime.
 * Strictly returns main series (never bare Season 2/3 or recap movies).
 */
export async function fetchSimilarAnimeByVibe(
  sourceAnimeId: number,
  signal?: AbortSignal,
): Promise<{ source: AnimeItem; matches: SimilarAnimeMatch[] } | null> {
  const query = `
    query ($id: Int) {
      Media(id: $id, type: ANIME, isAdult: false) {
        ${CARD_MEDIA_FRAGMENT}
        tags {
          name
          rank
        }
        recommendations(perPage: 24, sort: [RATING_DESC]) {
          nodes {
            rating
            mediaRecommendation {
              isAdult
              ${CARD_MEDIA_FRAGMENT}
              tags {
                name
                rank
              }
            }
          }
        }
      }
    }
  `

  try {
    const data = await queryAniList<RawSimilarMediaResponse>(
      query,
      { id: sourceAnimeId },
      `similar_vibe_v1_${sourceAnimeId}`,
      { signal },
    )
    const rawSource = data.Media
    if (!rawSource) return null

    const sourceAnime = mapRawMedia(rawSource)
    indexAnimeItems([sourceAnime])

    const sourceGenreSet = new Set(sourceAnime.genres)
    const sourceTopTags = (rawSource.tags ?? [])
      .filter((t) => t.rank >= 55 && t.name !== 'Male Protagonist' && t.name !== 'Female Protagonist')
      .slice(0, 10)
      .map((t) => t.name)
    const sourceTagSet = new Set(sourceTopTags)

    const rawNodes = rawSource.recommendations?.nodes ?? []
    const maxRating = Math.max(
      1,
      ...rawNodes.map((n) => Math.max(0, n.rating ?? 0)),
    )

    const seenIds = new Set<number>([sourceAnime.id])
    const candidates: SimilarAnimeMatch[] = []
    const mappedToIndex: AnimeItem[] = []

    for (const node of rawNodes) {
      const rec = node.mediaRecommendation
      if (!rec || rec.isAdult || seenIds.has(rec.id)) continue
      if (rec.format === 'MUSIC' || !isRealCoverUrl(rec.coverImage?.large)) continue

      const mapped = mapRawMedia(rec)
      if (isSequelOrDerivative(mapped)) continue
      seenIds.add(mapped.id)
      mappedToIndex.push(mapped)

      const sharedGenres = mapped.genres.filter((g) => sourceGenreSet.has(g))
      const recTags = (rec.tags ?? [])
        .filter((t) => t.rank >= 50)
        .map((t) => t.name)
      const sharedTags = recTags
        .filter((t) => sourceTagSet.has(t))
        .slice(0, 3)

      const ratingNorm = Math.min(1, Math.log10(Math.max(1, node.rating) + 1) / Math.log10(maxRating + 1))
      const genreRatio =
        sourceGenreSet.size > 0
          ? sharedGenres.length / Math.min(3, sourceGenreSet.size)
          : 0.5
      const tagRatio =
        sourceTagSet.size > 0
          ? Math.min(1, sharedTags.length / 3)
          : 0.3

      const rawPercent = Math.round(
        68 + ratingNorm * 16 + Math.min(1, genreRatio) * 10 + tagRatio * 5,
      )
      const matchPercent = Math.max(72, Math.min(98, rawPercent))

      const vibeParts: string[] = []
      if (sharedTags.length > 0) {
        vibeParts.push(
          `Aynı his: ${sharedTags.slice(0, 2).map(translateVibeTag).join(', ')}`,
        )
      }
      if (sharedGenres.length > 0) {
        vibeParts.push(
          `Ortak tür: ${sharedGenres.slice(0, 2).map(translateGenre).join(', ')}`,
        )
      }
      if (vibeParts.length === 0) {
        vibeParts.push('Topluluk tarafından en çok benzetilen yapım')
      }

      candidates.push({
        anime: mapped,
        matchPercent,
        communityRating: Math.max(0, node.rating ?? 0),
        sharedGenres,
        sharedTags: sharedTags.map(translateVibeTag),
        reasonText: vibeParts.join(' • '),
      })
    }

    if (mappedToIndex.length > 0) {
      indexAnimeItems(mappedToIndex)
    }

    // Sort by composite similarity + community rating + score
    candidates.sort(
      (a, b) =>
        b.matchPercent - a.matchPercent ||
        b.communityRating - a.communityRating ||
        (b.anime.averageScore ?? 0) - (a.anime.averageScore ?? 0),
    )

    return {
      source: sourceAnime,
      matches: candidates.slice(0, 12),
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    return null
  }
}

interface RawCastCharacterEdge {
  role: string
  node: {
    id: number
    name: { full: string; native: string | null }
    image: { large: string | null }
    favourites: number
  } | null
  voiceActors: Array<{
    id: number
    name: { full: string; native: string | null }
    image: { large: string | null }
    favourites: number
  }>
}

interface RawCastMediaResponse {
  Media: {
    id: number
    idMal: number | null
    title: { romaji: string; english: string | null }
    coverImage: { extraLarge?: string | null; large: string | null }
    bannerImage: string | null
    averageScore: number | null
    seasonYear: number | null
    episodes: number | null
    studios?: { nodes: Array<{ name: string }> }
    mainCharacters?: { edges: RawCastCharacterEdge[] }
    supportingCharacters?: { edges: RawCastCharacterEdge[] }
  } | null
}

const themesMemoryCache = new Map<string, { openings: string[]; endings: string[] }>()
const vaRolesCache = new Map<number, VoiceActorNotableRole[]>()

export async function fetchAnimeThemesByMalId(
  malId: number | null,
  anilistId?: number,
  signal?: AbortSignal,
): Promise<{ openings: string[]; endings: string[] }> {
  const cacheKey = `${malId ?? 0}_${anilistId ?? 0}`
  const cached = themesMemoryCache.get(cacheKey)
  if (cached) return cached

  const params = new URLSearchParams()
  if (malId && malId > 0) params.set('malId', String(malId))
  if (anilistId && anilistId > 0) params.set('anilistId', String(anilistId))
  if (!params.toString()) return { openings: [], endings: [] }

  const controller = new AbortController()
  const onExternalAbort = () => controller.abort()
  signal?.addEventListener('abort', onExternalAbort, { once: true })
  const timer = window.setTimeout(() => controller.abort(), 9000)
  try {
    const res = await fetch(`/api/anime-themes?${params.toString()}`, {
      signal: controller.signal,
    })
    if (!res.ok) return { openings: [], endings: [] }
    const json = (await res.json()) as {
      openings?: string[]
      endings?: string[]
    }
    const result = {
      openings: Array.isArray(json.openings) ? json.openings : [],
      endings: Array.isArray(json.endings) ? json.endings : [],
    }
    if (result.openings.length > 0 || result.endings.length > 0) {
      themesMemoryCache.set(cacheKey, result)
    }
    return result
  } catch {
    return { openings: [], endings: [] }
  } finally {
    window.clearTimeout(timer)
    signal?.removeEventListener('abort', onExternalAbort)
  }
}

/**
 * Ultra-fast main + beloved supporting cast query in ONE lightweight GraphQL request.
 */
export async function fetchAnimeMainCastFast(
  animeId: number,
  signal?: AbortSignal,
): Promise<AnimeCastAndMusic | null> {
  const charEdgeFields = `
    edges {
      role
      node {
        id
        name {
          full
          native
        }
        image {
          large
        }
        favourites
      }
      voiceActors(language: JAPANESE, sort: [RELEVANCE, FAVOURITES_DESC]) {
        id
        name {
          full
          native
        }
        image {
          large
        }
        favourites
      }
    }
  `

  const query = `
    query ($id: Int) {
      Media(id: $id, type: ANIME, isAdult: false) {
        id
        idMal
        title {
          romaji
          english
        }
        coverImage {
          extraLarge
          large
        }
        bannerImage
        averageScore
        seasonYear
        episodes
        studios(isMain: true) {
          nodes {
            name
          }
        }
        mainCharacters: characters(role: MAIN, sort: [FAVOURITES_DESC, RELEVANCE], perPage: 8) {
          ${charEdgeFields}
        }
        supportingCharacters: characters(role: SUPPORTING, sort: [FAVOURITES_DESC], perPage: 8) {
          ${charEdgeFields}
        }
      }
    }
  `

  try {
    const data = await queryAniList<RawCastMediaResponse>(
      query,
      { id: animeId },
      `cast_fast_v3_${animeId}`,
      { signal },
    )
    const media = data.Media
    if (!media) return null

    const cachedThemes = themesMemoryCache.get(`${media.idMal ?? 0}_${media.id}`)

    const characters: AnimeCharacterEntry[] = []
    const seenIds = new Set<number>()

    const pushEdges = (
      edges: RawCastCharacterEdge[] | undefined,
      role: 'MAIN' | 'SUPPORTING',
      maxCount: number,
    ) => {
      let added = 0
      for (const edge of edges ?? []) {
        if (added >= maxCount) break
        if (!edge.node || seenIds.has(edge.node.id)) continue
        seenIds.add(edge.node.id)
        const primaryVa = edge.voiceActors?.[0] ?? null
        const voiceActor: VoiceActorDetail | null = primaryVa
          ? {
              id: primaryVa.id,
              name: primaryVa.name.full,
              nativeName: primaryVa.name.native,
              image: primaryVa.image?.large ?? null,
              favourites: primaryVa.favourites ?? 0,
              notableRoles: vaRolesCache.get(primaryVa.id) ?? [],
            }
          : null

        characters.push({
          id: edge.node.id,
          name: edge.node.name.full,
          nativeName: edge.node.name.native,
          image: edge.node.image?.large ?? null,
          favourites: edge.node.favourites ?? 0,
          role,
          voiceActor,
        })
        added++
      }
    }

    pushEdges(media.mainCharacters?.edges, 'MAIN', 8)
    pushEdges(media.supportingCharacters?.edges, 'SUPPORTING', 6)

    return {
      animeId: media.id,
      idMal: media.idMal,
      title: media.title.english || media.title.romaji,
      coverImage: media.coverImage.extraLarge || media.coverImage.large || '',
      bannerImage: media.bannerImage,
      averageScore: media.averageScore,
      seasonYear: media.seasonYear,
      episodes: media.episodes,
      studio: media.studios?.nodes?.[0]?.name ?? null,
      characters,
      openings: cachedThemes?.openings ?? [],
      endings: cachedThemes?.endings ?? [],
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    return null
  }
}

interface RawVaRolesResponse {
  Staff: {
    id: number
    characterMedia?: {
      edges: Array<{
        characters: Array<{ name: { full: string } } | null>
        node: {
          id: number
          title: { romaji: string; english: string | null }
          coverImage: { large: string | null }
        } | null
      }>
    }
  } | null
}

/**
 * Lightweight on-demand fetch for a voice actor's other notable roles, called ONLY when the user clicks "Seslendirme".
 */
export async function fetchVoiceActorNotableRoles(
  vaId: number,
  excludeAnimeId: number,
): Promise<VoiceActorNotableRole[]> {
  const cached = vaRolesCache.get(vaId)
  if (cached) {
    return cached.filter((r) => r.animeId !== excludeAnimeId).slice(0, 4)
  }

  const query = `
    query ($id: Int) {
      Staff(id: $id) {
        id
        characterMedia(perPage: 8, sort: [POPULARITY_DESC]) {
          edges {
            characters {
              name {
                full
              }
            }
            node {
              id
              title {
                romaji
                english
              }
              coverImage {
                large
              }
            }
          }
        }
      }
    }
  `

  try {
    const data = await queryAniList<RawVaRolesResponse>(
      query,
      { id: vaId },
      `va_roles_v1_${vaId}`,
    )
    const roles: VoiceActorNotableRole[] = []
    const seenMedia = new Set<number>()
    for (const cmEdge of data.Staff?.characterMedia?.edges ?? []) {
      if (!cmEdge.node || seenMedia.has(cmEdge.node.id)) continue
      seenMedia.add(cmEdge.node.id)
      roles.push({
        characterName: cmEdge.characters?.[0]?.name?.full ?? '',
        animeTitle: cmEdge.node.title.english || cmEdge.node.title.romaji,
        animeId: cmEdge.node.id,
        animeCover: cmEdge.node.coverImage?.large ?? null,
      })
    }
    vaRolesCache.set(vaId, roles)
    return roles.filter((r) => r.animeId !== excludeAnimeId).slice(0, 4)
  } catch {
    return []
  }
}

interface RawStudioResponse {
  Studio: {
    id: number
    name: string
    favourites: number
    media?: {
      nodes: Array<
        (AniListRawMedia & { type?: string; isAdult?: boolean }) | null
      >
    }
  } | null
}

export async function fetchStudioTopAnime(
  studioQuery: string,
  sortBy: 'SCORE' | 'POPULARITY' = 'SCORE',
  signal?: AbortSignal,
): Promise<StudioSpotlight | null> {
  const cleanName = studioQuery.trim()
  if (!cleanName) return null

  const sortToken = sortBy === 'SCORE' ? 'SCORE_DESC' : 'POPULARITY_DESC'
  const query = `
    query ($search: String, $sort: [MediaSort]) {
      Studio(search: $search) {
        id
        name
        favourites
        media(isMain: true, sort: $sort, perPage: 30) {
          nodes {
            type
            isAdult
            ${CARD_MEDIA_FRAGMENT}
          }
        }
      }
    }
  `

  try {
    const data = await queryAniList<RawStudioResponse>(
      query,
      { search: cleanName, sort: [sortToken, 'POPULARITY_DESC'] },
      `studio_v2_${cleanName.toLowerCase()}_${sortBy}`,
      { signal },
    )
    const studio = data.Studio
    if (!studio) return null

    const rawNodes = (studio.media?.nodes ?? []).filter(
      (n): n is AniListRawMedia & { type?: string; isAdult?: boolean } =>
        Boolean(n) &&
        n?.type === 'ANIME' &&
        !n?.isAdult &&
        n?.format !== 'MUSIC' &&
        isRealCoverUrl(n?.coverImage?.large),
    )

    const mapped = rawNodes.map((m) => mapRawMedia(m))
    indexAnimeItems(mapped)
    const deduped = deduplicateMainSeriesFast(mapped)
    const sorted =
      sortBy === 'SCORE'
        ? [...deduped].sort(
            (a, b) =>
              (b.averageScore ?? 0) - (a.averageScore ?? 0) ||
              b.popularity - a.popularity,
          )
        : [...deduped].sort((a, b) => b.popularity - a.popularity)

    return {
      id: studio.id,
      name: studio.name,
      favourites: studio.favourites ?? 0,
      items: sorted.slice(0, 18),
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    return null
  }
}

export async function fetchSeasonArchive(
  year: number,
  season: AnimeSeasonId,
  sortBy: 'SCORE' | 'POPULARITY' = 'SCORE',
  signal?: AbortSignal,
): Promise<DataResult<AnimeItem[]>> {
  const sortToken = sortBy === 'SCORE' ? 'SCORE_DESC' : 'POPULARITY_DESC'
  const variables: Record<string, unknown> = {
    year,
    sort: [sortToken, 'POPULARITY_DESC'],
  }
  if (season !== 'ALL') {
    variables.season = season
  }

  const query = `
    query ($year: Int, $season: MediaSeason, $sort: [MediaSort]) {
      Page(page: 1, perPage: 32) {
        media(
          type: ANIME
          isAdult: false
          seasonYear: $year
          season: $season
          format_in: [TV, TV_SHORT, ONA, MOVIE]
          sort: $sort
        ) {
          ${CARD_MEDIA_FRAGMENT}
        }
      }
    }
  `

  try {
    const data = await queryAniList<{ Page: { media: AniListRawMedia[] } }>(
      query,
      variables,
      `archive_v2_${year}_${season}_${sortBy}`,
      { signal },
    )
    const mapped = data.Page.media
      .filter((m) => isRealCoverUrl(m.coverImage?.large))
      .map((m) => mapRawMedia(m))
    indexAnimeItems(mapped)

    // Always deduplicate to main series only so seasons/recap movies never clutter the archive
    const items = deduplicateMainSeriesFast(mapped)
    const sorted =
      sortBy === 'SCORE'
        ? [...items].sort(
            (a, b) =>
              (b.averageScore ?? 0) - (a.averageScore ?? 0) ||
              b.popularity - a.popularity,
          )
        : [...items].sort((a, b) => b.popularity - a.popularity)

    return {
      items: sorted.slice(0, 20),
      source: 'anilist',
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    return {
      items: [],
      source: 'fallback',
    }
  }
}

const malStatsMemoryCache = new Map<number, MalAnimeStats>()

export async function fetchMalStatsForAnime(
  malId: number | null | undefined,
): Promise<MalAnimeStats | null> {
  if (!malId || !Number.isInteger(malId) || malId <= 0) return null
  const cached = malStatsMemoryCache.get(malId)
  if (cached) return cached
  try {
    const res = await fetch(`/api/anime-stats?malId=${malId}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return null
    const data = (await res.json()) as MalAnimeStats
    if (data && (data.members || data.score)) {
      malStatsMemoryCache.set(malId, data)
      return data
    }
    return null
  } catch {
    return null
  }
}

function pickFlagshipMalId(
  anime: AnimeItem,
  seasons: FranchiseRelation[],
): number | null {
  let bestMalId: number | null = null
  let bestPop = -1
  for (const s of seasons) {
    if (s.idMal && s.popularity > bestPop) {
      bestPop = s.popularity
      bestMalId = s.idMal
    }
  }
  return bestMalId ?? seasons[0]?.idMal ?? anime.idMal ?? null
}

export function computeSeriesOverallStats(
  anime: AnimeItem,
  franchise: FranchiseSplit,
  malStats?: MalAnimeStats | null,
): SeriesOverallStats {
  const seasons =
    franchise.seasons.length > 0
      ? franchise.seasons
      : [
          {
            id: anime.id,
            idMal: anime.idMal ?? null,
            relationType: 'MAIN',
            title: anime.title.english || anime.title.romaji,
            format: anime.format,
            seasonYear: anime.seasonYear,
            episodes: anime.episodes,
            averageScore: anime.averageScore,
            popularity: anime.popularity,
            coverImage: anime.coverImage,
          },
        ]

  let knownEpSum = 0
  let knownEpCount = 0
  let hasUnknownSeasonEpisodes = false
  const years: number[] = []
  const scores: number[] = []
  let peakPopularity = anime.popularity ?? 0

  for (const s of seasons) {
    if (s.popularity > peakPopularity) {
      peakPopularity = s.popularity
    }
    if (typeof s.episodes === 'number' && s.episodes > 0) {
      knownEpSum += s.episodes
      knownEpCount += 1
    } else if (
      s.id === anime.id &&
      anime.nextAiringEpisode &&
      anime.nextAiringEpisode.episode > 1
    ) {
      // Ongoing long-runner (e.g. One Piece, Detective Conan): derive exact aired count
      knownEpSum += anime.nextAiringEpisode.episode - 1
      knownEpCount += 1
      hasUnknownSeasonEpisodes = true
    } else {
      hasUnknownSeasonEpisodes = true
    }
    if (typeof s.seasonYear === 'number' && s.seasonYear > 1900) {
      years.push(s.seasonYear)
    }
    if (typeof s.averageScore === 'number' && s.averageScore > 0) {
      scores.push(s.averageScore)
    }
  }

  const minYear = years.length > 0 ? Math.min(...years) : anime.seasonYear
  const maxYear = years.length > 0 ? Math.max(...years) : anime.seasonYear
  const yearRange =
    minYear && maxYear
      ? minYear === maxYear
        ? String(minYear)
        : `${minYear} – ${maxYear}`
      : '—'

  const averageScore =
    scores.length > 0
      ? Math.round(scores.reduce((acc, v) => acc + v, 0) / scores.length)
      : anime.averageScore
  const peakScore = scores.length > 0 ? Math.max(...scores) : anime.averageScore
  const { logicalCount } = analyzeLogicalSeasons(seasons)
  const rootMalId = pickFlagshipMalId(anime, seasons)

  return {
    totalEpisodes: knownEpCount > 0 ? knownEpSum : anime.episodes,
    seasonCount: logicalCount,
    followUpCount: franchise.followUps.length,
    yearRange,
    averageScore,
    peakScore,
    peakPopularity,
    rootMalId,
    malStats: malStats ?? null,
    hasUnknownSeasonEpisodes,
    seasons,
    followUps: franchise.followUps,
  }
}

/**
 * Fast 1-hop head extension when user enters a multi-season franchise from a later season (e.g. S4 -> S1)
 * so every season in the franchise resolves to the exact same canonical season list.
 */
async function extendFranchiseHead(
  current: FranchiseSplit,
): Promise<FranchiseSplit> {
  if (current.seasons.length < 2) return current
  const head = current.seasons[0]
  if (!head) return current

  const query = `
    query ($id: Int) {
      Media(id: $id, type: ANIME, isAdult: false) {
        ${RELATION_NODE_FIELDS}
        ${NESTED_RELATIONS_3}
      }
    }
  `

  try {
    const data = await queryAniList<{ Media: AniListRawMedia }>(
      query,
      { id: head.id },
      `franchise_head_v1_${head.id}`,
      { priority: 'low' },
    )
    const headSplit = extractFranchiseFromNestedRaw(data.Media)
    const seenIds = new Set(current.seasons.map((s) => s.id))
    const prepended: FranchiseRelation[] = []
    for (const s of headSplit.seasons) {
      if (s.id === head.id) break
      if (!seenIds.has(s.id)) {
        seenIds.add(s.id)
        prepended.push(s)
      }
    }
    if (prepended.length === 0) return current

    const followUpMap = new Map(current.followUps.map((f) => [f.id, f]))
    for (const f of headSplit.followUps) {
      if (!seenIds.has(f.id) && !followUpMap.has(f.id)) {
        followUpMap.set(f.id, f)
      }
    }

    return {
      seasons: [...prepended, ...current.seasons],
      followUps: Array.from(followUpMap.values())
        .sort((a, b) => b.popularity - a.popularity)
        .slice(0, 6),
    }
  } catch {
    return current
  }
}

async function resolveExtendedFranchise(
  detail: AnimeItem,
  maxHops = 2,
): Promise<FranchiseSplit> {
  const existingCanonical = canonicalFranchiseCache.get(detail.id)
  if (existingCanonical && existingCanonical.seasons.length >= 2) {
    return existingCanonical
  }

  let franchise: FranchiseSplit =
    detail.franchise ?? extractInstantFranchiseFromItem(detail)

  // NESTED_RELATIONS_3 already traverses 3 full hops from `detail` (covering up to 4 entries in one shot).
  // Only fire an extra hop when the chain actually hit the 3-hop depth boundary (seasons.length >= 4)
  // so 1-3 season anime make ZERO wasted AniList requests!
  for (let hop = 0; hop < maxHops; hop++) {
    if (franchise.seasons.length < 4) break
    const needsHead = franchise.seasons[0]?.id !== detail.id
    const needsTail = franchise.seasons[franchise.seasons.length - 1]?.id !== detail.id
    const [headExt, tailExt] = await Promise.all([
      needsHead ? extendFranchiseHead(franchise) : Promise.resolve(franchise),
      needsTail ? extendFranchiseTail(franchise) : Promise.resolve(franchise),
    ])
    const seen = new Set<number>()
    const mergedSeasons: FranchiseRelation[] = []
    for (const s of [...headExt.seasons, ...franchise.seasons, ...tailExt.seasons]) {
      if (!seen.has(s.id)) {
        seen.add(s.id)
        mergedSeasons.push(s)
      }
    }
    const followUpMap = new Map<number, FranchiseRelation>()
    for (const f of [...headExt.followUps, ...franchise.followUps, ...tailExt.followUps]) {
      if (!seen.has(f.id) && !followUpMap.has(f.id)) {
        followUpMap.set(f.id, f)
      }
    }
    const nextFranchise: FranchiseSplit = {
      seasons: mergedSeasons,
      followUps: Array.from(followUpMap.values())
        .sort((a, b) => b.popularity - a.popularity)
        .slice(0, 6),
    }
    if (nextFranchise.seasons.length <= franchise.seasons.length) {
      franchise = nextFranchise
      break
    }
    franchise = nextFranchise
  }

  return registerCanonicalFranchise(franchise)
}

function fetchMalStatsBounded(
  malId: number | null | undefined,
  timeoutMs = 1000,
): Promise<MalAnimeStats | null> {
  if (!malId || !Number.isInteger(malId) || malId <= 0) {
    return Promise.resolve(null)
  }
  const cached = malStatsMemoryCache.get(malId)
  if (cached) return Promise.resolve(cached)

  return Promise.race([
    fetchMalStatsForAnime(malId),
    new Promise<null>((resolve) => {
      globalThis.setTimeout(() => resolve(null), timeoutMs)
    }),
  ])
}

export interface ModalHydratedBundle {
  anime: AnimeItem
  franchise: FranchiseSplit
  turkishSynopsis: string
}

const modalHydratedCache = new Map<number, ModalHydratedBundle>()
const modalHydratedInFlight = new Map<number, Promise<ModalHydratedBundle | null>>()

export function getCachedModalHydratedBundle(animeId: number): ModalHydratedBundle | null {
  return modalHydratedCache.get(animeId) ?? null
}

/**
 * Ultra-fast detail loader for AnimeDetailModal:
 * - Never blocks on slow external MAL API or multi-hop tail chains
 * - Resolves 1 fast AniList detail call + Turkish synopsis in parallel
 * - Deduplicates concurrent hover-prefetch and click calls
 */
export async function fetchModalHydratedBundle(
  animeId: number,
  seedAnime?: AnimeItem | null,
): Promise<ModalHydratedBundle | null> {
  const existing = modalHydratedCache.get(animeId)
  if (existing) return existing

  const pending = modalHydratedInFlight.get(animeId)
  if (pending) return pending

  const promise = (async (): Promise<ModalHydratedBundle | null> => {
    try {
      const detail = (await fetchAnimeDetailById(animeId)) ?? seedAnime ?? null
      if (!detail) return null

      const [franchise, turkishSynopsis] = await Promise.all([
        resolveExtendedFranchise(detail, 2),
        getTurkishSynopsis(detail),
      ])

      const enrichedAnime: AnimeItem = { ...detail, franchise }
      const bundle: ModalHydratedBundle = {
        anime: enrichedAnime,
        franchise,
        turkishSynopsis,
      }
      modalHydratedCache.set(animeId, bundle)
      return bundle
    } catch {
      return null
    } finally {
      modalHydratedInFlight.delete(animeId)
    }
  })()

  modalHydratedInFlight.set(animeId, promise)
  return promise
}

const fullSeriesBundleCache = new Map<
  number,
  { anime: AnimeItem; stats: SeriesOverallStats }
>()
const fullSeriesBundleInFlight = new Map<
  number,
  Promise<{ anime: AnimeItem; stats: SeriesOverallStats } | null>
>()

export function getCachedFullSeriesBundle(
  animeId: number,
): { anime: AnimeItem; stats: SeriesOverallStats } | null {
  return fullSeriesBundleCache.get(animeId) ?? null
}

/**
 * Resolves the FULL franchise chain (1 fast hop beyond AniList's 3-level cap)
 * and fetches verified MyAnimeList stats in parallel with bounded timeout for snappy comparisons.
 */
export async function fetchFullSeriesBundle(
  animeId: number,
): Promise<{ anime: AnimeItem; stats: SeriesOverallStats } | null> {
  const cached = fullSeriesBundleCache.get(animeId)
  if (cached) return cached

  const pending = fullSeriesBundleInFlight.get(animeId)
  if (pending) return pending

  const promise = (async () => {
    try {
      const detail = await fetchAnimeDetailById(animeId)
      if (!detail) return null

      const baseFranchise = detail.franchise ?? extractInstantFranchiseFromItem(detail)
      const initialMalId = pickFlagshipMalId(detail, baseFranchise.seasons)

      const [franchise, malStats] = await Promise.all([
        resolveExtendedFranchise(detail, 1),
        fetchMalStatsBounded(initialMalId, 1100),
      ])

      const enrichedAnime: AnimeItem = { ...detail, franchise }
      const stats = computeSeriesOverallStats(enrichedAnime, franchise, malStats)
      const bundle = { anime: enrichedAnime, stats }
      fullSeriesBundleCache.set(animeId, bundle)
      return bundle
    } finally {
      fullSeriesBundleInFlight.delete(animeId)
    }
  })()

  fullSeriesBundleInFlight.set(animeId, promise)
  return promise
}

const coverByIdCache = new Map<number, string>()

/**
 * Fetches crisp cover images for a batch of AniList IDs in a single tiny GraphQL query
 * so every curated Watch Order card always displays its real anime poster.
 */
export async function fetchAnimeCoversByIds(
  ids: number[],
): Promise<Record<number, string>> {
  const result: Record<number, string> = {}
  const missing: number[] = []

  for (const id of ids) {
    const cached = coverByIdCache.get(id) ?? knownAnimeIndex.get(id)?.coverImage
    if (cached && isRealCoverUrl(cached)) {
      result[id] = cached
    } else if (Number.isInteger(id) && id > 0) {
      missing.push(id)
    }
  }

  if (missing.length === 0) return result

  const query = `
    query ($ids: [Int]) {
      Page(page: 1, perPage: 25) {
        media(id_in: $ids, type: ANIME) {
          id
          coverImage {
            large
          }
        }
      }
    }
  `

  try {
    const sortedKey = [...missing].sort((a, b) => a - b).join(',')
    const data = await queryAniList<{
      Page: { media: Array<{ id: number; coverImage: { large?: string | null } }> }
    }>(query, { ids: missing }, `covers_v1_${sortedKey}`)

    for (const m of data.Page.media) {
      const url = m.coverImage?.large || ''
      if (isRealCoverUrl(url)) {
        coverByIdCache.set(m.id, url)
        result[m.id] = url
      }
    }
  } catch {
    // Graceful fallback to numbered badge
  }

  return result
}

/**
 * Builds an extended franchise bundle for ANY anime searched in the Watch Order tool.
 */
export async function fetchWatchOrderFranchise(
  animeId: number,
  seedAnime?: AnimeItem | null,
): Promise<{ anime: AnimeItem; franchise: FranchiseSplit } | null> {
  const detail = (await fetchAnimeDetailById(animeId)) ?? seedAnime ?? null
  if (!detail) return null
  const franchise = await resolveExtendedFranchise(detail, 2)
  return { anime: { ...detail, franchise }, franchise }
}
