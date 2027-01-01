import { useEffect, useRef } from 'react'

/** The way to the data, drawn: five gates in a row, and the safe behind them. An attack runs up to the gate that stops it. */
const gates = ['Office network', 'Registered computer', 'The person', 'The role', 'Own students']
/** Which gate stops which attack. 5 is the safe: the data itself is masked, encrypted and sealed. */
const stopsAt: Record<string, number> = {
  home: 0,
  phone: 1,
  cookie: 1,
  replay: 1,
  change: 1,
  other: 4,
  export: 5,
  number: 5,
  poach: 5,
  manager: 3,
  log: 5,
  file: 5,
}
const gateX = (i: number) => 206 + i * 156

export function Gates({
  results,
  last,
  busy,
}: {
  results: Record<string, { held: boolean }>
  last: string
  busy: string
}) {
  const stops = [0, 0, 0, 0, 0, 0]
  for (const [id, r] of Object.entries(results)) if (r.held) stops[stopsAt[id] ?? 5]!++
  const now = busy || last,
    at = stopsAt[now] ?? 5,
    result = results[now],
    in_ = Boolean(result && !result.held),
    x = !now || busy ? 62 : in_ ? 1118 : gateX(at) - 66
  const picture = useRef<SVGSVGElement>(null)
  // On a phone only a part of the picture fits: it follows whoever tries to get in.
  useEffect(() => {
    const frame = picture.current?.parentElement
    if (!frame || !now || frame.scrollWidth <= frame.clientWidth) return
    const at = (x / 1180) * frame.scrollWidth
    frame.scrollTo({ left: at - frame.clientWidth / 2, behavior: 'smooth' })
  }, [x, now])
  return (
    <svg
      ref={picture}
      className="gates"
      viewBox="0 0 1180 236"
      role="img"
      aria-label="Five gates stand before the data: office network, registered computer, person, role, own students"
    >
      <defs>
        <linearGradient id="gwall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b6beec" />
          <stop offset=".3" stopColor="#dee2f7" />
          <stop offset="1" stopColor="#bdc5f0" />
        </linearGradient>
        <linearGradient id="gnight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#14223d" />
          <stop offset="1" stopColor="#34435f" />
        </linearGradient>
        <linearGradient id="gdoor" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#232e71" />
          <stop offset=".5" stopColor="#34439a" />
          <stop offset="1" stopColor="#243074" />
        </linearGradient>
        <linearGradient id="gbrass" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ff774f" />
          <stop offset=".5" stopColor="#ff774f" />
          <stop offset="1" stopColor="#ff774f" />
        </linearGradient>
        <linearGradient id="gsteel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7e9192" />
          <stop offset=".5" stopColor="#4c5d5f" />
          <stop offset="1" stopColor="#2f313f" />
        </linearGradient>
      </defs>
      <rect width="1180" height="236" fill="url(#gwall)" />
      <rect width="118" height="236" fill="url(#gnight)" />
      <circle cx="88" cy="34" r="11" fill="#d2d7f4" />
      <path d="M18 30h2M40 58h2M64 22h2M28 92h2M96 78h2" stroke="#fff" strokeWidth="2" opacity=".7" />
      <path d="M0 206V132h22v-18h26v40h20v-24h24v76z" fill="#1b2944" />
      <path d="M8 146h4M8 160h4M30 126h4M36 140h4M76 142h4M76 158h4" stroke="#ff774f" strokeWidth="5" />
      <rect x="112" width="10" height="236" fill="#6674c3" />
      <rect y="206" width="1180" height="30" fill="#37469f" opacity=".5" />
      <rect y="206" width="118" height="30" fill="#1c2438" />
      <path d="M0 206H1180" stroke="#263172" strokeOpacity=".5" strokeWidth="2" />
      {gates.map((g, i) => {
        const gx = gateX(i),
          shut = Boolean(now && !busy && !in_ && at === i),
          passed = Boolean(now && !busy && (in_ || i < at))
        return (
          <g key={g} transform={`translate(${gx} 0)`}>
            <rect x="-42" y="70" width="84" height="136" rx="4" fill="#6674c3" />
            <rect x="-35" y="77" width="70" height="129" rx="2" fill="url(#gdoor)" />
            <path
              d="M-26 88h22v46h-22zM4 88h22v46H4zM-26 146h22v50h-22zM4 146h22v50H4z"
              fill="none"
              stroke="#1b2457"
              strokeOpacity=".6"
              strokeWidth="2"
            />
            <rect x="14" y="130" width="16" height="26" rx="3" fill="url(#gbrass)" />
            <circle cx="22" cy="139" r="3" fill="#0b1130" />
            <path d="M22 140v8" stroke="#0b1130" strokeWidth="2.4" />
            <circle cx="0" cy="58" r="6" className={`lamp ${shut ? 'shut' : passed ? 'passed' : ''}`} />
            <rect x="-74" y="16" width="148" height="28" rx="7" fill="#121b4a" />
            <rect x="-71" y="19" width="142" height="22" rx="5" fill="none" stroke="#ff774f" strokeOpacity=".8" />
            <text y="35" textAnchor="middle">
              {g}
            </text>
            {stops[i]! > 0 && (
              <g transform="translate(0 222)">
                <rect x="-36" y="-10" width="72" height="19" rx="6" fill="#fff" />
                <text y="4" textAnchor="middle" className="stops">{`${stops[i]} stopped`}</text>
              </g>
            )}
          </g>
        )
      })}
      <g transform="translate(1050 0)">
        <rect x="-62" y="62" width="124" height="144" rx="8" fill="#2f313f" />
        <rect x="-54" y="70" width="108" height="128" rx="5" fill="url(#gsteel)" />
        <circle cy="134" r="38" fill="none" stroke="#b9c6c6" strokeWidth="5" />
        <circle cy="134" r="9" fill="url(#gbrass)" />
        <path d="M0 98v24M0 146v24M-36 134h24M12 134h24" stroke="#b9c6c6" strokeWidth="5" strokeLinecap="round" />
        <circle cx="0" cy="50" r="6" className={`lamp ${now && !busy && at === 5 ? 'shut' : ''}`} />
        <text y="26" textAnchor="middle" className="dark">
          The data itself
        </text>
        {stops[5]! > 0 && (
          <g transform="translate(0 222)">
            <rect x="-36" y="-10" width="72" height="19" rx="6" fill="#fff" />
            <text y="4" textAnchor="middle" className="stops">{`${stops[5]} stopped`}</text>
          </g>
        )}
      </g>
      <g className="runner" style={{ transform: `translate(${x}px, 180px)` }}>
        <ellipse cy="26" rx="18" ry="3.5" fill="#000" opacity=".22" />
        <path d="M-15 25v-13q1 -13 15 -13t15 13v13z" fill="#1a1d32" />
        <path d="M-12 -8q0 -18 12 -18t12 18q0 11 -12 11t-12 -11z" fill="#1a1d32" />
        <ellipse cy="-9" rx="7.4" ry="8.4" fill="#4d5ebe" />
        <path d="M-7.6 -12h15.2v5.4h-15.2z" fill="#0b0d16" />
      </g>
    </svg>
  )
}

