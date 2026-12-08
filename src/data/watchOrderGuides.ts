import { getDisplayTitle, translateFormat } from './turkishTaxonomy'
import type { AnimeItem, FranchiseSplit } from '../types/anime'

export interface WatchOrderStep {
  order: number
  anilistId: number
  title: string
  format: string
  year: number | null
  essential: boolean
  note: string
  coverImage?: string
}

export interface WatchOrderGuide {
  id: string
  franchise: string
  subtitle: string
  summary: string
  totalStepsLabel: string
  isCurated?: boolean
  matchKeywords?: string[]
  steps: WatchOrderStep[]
}

export const WATCH_ORDER_GUIDES: WatchOrderGuide[] = [
  {
    id: 'fate',
    franchise: 'Fate Serisi',
    subtitle: 'Ufotable Modern Rotası',
    summary:
      'En az spoiler ile en yüksek yapım kalitesini almak için önce UBW, ardından Heaven’s Feel üçlemesi ve en son geçmişi anlatan Fate/Zero izlenir.',
    totalStepsLabel: '5 Ana Durak',
    isCurated: true,
    matchKeywords: ['fate/stay', 'fate/zero', 'unlimited blade works', 'heavens feel', "heaven's feel"],
    steps: [
      {
        order: 1,
        anilistId: 19603,
        title: 'Fate/stay night: Unlimited Blade Works',
        format: 'TV • 25 Bölüm (+ Prolog)',
        year: 2014,
        essential: true,
        note: 'Evrenin kurallarını ve Kutsal Kase Savaşı’nı en net anlatan modern giriş noktası.',
      },
      {
        order: 2,
        anilistId: 20791,
        title: "Fate/stay night: Heaven's Feel I. presage flower",
        format: 'Film • 120 dk',
        year: 2017,
        essential: true,
        note: 'Aynı savaşın çok daha karanlık ve derin Sakura rotasının ilk filmi.',
      },
      {
        order: 3,
        anilistId: 21718,
        title: "Fate/stay night: Heaven's Feel II. lost butterfly",
        format: 'Film • 117 dk',
        year: 2019,
        essential: true,
        note: 'Üçlemenin zirve aksiyon ve psikolojik kırılma noktası.',
      },
      {
        order: 4,
        anilistId: 21719,
        title: "Fate/stay night: Heaven's Feel III. spring song",
        format: 'Film • 122 dk',
        year: 2020,
        essential: true,
        note: 'Ana üçlemenin tüm gizemlerini kapatan final filmi.',
      },
      {
        order: 5,
        anilistId: 10087,
        title: 'Fate/Zero (Sezon 1 & 2)',
        format: 'TV • 25 Bölüm',
        year: 2011,
        essential: true,
        note: '10 yıl önceki 4. savaşı anlatır. Heaven’s Feel sonrası izlendiğinde spoiler yemeden zirve etki verir.',
      },
    ],
  },
  {
    id: 'aot',
    franchise: 'Attack on Titan',
    subtitle: 'Eksiksiz Final Bölümleri Sırası',
    summary:
      'Final Season birden fazla kısım ve 2 uzun özel bölüme bölündüğü için özellikle 4. sezondan sonra sırayı karıştırmamak gerekir.',
    totalStepsLabel: '7 Ana Durak',
    isCurated: true,
    matchKeywords: ['attack on titan', 'shingeki no kyojin'],
    steps: [
      {
        order: 1,
        anilistId: 16498,
        title: 'Attack on Titan (Sezon 1)',
        format: 'TV • 25 Bölüm',
        year: 2013,
        essential: true,
        note: 'Duvarların düşüşü ve Keşif Birliği’ne katılış.',
      },
      {
        order: 2,
        anilistId: 20958,
        title: 'Attack on Titan (Sezon 2)',
        format: 'TV • 12 Bölüm',
        year: 2017,
        essential: true,
        note: 'Kısa ama serinin en büyük ihanet ve gizemlerini açan sezon.',
      },
      {
        order: 3,
        anilistId: 99147,
        title: 'Attack on Titan (Sezon 3 — Kısım 1)',
        format: 'TV • 12 Bölüm',
        year: 2018,
        essential: true,
        note: 'Kraliyet politikaları ve Levi’nin geçmişi.',
      },
      {
        order: 4,
        anilistId: 104578,
        title: 'Attack on Titan (Sezon 3 — Kısım 2)',
        format: 'TV • 10 Bölüm',
        year: 2019,
        essential: true,
        note: 'Shiganshina Savaşı ve bodrum katının gerçeği.',
      },
      {
        order: 5,
        anilistId: 110277,
        title: 'The Final Season (Kısım 1)',
        format: 'TV • 16 Bölüm',
        year: 2020,
        essential: true,
        note: '4 yıl zaman atlaması ve Marley cephesi (MAPPA dönemi).',
      },
      {
        order: 6,
        anilistId: 131681,
        title: 'The Final Season (Kısım 2)',
        format: 'TV • 12 Bölüm',
        year: 2022,
        essential: true,
        note: 'Yollar (Paths) ve Rumbling’in başlangıcı.',
      },
      {
        order: 7,
        anilistId: 146984,
        title: 'The Final Chapters (Özel Bölüm 1 & 2)',
        format: '2 Uzun Özel Bölüm',
        year: 2023,
        essential: true,
        note: 'Yaklaşık 60 dk ve 85 dk’lık iki büyük final bölümüyle seri tamamen biter.',
      },
    ],
  },
  {
    id: 'bleach',
    franchise: 'Bleach (Filler’sız)',
    subtitle: 'Sadece Manga Kanon Rotası',
    summary:
      'Klasik 366 bölümlük serideki ~%45 filler arcları atlayarak doğrudan manga akışıyla modern TYBW sezonlarına bağlanabilirsin.',
    totalStepsLabel: '4 Ana Durak',
    isCurated: true,
    matchKeywords: ['bleach'],
    steps: [
      {
        order: 1,
        anilistId: 269,
        title: 'Bleach (2004–2012) — Kanon Bölümler',
        format: 'TV • 366 Bölüm (Filler hariç ~203)',
        year: 2004,
        essential: true,
        note: 'Atlanacak büyük filler arcları: 64–108 (Bount), 168–189, 230–265, 317–341. Final kanon: 342–366.',
      },
      {
        order: 2,
        anilistId: 116674,
        title: 'Bleach: Thousand-Year Blood War',
        format: 'TV • 13 Bölüm',
        year: 2022,
        essential: true,
        note: 'Bin Yıllık Kan Savaşı’nın modern animasyonlu 1. kısmı. 366. bölümden doğrudan devam eder.',
      },
      {
        order: 3,
        anilistId: 159322,
        title: 'Bleach: TYBW — The Separation',
        format: 'TV • 13 Bölüm',
        year: 2023,
        essential: true,
        note: 'Savaşın ikinci perdesi; manga dışı yeni yazar onaylı sahneler içerir.',
      },
      {
        order: 4,
        anilistId: 169755,
        title: 'Bleach: TYBW — The Conflict',
        format: 'TV • 14 Bölüm',
        year: 2024,
        essential: true,
        note: 'Ruh Kralı Sarayı çatışmalarını işleyen 3. kısım.',
      },
    ],
  },
  {
    id: 'demonslayer',
    franchise: 'Demon Slayer',
    subtitle: 'Film vs TV Karışıklığı Olmadan',
    summary:
      'Mugen Train hem film hem 7 bölümlük TV versiyonuna sahiptir; TV versiyonunun 1. bölümü orijinal Rengoku bölümü içerdiği için önerilir.',
    totalStepsLabel: '5 Ana Durak',
    isCurated: true,
    matchKeywords: ['demon slayer', 'kimetsu no yaiba'],
    steps: [
      {
        order: 1,
        anilistId: 101922,
        title: 'Demon Slayer: Kimetsu no Yaiba (Sezon 1)',
        format: 'TV • 26 Bölüm',
        year: 2019,
        essential: true,
        note: 'Tanjiro’nun yolculuğu ve Natagumo Dağı arci.',
      },
      {
        order: 2,
        anilistId: 112151,
        title: 'Mugen Train (Film veya 7 Bölümlük TV Arc)',
        format: 'Film 117 dk / TV 7 Bölüm',
        year: 2020,
        essential: true,
        note: 'İkisi aynı hikayeyi anlatır. Sadece birini seçmen yeterli; TV sürümü +1 yeni giriş bölümü sunar.',
      },
      {
        order: 3,
        anilistId: 142329,
        title: 'Entertainment District Arc (Sezon 2)',
        format: 'TV • 11 Bölüm',
        year: 2021,
        essential: true,
        note: 'Tengen Uzui ile animasyon kalitesinin zirveye çıktığı arc.',
      },
      {
        order: 4,
        anilistId: 145139,
        title: 'Swordsmith Village Arc (Sezon 3)',
        format: 'TV • 11 Bölüm',
        year: 2023,
        essential: true,
        note: 'Kılıç Ustaları Köyü ve iki Üst Ay savaşı.',
      },
      {
        order: 5,
        anilistId: 166240,
        title: 'Hashira Training Arc (Sezon 4)',
        format: 'TV • 8 Bölüm',
        year: 2024,
        essential: true,
        note: 'Sonsuzluk Kalesi (Infinity Castle) final film üçlemesine hazırlık sezonu.',
      },
    ],
  },
  {
    id: 'naruto',
    franchise: 'Naruto (Filler’sız)',
    subtitle: 'Klasik + Shippuden Kanon Rotası',
    summary:
      'Naruto ve Shippuden toplam 720 bölümdür; ancak filler arcları atlayarak ~420 kanon bölümde hikayeyi kopmadan bitirebilirsin.',
    totalStepsLabel: '4 Ana Durak',
    isCurated: true,
    matchKeywords: ['naruto'],
    steps: [
      {
        order: 1,
        anilistId: 20,
        title: 'Naruto (2002) — Kanon Bölümler',
        format: 'TV • 220 Bölüm (1–135 + 220)',
        year: 2002,
        essential: true,
        note: '136–219 arası neredeyse tamamen filler’dır; 135’ten sonra doğrudan 220. bölümün ikinci yarısını izleyip Shippuden’e geç.',
      },
      {
        order: 2,
        anilistId: 1735,
        title: 'Naruto: Shippuden — Kanon Bölümler',
        format: 'TV • 500 Bölüm (~295 Kanon)',
        year: 2007,
        essential: true,
        note: 'Büyük filler arcları: 57–71, 90–112, 144–151, 170–196, 223–242, 290–295, 394–413, 427–450.',
      },
      {
        order: 3,
        anilistId: 16870,
        title: 'The Last: Naruto the Movie',
        format: 'Film • 112 dk',
        year: 2014,
        essential: true,
        note: 'Tek resmi kanon Naruto filmi; Shippuden 493. bölüm civarı veya final sonrası izlenir.',
      },
      {
        order: 4,
        anilistId: 97938,
        title: 'Boruto: Naruto Next Generations',
        format: 'TV • 293 Bölüm',
        year: 2017,
        essential: false,
        note: 'Yeni nesil devam serisi; yalnızca manga kanon bölümleri izlemek isteyenler için isteğe bağlıdır.',
      },
    ],
  },
  {
    id: 'monogatari',
    franchise: 'Monogatari Serisi',
    subtitle: 'Roman (Yazar) Yayın Sırası',
    summary:
      'Kronolojik sırayı değil, yazar Nisio Isin’in gizemleri bilinçli açtığı roman/yayın sırasını takip etmek hikayenin kurgusunu korur.',
    totalStepsLabel: '9 Ana Durak',
    isCurated: true,
    matchKeywords: ['monogatari', 'bakemonogatari', 'kizumonogatari', 'nisemonogatari'],
    steps: [
      {
        order: 1,
        anilistId: 5081,
        title: 'Bakemonogatari',
        format: 'TV • 15 Bölüm',
        year: 2009,
        essential: true,
        note: 'Serinin başlangıcı. Son 3 bölüm (13–15) web özel bölümüdür, mutlaka tamamla.',
      },
      {
        order: 2,
        anilistId: 9260,
        title: 'Kizumonogatari I–III (Film Üçlemesi)',
        format: '3 Film',
        year: 2016,
        essential: true,
        note: 'Araragi’nin vampirle tanıştığı başlangıç hikayesi. Bakemonogatari’den hemen sonra izlenir.',
      },
      {
        order: 3,
        anilistId: 11597,
        title: 'Nisemonogatari',
        format: 'TV • 11 Bölüm',
        year: 2012,
        essential: true,
        note: 'Kız kardeşler ve Kaiki karakterini tanıtan kilit sezon.',
      },
      {
        order: 4,
        anilistId: 15689,
        title: 'Nekomonogatari (Black)',
        format: 'TV Özel • 4 Bölüm',
        year: 2012,
        essential: true,
        note: 'Hanekawa’nın Altın Hafta geçmişini anlatır.',
      },
      {
        order: 5,
        anilistId: 17074,
        title: 'Monogatari Series: Second Season',
        format: 'TV • 26 Bölüm',
        year: 2013,
        essential: true,
        note: 'Serinin en yüksek puanlı ana hikaye yayları burada birleşir.',
      },
      {
        order: 6,
        anilistId: 20593,
        title: 'Hanamonogatari',
        format: 'TV • 5 Bölüm',
        year: 2014,
        essential: false,
        note: 'Kanbaru odaklı gelecek kesiti; Second Season sonrası iyi oturur.',
      },
      {
        order: 7,
        anilistId: 20918,
        title: 'Tsukimonogatari',
        format: 'TV • 4 Bölüm',
        year: 2014,
        essential: true,
        note: 'Final sezonuna geçişin ilk ciddi uyarısı.',
      },
      {
        order: 8,
        anilistId: 21262,
        title: 'Owarimonogatari (Sezon 1 & 2)',
        format: 'TV • 12 + 7 Bölüm',
        year: 2015,
        essential: true,
        note: 'Ougi gizemini ve tüm ana serinin büyük düğümünü çözer.',
      },
      {
        order: 9,
        anilistId: 100815,
        title: 'Zoku Owarimonogatari',
        format: 'TV / Film • 6 Bölüm',
        year: 2018,
        essential: false,
        note: 'Ana hikayenin duygusal kapanış epilogu.',
      },
    ],
  },
  {
    id: 'jojo',
    franchise: "JoJo's Bizarre Adventure",
    subtitle: 'Part Atlamadan Kesintisiz Sıra',
    summary:
      'Her Part yeni bir nesil Joestar ve farklı bir tür hissi sunar; ancak güç sistemi ve soy bağı doğrudan devam ettiği için Part 1’den başlanır.',
    totalStepsLabel: '6 Ana Part',
    isCurated: true,
    matchKeywords: ['jojo', 'stardust crusaders', 'golden wind', 'stone ocean', 'diamond is unbreakable'],
    steps: [
      {
        order: 1,
        anilistId: 14719,
        title: 'Part 1 & 2: Phantom Blood + Battle Tendency',
        format: 'TV • 26 Bölüm',
        year: 2012,
        essential: true,
        note: 'İlk 9 bölüm Dio’nun kökeni (Part 1), 10–26 arası serinin ritmini uçuran Joseph Joestar (Part 2).',
      },
      {
        order: 2,
        anilistId: 20474,
        title: 'Part 3: Stardust Crusaders',
        format: 'TV • 24 Bölüm',
        year: 2014,
        essential: true,
        note: 'İkonik Stand sistemi ve Jotaro’nun Mısır yolculuğu burada başlar.',
      },
      {
        order: 3,
        anilistId: 20799,
        title: 'Part 3: Battle in Egypt',
        format: 'TV • 24 Bölüm',
        year: 2015,
        essential: true,
        note: 'Stardust Crusaders’ın ikinci yarısı ve efsanevi final karşılaşması.',
      },
      {
        order: 4,
        anilistId: 21450,
        title: 'Part 4: Diamond is Unbreakable',
        format: 'TV • 39 Bölüm',
        year: 2016,
        essential: true,
        note: 'Morioh kasabasında geçen gizem-gerilim tonlu sevilen sezon.',
      },
      {
        order: 5,
        anilistId: 102883,
        title: 'Part 5: Golden Wind',
        format: 'TV • 39 Bölüm',
        year: 2018,
        essential: true,
        note: 'İtalya’da geçen yüksek tempolu stratejik Stand savaşları.',
      },
      {
        order: 6,
        anilistId: 131942,
        title: 'Part 6: Stone Ocean',
        format: 'TV • 38 Bölüm',
        year: 2021,
        essential: true,
        note: 'Orijinal Joestar evreninin tüm hikayesini kapatan 6. kısım.',
      },
    ],
  },
  {
    id: 'evangelion',
    franchise: 'Neon Genesis Evangelion',
    subtitle: 'Klasik TV + Rebuild Sırası',
    summary:
      'Önce 1995 orijinal TV serisi ve End of Evangelion izlenir; ardından hikayeyi baştan yorumlayan 4 filmlik Rebuild serisine geçilir.',
    totalStepsLabel: '6 Ana Durak',
    isCurated: true,
    matchKeywords: ['evangelion'],
    steps: [
      {
        order: 1,
        anilistId: 30,
        title: 'Neon Genesis Evangelion',
        format: 'TV • 26 Bölüm',
        year: 1995,
        essential: true,
        note: 'Mecha türünü psikolojik dramaya dönüştüren temel klasik. 25–26. bölümleri atlama.',
      },
      {
        order: 2,
        anilistId: 32,
        title: 'The End of Evangelion',
        format: 'Film • 87 dk',
        year: 1997,
        essential: true,
        note: 'TV serisinin son 2 bölümüyle eşzamanlı dış dünyada yaşanan gerçek final.',
      },
      {
        order: 3,
        anilistId: 2759,
        title: 'Evangelion: 1.0 You Are (Not) Alone',
        format: 'Film • 98 dk',
        year: 2007,
        essential: false,
        note: 'Rebuild dörtlemesinin ilk filmi; ilk 6 bölümü modern görselle yeniden anlatır.',
      },
      {
        order: 4,
        anilistId: 3784,
        title: 'Evangelion: 2.0 You Can (Not) Advance',
        format: 'Film • 112 dk',
        year: 2009,
        essential: false,
        note: 'Hikayenin orijinal seriden tamamen ayrılmaya başladığı kırılma filmi.',
      },
      {
        order: 5,
        anilistId: 3785,
        title: 'Evangelion: 3.0 You Can (Not) Redo',
        format: 'Film • 96 dk',
        year: 2012,
        essential: false,
        note: '14 yıl zaman atlamasıyla bambaşka bir yöne evrilen üçüncü film.',
      },
      {
        order: 6,
        anilistId: 3786,
        title: 'Evangelion: 3.0+1.0 Thrice Upon a Time',
        format: 'Film • 155 dk',
        year: 2021,
        essential: false,
        note: 'Hideaki Anno’nun tüm Evangelion efsanesine veda ettiği kapanış filmi.',
      },
    ],
  },
  {
    id: 'steinsgate',
    franchise: 'Steins;Gate',
    subtitle: 'Yayın Sırası (Önerilen)',
    summary:
      'Zaman çizgisi sürprizini bozmamak için ilk deneyimde mutlaka orijinal 24 bölüm tamamlanıp ardından 23β ve Steins;Gate 0 izlenmelidir.',
    totalStepsLabel: '4 Ana Durak',
    isCurated: true,
    matchKeywords: ['steins;gate', 'steins gate'],
    steps: [
      {
        order: 1,
        anilistId: 9253,
        title: 'Steins;Gate',
        format: 'TV • 24 Bölüm',
        year: 2011,
        essential: true,
        note: 'Ana hikaye. İlk 10 bölüm sabırla dünyayı kurar, 12. bölümden sonra temposu hiç düşmez.',
      },
      {
        order: 2,
        anilistId: 10863,
        title: 'Steins;Gate: Egoistic Poriomania (OVA)',
        format: 'OVA • 1 Bölüm',
        year: 2012,
        essential: false,
        note: '25. bölüm sayılan keyifli kapanış bölümü.',
      },
      {
        order: 3,
        anilistId: 11577,
        title: 'Steins;Gate: The Movie − Load Region of Déjà Vu',
        format: 'Film • 90 dk',
        year: 2013,
        essential: false,
        note: 'OVA sonrasını anlatan duygusal devam filmi.',
      },
      {
        order: 4,
        anilistId: 21127,
        title: 'Steins;Gate 0',
        format: 'TV • 23 Bölüm',
        year: 2018,
        essential: true,
        note: 'Alternatif 23β zaman çizgisinde Okabe’nin diğer mücadelesini anlatan yan/devam sezonu.',
      },
    ],
  },
  {
    id: 'codegeass',
    franchise: 'Code Geass',
    subtitle: 'Orijinal TV + Alternatif Film Farkı',
    summary:
      'Lelouch’un orijinal hikayesi R1 ve R2 ile eksiksiz biter; Re;surrection filmi ise özet film üçlemesinin alternatif zaman çizgisine bağlıdır.',
    totalStepsLabel: '3 Ana Durak',
    isCurated: true,
    matchKeywords: ['code geass'],
    steps: [
      {
        order: 1,
        anilistId: 1575,
        title: 'Code Geass: Lelouch of the Rebellion (R1)',
        format: 'TV • 25 Bölüm',
        year: 2006,
        essential: true,
        note: 'Lelouch’un Geass gücünü elde edip Zero kimliğiyle isyanı başlattığı ilk sezon.',
      },
      {
        order: 2,
        anilistId: 2904,
        title: 'Code Geass: Lelouch of the Rebellion R2',
        format: 'TV • 25 Bölüm',
        year: 2008,
        essential: true,
        note: 'Anime tarihinin en iyi finallerinden biriyle ana hikayeyi tamamen kapatır.',
      },
      {
        order: 3,
        anilistId: 101811,
        title: 'Code Geass: Lelouch of the Re;surrection',
        format: 'Film • 112 dk',
        year: 2019,
        essential: false,
        note: 'Alternatif zaman çizgisi devam filmi (R2’nin orijinal finalini bozmaz; “ya devam etseydi?” tadında).',
      },
    ],
  },
]

