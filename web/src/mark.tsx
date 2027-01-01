import { useId } from 'react'

/** The mark: a stack of files, and one point that waits. Drawn here, so that it is sharp at every size and follows light and dark. */
export const Mark = ({ size = 30 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 38 38" aria-hidden="true" className="themark">
    <path d="M2 26 21 15l15 7-19 12L2 27Z" fill="var(--mark3)" />
    <path d="M2 18 21 7l15 7-19 12L2 19Z" fill="var(--mark2)" />
    <path d="M2 10 18 1l10 5-16 10L2 11Z" fill="var(--mark1)" />
    <circle cx="32.5" cy="4.5" r="4" fill="var(--coral)" />
  </svg>
)
export const Brand = ({ size }: { size?: number }) => (
  <p className="thebrand" translate="no">
    <Mark size={size} />
    <span>
      Edu<b>CRM</b>
    </span>
  </p>
)
/** The arches of the entrance, as quiet lines. Decoration only: it stands beside the work and never behind words that somebody has to read. */
export const Arches = ({ fit = 'xMaxYMax slice' }: { fit?: string }) => {
  const id = useId()
  return (
    <svg className="arches" viewBox="40 44 580 556" preserveAspectRatio={fit} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--arch1)" />
          <stop offset="1" stopColor="var(--arch2)" />
        </linearGradient>
      </defs>
      {[270, 218, 166, 114].map((r, i) => (
        <path
          key={r}
          d={`M${330 - r} 640V${330}a${r} ${r} 0 0 1 ${2 * r} 0V640`}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth="26"
          opacity={0.95 - i * 0.16}
        />
      ))}
      <path d="M278 640V330a52 52 0 0 1 104 0V640z" fill="var(--coral)" />
    </svg>
  )
}
