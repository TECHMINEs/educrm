/** What stands around the office: sky, sun or moon, the towers of Gurgaon, trees and the street. The light follows the clock. */
export type Light = 'dawn' | 'day' | 'dusk' | 'night'
export function lightNow(at = new Date()): Light {
  const h =
    Number(at.toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).slice(0, 2)) % 24
  return h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 17 ? 'day' : h >= 17 && h < 19 ? 'dusk' : 'night'
}
type Tone = {
  sky: [string, string, string]
  far: string
  near: string
  pane: string
  leaf: [string, string]
  street: [string, string]
  walk: string
  wall: [string, string]
  slab: string
  room: [string, string]
  shut: [string, string]
  lamp: number
}
export const tones: Record<Light, Tone> = {
  dawn: {
    sky: ['#a9c6dd', '#e6d9d2', '#f8dcc0'],
    far: '#c3cbd3',
    near: '#aab7bd',
    pane: '#f7d9a8',
    leaf: ['#5f8a6b', '#4a7458'],
    street: ['#cfc8bb', '#b9b2a5'],
    walk: '#e2dccf',
    wall: ['#ecd9bb', '#d9c19d'],
    slab: '#f3e8d4',
    room: ['#fff6e4', '#f7e6c6'],
    shut: ['#d9d5cb', '#c9c4b8'],
    lamp: 0.5,
  },
  day: {
    sky: ['#bcdcec', '#dcedf3', '#f3f7f2'],
    far: '#c9dbe1',
    near: '#b1c9d0',
    pane: '#dfeef3',
    leaf: ['#5c9a6c', '#437c55'],
    street: ['#d3d6cf', '#bfc4bb'],
    walk: '#e9ebe4',
    wall: ['#f0dfc2', '#dcc6a2'],
    slab: '#f7eedd',
    room: ['#fffaf0', '#f8ecd4'],
    shut: ['#dedcd3', '#cfcbbf'],
    lamp: 0.22,
  },
  dusk: {
    sky: ['#47598a', '#c98a86', '#f6b980'],
    far: '#8e7f96',
    near: '#6b6480',
    pane: '#ffd58a',
    leaf: ['#4d6b58', '#385244'],
    street: ['#8f8590', '#736b78'],
    walk: '#a89ba3',
    wall: ['#dcb98e', '#bb946b'],
    slab: '#e9cda6',
    room: ['#ffeec9', '#ffd795'],
    shut: ['#8d8590', '#766f7c'],
    lamp: 0.9,
  },
  night: {
    sky: ['#0e1a33', '#1c2c4a', '#33415f'],
    far: '#263654',
    near: '#1b2944',
    pane: '#ffd27a',
    leaf: ['#22402f', '#193024'],
    street: ['#28324a', '#1c2438'],
    walk: '#38435e',
    wall: ['#a8875f', '#80643f'],
    slab: '#c2a071',
    room: ['#ffedc2', '#ffd083'],
    shut: ['#3a4259', '#2c344a'],
    lamp: 1,
  },
}

/** Fixed places, so that the picture is the same on every screen. It goes on to both sides, for wide windows. */
const from = -520,
  wide = 2900
const far = Array.from({ length: 44 }, (_, i) => ({
  x: from + i * 66 + ((i * 29) % 17),
  w: 34 + ((i * 23) % 31),
  h: 190 + ((i * 71) % 150),
}))
const near = Array.from(
  { length: 26 },
  (_, i) => [from + 14 + i * 112 + ((i * 37) % 23), 44 + ((i * 13) % 25), 138 + ((i * 47) % 74)] as const,
)
const stars = Array.from(
  { length: 150 },
  (_, i) => [from + ((i * 211) % wide), ((i * 97) % 780) - 600, 0.7 + (i % 4) * 0.35] as const,
)

function Tree({ x, y, s, tone }: { x: number; y: number; s: number; tone: Tone }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-4 0C-2 -30 -3 -52 -1 -74h4C5 -50 4 -30 7 0z" fill="#6b4c34" />
      <path d="M1 -52L-16 -76M2 -60L18 -82" stroke="#6b4c34" strokeWidth="3" strokeLinecap="round" />
      <g fill={tone.leaf[1]}>
        <circle cx="-22" cy="-88" r="21" />
        <circle cx="24" cy="-90" r="22" />
        <circle cx="0" cy="-78" r="21" />
      </g>
      <g fill={tone.leaf[0]}>
        <circle cx="-10" cy="-106" r="24" />
        <circle cx="16" cy="-112" r="22" />
        <circle cx="-26" cy="-98" r="14" />
        <circle cx="33" cy="-100" r="14" />
      </g>
    </g>
  )
}

