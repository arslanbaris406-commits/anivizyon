export type ThemeCollectionId =
  | 'ecchi'
  | 'isekai'
  | 'aksiyon'
  | 'sezon'
  | 'psikolojik'
  | 'cevher'

export type VibeTagId =
  | 'cerezlik'
  | 'hikaye'
  | 'gorsel'
  | 'adrenalin'
  | 'duygusal'
  | 'klasik'

export interface AnimeTitle {
  romaji: string
  english: string | null
  native: string | null
}

export interface NextAiringEpisode {
  airingAt: number
  episode: number
  timeUntilAiring: number
}

export interface StreamingLink {
  site: string
  url: string
  color?: string | null
}

export interface AnimeRecommendation {
  id: number
  title: string
  coverImage: string
  score: number | null
  format: string | null
}

export interface FranchiseRelation {
  id: number
  idMal?: number | null
  relationType: string
  title: string
  format: string | null
  seasonYear: number | null
  episodes: number | null
  averageScore: number | null
  popularity: number
  coverImage: string
}

export interface FranchiseSplit {
  seasons: FranchiseRelation[]
  followUps: FranchiseRelation[]
}

export interface MalAnimeStats {
  malId: number | null
  members: number | null
  favorites: number | null
  score: number | null
  scoredBy: number | null
}

export interface SeriesOverallStats {
  totalEpisodes: number | null
  seasonCount: number
  followUpCount: number
  yearRange: string
  averageScore: number | null
  peakScore: number | null
  peakPopularity: number
  rootMalId: number | null
  malStats?: MalAnimeStats | null
  hasUnknownSeasonEpisodes: boolean
  seasons: FranchiseRelation[]
  followUps: FranchiseRelation[]
}

export interface AnimeItem {
  id: number
  idMal?: number | null
  title: AnimeTitle
  turkishTagline?: string
  description: string
  coverImage: string
  bannerImage: string | null
  averageScore: number | null
  popularity: number
  favourites?: number
  episodes: number | null
  duration: number | null
  format: string | null
  status: string | null
  season: string | null
  seasonYear: number | null
  genres: string[]
  tags: string[]
  studios: string[]
  isEcchi: boolean
  nextAiringEpisode: NextAiringEpisode | null
  trailerId: string | null
  trailerSite: string | null
  externalLinks: StreamingLink[]
  recommendations: AnimeRecommendation[]
  relations: FranchiseRelation[]
  franchise?: FranchiseSplit
}

export interface ThemeCollectionMeta {
  id: ThemeCollectionId
  title: string
  shortLabel: string
  eyebrow: string
  description: string
  accent: 'rose' | 'blue' | 'amber' | 'emerald'
  sensitive?: boolean
}

export interface CommunityComment {
  id: string
  animeId: number
  author: string
  authorToken?: string
  isMine?: boolean
  text: string
  vibe: VibeTagId
  isSpoiler?: boolean
  createdAt: string
}

export interface PollCandidate {
  anime: AnimeItem
  baseVotes: number
}

export type DataResult<T> = {
  items: T
  source: 'anilist' | 'fallback'
}

export type AppView = 'home' | 'hub'

export type HubTabId = 'schedule' | 'picker' | 'cast' | 'explore' | 'mylist'

export type ExploreSubMode = 'compare' | 'watchorder' | 'studio' | 'archive'

export type AnimeSeasonId = 'ALL' | 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL'

export interface StudioSpotlight {
  id: number
  name: string
  favourites: number
  items: AnimeItem[]
}

export interface VoiceActorNotableRole {
  characterName: string
  animeTitle: string
  animeId: number
  animeCover: string | null
}

export interface VoiceActorDetail {
  id: number
  name: string
  nativeName: string | null
  image: string | null
  favourites: number
  notableRoles: VoiceActorNotableRole[]
}

export interface AnimeCharacterEntry {
  id: number
  name: string
  nativeName: string | null
  image: string | null
  favourites: number
  role?: 'MAIN' | 'SUPPORTING'
  voiceActor: VoiceActorDetail | null
}

export interface AnimeCastAndMusic {
  animeId: number
  idMal: number | null
  title: string
  coverImage: string
  bannerImage: string | null
  averageScore: number | null
  seasonYear: number | null
  episodes: number | null
  studio: string | null
  characters: AnimeCharacterEntry[]
  openings: string[]
  endings: string[]
}

export type WatchStatus = 'watching' | 'plan' | 'completed'

export interface WatchProgressEntry {
  status: WatchStatus
  watchedEpisodes: number
  updatedAt: number
}

export interface WeeklyScheduleEntry {
  id: number
  episode: number
  airingAt: number
  anime: AnimeItem
}

export type MoodPresetId =
  | 'all'
  | 'action'
  | 'dark'
  | 'comedy'
  | 'romance'
  | 'fantasy'
  | 'scifi'
  | 'ecchi'

export type LengthPresetId = 'any' | 'short' | 'medium' | 'long'

export type EraPresetId = 'any' | 'modern' | '2010s' | 'classic'

export interface SimilarAnimeMatch {
  anime: AnimeItem
  matchPercent: number
  communityRating: number
  sharedGenres: string[]
  sharedTags: string[]
  reasonText: string
}

export interface MoodRecommendationItem {
  anime: AnimeItem
  fitPercent: number
  fitReason: string
}