export function findCuratedWatchGuide(anime: AnimeItem): WatchOrderGuide | null {
  for (const guide of WATCH_ORDER_GUIDES) {
    if (guide.steps.some((s) => s.anilistId === anime.id)) {
      return guide
    }
  }
  const haystack = `${anime.title.english ?? ''} ${anime.title.romaji}`.toLowerCase()
  for (const guide of WATCH_ORDER_GUIDES) {
    if (guide.matchKeywords?.some((kw) => haystack.includes(kw))) {
      return guide
    }
  }
  return null
}

/**
 * Dynamically creates a crisp chronological Turkish Watch Order guide for ANY anime on AniList
 * using its resolved prequel/sequel franchise chain + movies/specials.
 */
export function buildDynamicWatchOrderGuide(
  anime: AnimeItem,
  franchise: FranchiseSplit,
): WatchOrderGuide {
  const title = getDisplayTitle(anime)
  const seasons =
    franchise.seasons.length > 0
      ? franchise.seasons
      : [
          {
            id: anime.id,
            idMal: anime.idMal ?? null,
            relationType: 'MAIN',
            title,
            format: anime.format,
            seasonYear: anime.seasonYear,
            episodes: anime.episodes,
            averageScore: anime.averageScore,
            popularity: anime.popularity,
            coverImage: anime.coverImage,
          },
        ]

  const steps: WatchOrderStep[] = []

  seasons.forEach((s, idx) => {
    const epPart = s.episodes ? `${s.episodes} Bölüm` : 'Devam ediyor'
    steps.push({
      order: steps.length + 1,
      anilistId: s.id,
      title: s.title,
      format: `${translateFormat(s.format)} • ${epPart}`,
      year: s.seasonYear,
      essential: true,
      coverImage: s.coverImage || undefined,
      note:
        seasons.length === 1
          ? 'Tek sezonluk ana seri — doğrudan 1. bölümden başlayarak izleyebilirsin.'
          : idx === 0
            ? 'Ana hikayenin başlangıç noktası. Seriye ilk olarak buradan başla.'
            : idx === seasons.length - 1
              ? 'Ana serinin en güncel / final devam halkası.'
              : `${idx + 1}. ana halka; bir önceki sezonun doğrudan devamı.`,
    })
  })

  const extras = [...franchise.followUps]
    .sort((a, b) => (a.seasonYear ?? 9999) - (b.seasonYear ?? 9999))
    .slice(0, 4)

  extras.forEach((f) => {
    const epPart = f.episodes ? `${f.episodes} Bölüm` : translateFormat(f.format)
    steps.push({
      order: steps.length + 1,
      anilistId: f.id,
      title: f.title,
      format: `${translateFormat(f.format)}${f.episodes && f.episodes > 1 ? ` • ${epPart}` : ''}`,
      year: f.seasonYear,
      essential: false,
      coverImage: f.coverImage || undefined,
      note:
        f.format === 'MOVIE'
          ? 'Yan veya ek sinema filmi — ana sezonlarla birlikte veya sonrası için idealdir.'
          : 'İsteğe bağlı yan hikaye / özel bölüm.',
    })
  })

  const rootTitle = seasons[0]?.title || title
  const mainCount = seasons.length
  const extraCount = extras.length

  return {
    id: `dynamic-${anime.id}`,
    franchise: rootTitle,
    subtitle: 'Otomatik Kronolojik Sıra',
    summary:
      mainCount === 1 && extraCount === 0
        ? `${rootTitle} tek ana yapımdan oluşuyor; herhangi bir sezon karışıklığı olmadan doğrudan başlayabilirsin.`
        : `${rootTitle} için ${mainCount} ana sezon${extraCount > 0 ? ` ve ${extraCount} ek film/özel yapım` : ''} kronolojik sırayla listelendi.`,
    totalStepsLabel: `${steps.length} Durak`,
    isCurated: false,
    steps,
  }
}