/** The sealed letter: a message on its way. */
export const Letter = ({ size = 44 }: { size?: number }) => (
  <svg className="letter" width={size} height={(size * 30) / 44} viewBox="0 0 44 30" aria-hidden="true">
    <rect x="1" y="1" width="42" height="28" rx="3" fill="#f3f4fc" stroke="#434d86" strokeWidth="1.4" />
    <path d="M2 3L22 18L42 3" fill="none" stroke="#434d86" strokeWidth="1.4" />
    <circle cx="22" cy="18" r="6" fill="#b52a20" />
  </svg>
)

/** The seal under the log: whole, or broken. */
export const Seal = ({ whole, size = 64 }: { whole: boolean; size?: number }) => (
  <svg className="wax" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <path
      d="M32 2.5c5 0 6.500 3 11 4.500s8 .5 11 4.500 1.500 7 3.500 11.500 4.500 6 4 11-4.500 6.500-6.500 10.500 0 8-4 11-7.500 1.500-12 3-6 3.500-10.500 3-6-4-10.500-5.500-8 0-11-4-1-7.500-3-11.500-4-6.500-3.500-11 4-6 5.500-10.500 0-8 4-11 7-1.500 11.500-3 6-3 10.500-2.500z"
      fill={whole ? 'var(--accent)' : '#b52a20'}
    />
    <circle cx="32" cy="32" r="20" fill={whole ? 'var(--accent2)' : '#9c2018'} />
    <circle cx="32" cy="32" r="20" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1.5" />
    <path
      d="M23 30.500l9-7 9 7V42H23z M28.500 42v-6.500h7V42"
      fill="none"
      stroke={whole ? '#fff' : '#ffd9d2'}
      strokeWidth="2.200"
      strokeLinejoin="round"
    />
    {!whole && <path d="M36 3l-7 15 8 11-9 12 6 21" fill="none" stroke="var(--card)" strokeWidth="4" />}
  </svg>
)
