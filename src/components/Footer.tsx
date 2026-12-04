import { BrandLogo } from './BrandLogo'

export function Footer() {
  return (
    <footer className="deferred-section relative z-10 border-t border-white/10 bg-black/50 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <BrandLogo size="sm" />
          <p className="mt-2 max-w-lg text-xs leading-relaxed text-slate-400">
            Sade, Türkçe anime keşif, tematik Top 10 ve topluluk platformu. Telifli video
            dosyası barındırmaz; resmi fragmanlar ve katalog verileri AniList GraphQL API
            üzerinden sunulur.
          </p>
        </div>

        <div className="flex flex-wrap gap-4 text-xs text-slate-400">
          <a href="#vitrin" className="hover:text-white">
            Vitrin
          </a>
          <a href="#yayinda" className="hover:text-white">
            Şu An Yayında
          </a>
          <a href="#top10" className="hover:text-white">
            Top 10
          </a>
          <a href="#topluluk" className="hover:text-white">
            Topluluk
          </a>
        </div>
      </div>
    </footer>
  )
}
