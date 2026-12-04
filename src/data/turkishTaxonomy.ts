import type { AnimeItem, ThemeCollectionMeta, VibeTagId } from '../types/anime'

export const GENRE_TR: Record<string, string> = {
  Action: 'Aksiyon',
  Adventure: 'Macera',
  Comedy: 'Komedi',
  Drama: 'Dram',
  Ecchi: 'Ecchi',
  Fantasy: 'Fantastik',
  Horror: 'Korku',
  'Mahou Shoujo': 'Büyülü Kız',
  Mecha: 'Mecha',
  Music: 'Müzik',
  Mystery: 'Gizem',
  Psychological: 'Psikolojik',
  Romance: 'Romantizm',
  'Sci-Fi': 'Bilim Kurgu',
  'Slice of Life': 'Günlük Yaşam',
  Sports: 'Spor',
  Supernatural: 'Doğaüstü',
  Thriller: 'Gerilim',
}

export const FORMAT_TR: Record<string, string> = {
  TV: 'TV Serisi',
  TV_SHORT: 'Kısa Seri',
  MOVIE: 'Film',
  SPECIAL: 'Özel Bölüm',
  OVA: 'OVA',
  ONA: 'ONA',
  MUSIC: 'Müzik',
}

export const STATUS_TR: Record<string, string> = {
  RELEASING: 'Yayında',
  FINISHED: 'Tamamlandı',
  NOT_YET_RELEASED: 'Yakında',
  CANCELLED: 'İptal Edildi',
  HIATUS: 'Ara Verdi',
}

export const SEASON_TR: Record<string, string> = {
  WINTER: 'Kış',
  SPRING: 'İlkbahar',
  SUMMER: 'Yaz',
  FALL: 'Sonbahar',
}

export const THEME_COLLECTIONS: ThemeCollectionMeta[] = [
  {
    id: 'sezon',
    title: 'Bu Sezonun En İyi 10 Animesi',
    shortLabel: 'Sezon Top 10',
    eyebrow: 'Güncel Sezon Sıralaması',
    description:
      'Şu an yayınlanan seriler arasında topluluk puanı ve izlenme ivmesi en yüksek ilk 10 yapım.',
    accent: 'rose',
  },
  {
    id: 'ecchi',
    title: 'Ecchi Temasında En İyi 10 Anime',
    shortLabel: 'En İyi 10 Ecchi',
    eyebrow: 'Tematik Koleksiyon • 16+',
    description:
      'Komedi, aksiyon ve romantizm dozunu yüksek tutan, türünde en yüksek puana sahip 10 popüler ecchi serisi.',
    accent: 'rose',
    sensitive: true,
  },
  {
    id: 'isekai',
    title: 'En İyi 10 Isekai Animesi',
    shortLabel: 'En İyi 10 Isekai',
    eyebrow: 'Başka Dünyalar',
    description:
      'Farklı evrenlere geçiş, sıfırdan krallık kurma ve karanlık fantezi temalarının zirvedeki 10 temsilcisi.',
    accent: 'blue',
  },
  {
    id: 'aksiyon',
    title: 'En İyi 10 Aksiyon & Sakuga Animesi',
    shortLabel: 'En İyi 10 Aksiyon',
    eyebrow: 'Üst Düzey Animasyon',
    description:
      'Dövüş koreografisi, görsel efekt kalitesi ve temposuyla öne çıkan en yüksek puanlı 10 aksiyon serisi.',
    accent: 'amber',
  },
  {
    id: 'psikolojik',
    title: 'En İyi 10 Psikolojik & Gizem Animesi',
    shortLabel: 'Psikolojik & Gizem',
    eyebrow: 'Akıl Oyunları',
    description:
      'Ters köşe senaryoları, gerilimli atmosferi ve derin karakter incelemeleriyle unutulmaz 10 yapım.',
    accent: 'blue',
  },
  {
    id: 'cevher',
    title: 'Az Bilinen 10 Gizli Cevher',
    shortLabel: '10 Gizli Cevher',
    eyebrow: 'Keşfedilmeyi Bekleyenler',
    description:
      'Ana akımın gölgesinde kalmış ama yüksek izleyici puanıyla mutlaka şans verilmesi gereken 10 özel seri.',
    accent: 'emerald',
  },
]

export const VIBE_TAGS: Record<VibeTagId, { label: string; hint: string }> = {
  cerezlik: { label: 'Çerezlik', hint: 'Hızlı ve keyifli akar' },
  hikaye: { label: 'Hikayesi Sağlam', hint: 'Senaryosu sürükleyici' },
  gorsel: { label: 'Görsel Şölen', hint: 'Animasyonu üst düzey' },
  adrenalin: { label: 'Adrenalin', hint: 'Temposu hiç düşmüyor' },
  duygusal: { label: 'Duygusal', hint: 'İz bırakıyor' },
  klasik: { label: 'Kült Klasik', hint: 'Türünün mihenk taşı' },
}