export function Scenery({ light, top }: { light: Light; top: number }) {
  const t = tones[light],
    ground = 574,
    dark = light === 'night'
  return (
    <g aria-hidden="true">
      <rect x={from} y={top} width={wide} height={ground - top} fill="url(#sky)" />
      {dark &&
        stars.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={0.35 + (i % 5) * 0.13} />)}
      {dark ? (
        <g>
          <circle cx="262" cy="-6" r="58" fill="#f6ecd0" opacity="0.07" />
          <circle cx="262" cy="-6" r="21" fill="#f6ecd0" />
          <circle cx="255" cy="-11" r="4.5" fill="#dfd2b0" opacity="0.7" />
          <circle cx="269" cy="1" r="3" fill="#dfd2b0" opacity="0.7" />
        </g>
      ) : light === 'dusk' ? (
        <g>
          <circle cx="250" cy="330" r="96" fill="#ffd9a0" opacity="0.28" />
          <circle cx="250" cy="330" r="42" fill="#ffe2a8" />
        </g>
      ) : (
        <g>
          <circle cx="262" cy={light === 'dawn' ? 170 : 14} r="66" fill="#fff6d8" opacity="0.5" />
          <circle cx="262" cy={light === 'dawn' ? 170 : 14} r="27" fill="#ffeaa8" />
        </g>
      )}
      {!dark && (
        <g fill="#fff" opacity={light === 'day' ? 0.9 : 0.5} className="clouds">
          <path d="M118 28h74a11 11 0 0 0 0-22 9 9 0 0 0-6 2 20 20 0 0 0-38-3 14 14 0 0 0-30 23z" />
          <path d="M930 -96h92a12 12 0 0 0 1-24 10 10 0 0 0-7 2 24 24 0 0 0-45-4 17 17 0 0 0-41 26z" opacity="0.75" />
          <path d="M1330 60h92a12 12 0 0 0 1-24 10 10 0 0 0-7 2 24 24 0 0 0-45-4 17 17 0 0 0-41 26z" opacity="0.6" />
        </g>
      )}
      {far.map((b) => (
        <rect key={b.x} x={b.x} y={ground - b.h} width={b.w} height={b.h} fill={t.far} />
      ))}
      {near.map(([x, w, h], i) => (
        <g key={x}>
          <path
            d={`M${x} ${ground}v${-h}l${w / 2} ${i % 2 ? -18 : -6}l${w / 2} ${i % 2 ? 18 : 6}v${h}z`}
            fill={t.near}
          />
          {Array.from({ length: Math.floor(h / 22) * 3 }, (_, k) =>
            (k * 7 + i * 5) % (light === 'day' ? 2 : 3) ? null : (
              <rect
                key={k}
                x={x + 8 + (k % 3) * ((w - 20) / 3 + 1)}
                y={ground - h + 14 + Math.floor(k / 3) * 22}
                width={(w - 22) / 4}
                height="9"
                fill={t.pane}
                opacity={light === 'day' ? 0.55 : 0.8}
              />
            ),
          )}
        </g>
      ))}
      {[-330, -170, 28, 1196, 1330, 1540, 1700, 1960].map((x, i) => (
        <Tree key={x} x={x} y={ground} s={1.02 + ((i * 3) % 4) * 0.09} tone={t} />
      ))}
      <rect x={from} y={ground} width={wide} height="90" fill="url(#street)" />
      <rect x={from} y={ground} width={wide} height="7" fill={t.walk} />
      {/* a street lamp, which is on when it is needed */}
      <g>
        <path d="M86 574V452q0 -14 16 -14h8" fill="none" stroke={dark ? '#0f1728' : '#4b554f'} strokeWidth="4" />
        <path d="M104 434h20l-4 9h-12z" fill={dark ? '#0f1728' : '#4b554f'} />
        {t.lamp > 0.6 && (
          <>
            <path d="M108 443h12l34 131H74z" fill="url(#cone)" opacity="0.55" />
            <ellipse cx="114" cy="444" rx="8" ry="3" fill="#fff2c4" />
          </>
        )}
      </g>
    </g>
  )
}
export function Paints({ light }: { light: Light }) {
  const t = tones[light],
    down = (id: string, ...stops: string[]) => (
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        {stops.map((c, i) => (
          <stop key={i} offset={i / (stops.length - 1)} stopColor={c} />
        ))}
      </linearGradient>
    ),
    across = (id: string, ...stops: string[]) => (
      <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">
        {stops.map((c, i) => (
          <stop key={i} offset={i / (stops.length - 1)} stopColor={c} />
        ))}
      </linearGradient>
    )
  return (
    <defs>
      {down('sky', ...t.sky)}
      {down('street', ...t.street)}
      {down('room', ...t.room)}
      {down('shut', ...t.shut)}
      {down('cool', '#edf4f2', '#d5e3df')}
      {across('facade', t.wall[1], t.wall[0], t.wall[0], t.wall[1])}
      {down('teak', '#a9713f', '#7d4d28')}
      {down('teakfront', '#8a5730', '#6c4224')}
      {across('post', '#8f1f19', '#cf3b30', '#d8453a', '#a5271f')}
      {across('brass', '#a97b22', '#f0cf7a', '#c9962f')}
      {down('screen', '#26343a', '#121a1c')}
      {down('green', '#17714f', '#0b4632')}
      <linearGradient id="cone" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff1c0" stopOpacity="0.95" />
        <stop offset="1" stopColor="#fff1c0" stopOpacity="0" />
      </linearGradient>
    </defs>
  )
}

/** Only the outside, for the stage of the story. */
export const Outside = ({ light }: { light: Light }) => (
  <svg viewBox="-40 -60 420 690" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <Paints light={light} />
    <Scenery light={light} top={-900} />
  </svg>
)
