import { useId } from 'react'

interface BrandLogoProps {
  size?: 'sm' | 'md'
  showWordmark?: boolean
}

export function BrandLogo({ size = 'md', showWordmark = true }: BrandLogoProps) {
  const uid = useId().replace(/:/g, '')
  const bgGradId = `av-bg-${uid}`
  const shineGradId = `av-shine-${uid}`
  const px = size === 'sm' ? 28 : 34

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className="brand-mark-badge relative inline-flex shrink-0 items-center justify-center rounded-xl"
        style={{ width: px, height: px }}
      >
        <svg
          width={px}
          height={px}
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className="block"
        >
          <defs>
            <linearGradient id={bgGradId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="var(--theme-logo-from)" />
              <stop offset="100%" stopColor="var(--theme-logo-to)" />
            </linearGradient>
            <linearGradient id={shineGradId} x1="10" y1="4" x2="48" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="16" fill="#090b14" />
          <rect x="3" y="3" width="58" height="58" rx="15" fill={`url(#${bgGradId})`} />
          <rect x="3" y="3" width="58" height="58" rx="15" fill={`url(#${shineGradId})`} />
          <rect
            x="3.75"
            y="3.75"
            width="56.5"
            height="56.5"
            rx="14.25"
            stroke="#ffffff"
            strokeOpacity="0.26"
            strokeWidth="1.5"
          />
          {/* Stylized A-Blade + V-Lens Aperture + Cinema Play Spark */}
          <path d="M32 13L50 47H41.4L32 28.4L22.6 47H14L32 13Z" fill="#ffffff" />
          <path
            d="M25.2 38.5L32 51L38.8 38.5H33.9L32 42.3L30.1 38.5H25.2Z"
            fill="#090b14"
            fillOpacity="0.86"
          />
          <path d="M29.6 32.2L36.2 35.8L29.6 39.4V32.2Z" fill="#fde047" />
        </svg>
      </span>

      {showWordmark && (
        <span className="font-display text-base font-extrabold tracking-tight text-white">
          ANİ<span className="text-rose-400">VİZYON</span>
        </span>
      )}
    </span>
  )
}