export const TURKISH_TAGLINES: Record<number, string> = {
  154587: 'Büyücülük çağının ölümsüz elfi için zamanı yeniden anlamlandırma yolculuğu.',
  21: 'Hasır Şapka tayfasının efsanevi Grand Line serüveni hız kesmeden devam ediyor.',
  16498: 'Duvarların ardındaki özgürlük arayışının karanlık ve epik dönüm noktası.',
  113415: 'Lanetli enerjiler ve Shibuya gölgesinde çarpışan kadim büyücüler.',
  151807: 'En zayıf avcıdan gölgelerin hükümdarına yükselişin saf aksiyon hali.',
  101922: 'Kardeşini kurtarmak için kılıç kuşanan Tanjiro ve nefes teknikleri.',
  1535: 'Bir defter, iki dahi ve sınır tanımayan bir adalet satrancı.',
  5114: 'Simya yasaları uğruna verilen bedeller ve sarsılmaz kardeşlik bağı.',
  9253: 'Zaman çizgilerini büken bir mikrodalga ve telafisi zor kelebek etkileri.',
  163134: 'Doğaüstü yaratıklar, uzaylılar ve lise kaosu tek bir yüksek tempolu fırtınada.',
  171018: 'Ruhlar dünyası ile modern sokaklar arasında sıradışı bir buluşma.',
  11617: 'Şeytan soyluları, kutsal kılıçlar ve yüksek tempolu ecchi aksiyon klasiği.',
  20832: 'Gurme savaşları ve mutfakta sınırları zorlayan abartılı tepki sanatı.',
  101348: 'Sıradan bir lise öğrencisinin bambaşka bir dünyaya balçık olarak yeniden doğuşu.',
  21355: 'Ölümle sıfırlanan zaman döngüsünde umudu koruma mücadelesi.',
  112151: 'Zayıf görünen ama zekasıyla kuralları yıkan bir kahramanlık parodisi.',
  136430: 'Eşsiz büyü akademisinde güç dengelerini sarsan gizemli kılıç ustası.',
  127720:
    'Rudeus ve ekibinin Tehlikeli Kıta’dan eve dönüş yolunda büyüyen karanlık sırlar ve ikinci perde.',
  131586: 'Tek bir sahneyle kalpleri kazanan, çizimleriyle parlayan derin bir drama.',
  153288: 'Şöhret ışıklarının ardındaki karanlık sırrı kovalayan iki kardeş.',
}

export function translateGenre(genre: string): string {
  return GENRE_TR[genre] ?? genre
}

export function translateFormat(format: string | null): string {
  if (!format) return 'Seri'
  return FORMAT_TR[format] ?? format
}

export function translateStatus(status: string | null): string {
  if (!status) return 'Bilinmiyor'
  return STATUS_TR[status] ?? status
}

export function translateSeason(season: string | null, year: number | null): string | null {
  if (!season && !year) return null
  const seasonLabel = season ? SEASON_TR[season] ?? season : ''
  return `${seasonLabel} ${year ?? ''}`.trim()
}

export function getDisplayTitle(anime: AnimeItem): string {
  return anime.title.english || anime.title.romaji
}

export function buildTurkishSummary(anime: AnimeItem): string {
  if (anime.turkishTagline) return anime.turkishTagline
  if (TURKISH_TAGLINES[anime.id]) return TURKISH_TAGLINES[anime.id]

  const genres = anime.genres.slice(0, 3).map(translateGenre).join(', ')
  const studio = anime.studios[0] ? `${anime.studios[0]} stüdyosu imzalı ` : ''
  const score = anime.averageScore ? `Topluluk puanı %${anime.averageScore} seviyesinde.` : ''
  return `${studio}${genres || 'Anime'} türünde öne çıkan ${translateFormat(anime.format).toLowerCase()} yapımı. ${score}`.trim()
}

export function buildTurkishRichSynopsis(anime: AnimeItem): string {
  const title = getDisplayTitle(anime)
  const genres = anime.genres.map(translateGenre).join(', ')
  const seasonInfo = translateSeason(anime.season, anime.seasonYear)
  const studioInfo = anime.studios.length > 0 ? `${anime.studios.join(', ')} stüdyosu tarafından hazırlanan` : 'Öne çıkan'
  const episodeInfo = anime.episodes
    ? `${anime.episodes} bölümden oluşan`
    : 'bölüm akışı devam eden'
  const statusInfo = translateStatus(anime.status).toLowerCase()

  return `${title}, ${studioInfo} ${episodeInfo} bir ${translateFormat(anime.format).toLowerCase()} yapımıdır.${seasonInfo ? ` ${seasonInfo} döneminde izleyiciyle buluşan seri,` : ''} ${genres || 'çeşitli'} türlerini harmanlayarak şu an "${statusInfo}" statüsünde yer alıyor.`
}

export function getCurrentAnimeSeason(): {
  season: 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL'
  year: number
  labelTr: string
} {
  const now = new Date()
  const month = now.getMonth() + 1
  const year = now.getFullYear()

  let season: 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL' = 'FALL'
  if (month <= 3) season = 'WINTER'
  else if (month <= 6) season = 'SPRING'
  else if (month <= 9) season = 'SUMMER'

  return {
    season,
    year,
    labelTr: `${SEASON_TR[season]} ${year}`,
  }
}

export function getPosterPlaceholderSvg(title: string): string {
  const safe = title.replace(/[<>&"']/g, '').slice(0, 24)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 510"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#171b2d"/><stop offset="100%" stop-color="#090b12"/></linearGradient></defs><rect width="360" height="510" fill="url(#g)"/><rect x="28" y="34" width="304" height="442" rx="16" fill="none" stroke="#ffffff" stroke-opacity="0.08"/><text x="180" y="265" font-family="sans-serif" font-size="18" font-weight="600" fill="#cbd5e1" text-anchor="middle">${safe}</text></svg>`
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}
