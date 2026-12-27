import type React from 'react'
import { type RefObject, useEffect, useState } from 'react'
import { Icon } from './bits.tsx'
import boss from './scene/manager.webp'
import front from './scene/front.webp'
import plain from './scene/plain.webp'
import plant from './scene/plant.webp'
import post from './scene/post.webp'
import server from './scene/server.webp'
import stairs from './scene/stairs.webp'
import tree from './scene/tree.webp'
import { type Light, lightNow } from './scenery.tsx'

export type Desk = {
  id: number
  name: string
  present: boolean
  waiting: number
  late: number
  open: number
  capacity: number
  languages: string[]
}
type Team = { id: number; name: string; mine: boolean; desks: Desk[] }
const left = 336,
  right = 1160,
  floorHeight = 128,
  ground = 446,
  first = 396,
  step = 191
/** Four desks fit on a floor. A larger team gets a second one, and the building grows upwards. */
type Floor = Team & { key: string; again: boolean }
const order = (teams: Team[]): Floor[] =>
  [...teams]
    .sort((a, b) => b.id - a.id)
    .flatMap((t) =>
      Array.from({ length: Math.max(1, Math.ceil(t.desks.length / 4)) }, (_, i) => ({
        ...t,
        key: `${t.id}.${i}`,
        again: i > 0,
        desks: t.desks.slice(i * 4, i * 4 + 4),
      })),
    )
const floorY = (i: number, floors: number) => ground - (floors - i) * floorHeight
const channels: [string, number, number][] = [
  ['whatsapp', 34, 92],
  ['call', 34, 146],
  ['sms', 34, 200],
  ['email', 34, 254],
  ['webchat', 34, 308],
  ['video', 34, 362],
  ['walkin', 34, 536],
]
const names: Record<string, string> = {
  whatsapp: 'WhatsApp',
  call: 'Calls',
  sms: 'SMS',
  email: 'Email',
  webchat: 'Web chat',
  video: 'Video',
  walkin: 'Walk-ins',
}

/** Where a letter lands. */
function spot(teams: Team[], person: number) {
  const floors = order(teams)
  for (let i = 0; i < floors.length; i++) {
    const k = floors[i]!.desks.findIndex((d) => d.id === person)
    if (k >= 0) return { x: first + k * step + 42, y: floorY(i, floors.length) + 74 }
  }
  return null
}
spot.channels = Object.fromEntries(channels.map(([k, x, y]) => [k, [x + 10, y + 10]])) as Record<
  string,
  [number, number]
>

const read = (): Light => {
  const { look, sun } = document.documentElement.dataset
  return look === 'dark' ? 'night' : sun === 'day' ? 'day' : lightNow()
}
/** The light in the picture is the light outside. The dark look is always the evening. */
export function useLight() {
  const [light, set] = useState(read)
  useEffect(() => {
    const again = () => set(read()),
      eye = new MutationObserver(again),
      timer = setInterval(again, 60_000)
    eye.observe(document.documentElement, { attributes: true, attributeFilter: ['data-look'] })
    return () => {
      eye.disconnect()
      clearInterval(timer)
    }
  }, [])
  return light
}

/** What the model has drawn: rooms with somebody at the desk, the last one empty. The same person sits here, in the lists and beside a name. */
const width = 191
const rooms = import.meta.glob<string>('./scene/rooms/*.webp', { eager: true, import: 'default' })
const Room = ({ of, x, y }: { of: number; x: number; y: number }) => (
  <image href={rooms[`./scene/rooms/${of}.webp`]} x={x} y={y} width={width} height={floorHeight} />
)
/** A desk. The pile grows by one sheet for each student who waits; sheets older than an hour are marigold. */
function DeskView({
  d,
  x,
  y,
  chosen,
  choose,
}: {
  d: Desk
  x: number
  y: number
  chosen: boolean
  choose: (d: Desk) => void
}) {
  const table = y + 99,
    sheets = Math.min(d.waiting, 15),
    firstName = d.name.split(' ')[0]!,
    plate = d.present ? firstName : `${firstName}, away`,
    high = table - 5 - sheets * 4
  return (
    <g
      className={`desk ${chosen ? 'on' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={`${d.name}, ${d.present ? 'here' : 'away'}, ${d.waiting} waiting${d.late ? `, ${d.late} for more than an hour` : ''}`}
      onClick={() => choose(d)}
      onKeyDown={(e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          choose(d)
        }
      }}
    >
      <Room of={d.present ? d.id % 20 : 20} x={x} y={y} />
      <rect x={x + 5} y={y + 4} width={width - 10} height="118" rx="8" className="hit" fill="none" />
      {Array.from({ length: sheets }, (_, i) => (
        <rect
          key={i}
          className="sheet"
          x={x + 24 + ((i * 7) % 3) - 1}
          y={table - 4 - i * 4}
          width="36"
          height="3.4"
          rx=".8"
          fill={i < d.late ? '#f2ab1d' : '#fffdf8'}
          stroke={i < d.late ? '#a86f00' : '#a8977c'}
          strokeWidth=".6"
        />
      ))}
      {d.waiting > 0 && (
        <g>
          <rect
            x={x + 42 - 13}
            y={high - 19}
            width="26"
            height="19"
            rx="7"
            fill={d.late ? '#f2ab1d' : '#fff'}
            stroke={d.late ? 'none' : '#17201b26'}
          />
          <text x={x + 42} y={high - 4.5} textAnchor="middle" className="num">
            {d.waiting}
          </text>
        </g>
      )}
      <Plate x={x + 95} y={y + 107}>
        {plate}
      </Plate>
    </g>
  )
}
/** A name on the front of a desk. */
function Plate({ x, y, children }: { x: number; y: number; children: string }) {
  const w = children.length * 7.4 + 18
  return (
    <g>
      <rect x={x - w / 2} y={y} width={w} height="16" rx="4" fill="#fff6e2" />
      <text x={x} y={y + 12} textAnchor="middle" className="nm">
        {children}
      </text>
    </g>
  )
}
/** Words on a small board, so that they can be read in every light. */
function Board({ x, y, children, stop }: { x: number; y: number; children: string; stop?: boolean }) {
  const w = children.length * 6.9 + 22
  return (
    <g>
      <rect x={x - w / 2} y={y - 15} width={w} height="22" rx="7" fill="var(--card)" stroke="#17201b1f" />
      <text x={x} y={y + 0.5} textAnchor="middle" className={`cap small ${stop ? 'stopfill' : ''}`}>
        {children}
      </text>
    </g>
  )
}

export function Building({
  teams,
  channels: counts,
  refused,
  entries,
  computers,
  manager,
  chosen,
  choose,
  go,
  air,
}: {
  teams: Team[]
  channels: Record<string, number>
  refused: number
  entries: number
  computers: number
  manager: boolean
  chosen?: number
  choose: (d: Desk) => void
  go: (p: string) => void
  air?: RefObject<SVGGElement | null>
}) {
  const light = useLight(),
    dark = light === 'night' || light === 'dusk',
    floors = order(teams),
    top = floorY(0, floors.length),
    sky = Math.min(0, top - 92),
    bottom = ground + floorHeight,
    inner = left + 60
  const place = (path: string, label: string, children: React.ReactNode) =>
    manager ? (
      <g
        className="place3"
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={() => go(path)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') go(path)
        }}
      >
        {children}
      </g>
    ) : (
      <g>{children}</g>
    )
  return (
    <svg
      className="building"
      data-light={light}
      viewBox={`0 ${sky} 1180 ${616 - sky}`}
      style={floors.length > 4 ? { maxHeight: 'none' } : undefined}
      role="group"
      aria-label="The office"
    >
      <rect y={sky} width="1180" height={616 - sky} fill={dark ? '#0e2430' : '#dcede8'} />
      <rect y={bottom} width="1180" height="60" fill={dark ? '#0b3f31' : '#0f5e48'} />
      <rect y={bottom - 2} width="1180" height="10" fill={dark ? '#2f6b4e' : '#86bf8e'} />
      {/* outside: seven ways in, one letterbox */}
      <text x="24" y="70" className="cap outside">
        Students
      </text>
      <g className="route" fill="none" strokeWidth="2" strokeDasharray="1 7" strokeLinecap="round">
        {channels.slice(0, 6).map(([k, , y]) => (
          <path key={k} d={`M144 ${y + 10}h20q12 0 12 12V446`} />
        ))}
        <path d="M206 520C236 520 262 562 330 562" />
        <path d="M156 556h40" />
      </g>
      {channels.map(([k, x, y]) => (
        <g key={k} transform={`translate(${x} ${y})`} className="chan3">
          <rect x="-10" y="-9" width="118" height="38" rx="10" fill="var(--card)" stroke="#17201b1f" />
          <rect x="-5" y="-4" width="28" height="28" rx="7" fill={`var(--${k})`} />
          <g transform="translate(0 1)" color={`var(--${k}ink)`}>
            <Icon name={k} />
          </g>
          <text x="32" y="7.5" className="nm2">
            {names[k]}
          </text>
          <text x="32" y="23" className="sub">{`${counts[k] ?? 0} today`}</text>
        </g>
      ))}
      <image href={tree} x="-62" y={bottom - 150} width="118" height="150" />
      {/* the letterbox at the gate, red as every letterbox in India */}
      <image href={post} x="140" y="446" width="74" height="129.500" />
      <Board x={176} y={600}>
        Letterbox
      </Board>
      {/* the building */}
      <image href={plant} x="396" y={top - 60} width="40" height="50" />
      <image href={plant} x="1072" y={top - 60} width="40" height="50" />
      <rect x={left - 14} y={top - 4} width={right - left + 28} height={bottom - top + 4} fill="#e8d6b8" />
      <rect x={left - 22} y={top - 14} width={right - left + 44} height="13" rx="4" fill="url(#rail)" />
      <path d={`M680 ${top - 14}v-12M816 ${top - 14}v-12`} stroke="#7e4e2b" strokeWidth="5" />
      <rect x="640" y={top - 62} width="216" height="38" rx="9" fill="#7e4e2b" />
      <rect x="645" y={top - 57} width="206" height="28" rx="5" fill="#0f4a39" />
      <text x="748" y={top - 37} textAnchor="middle" className="sign">
        The office
      </text>
      {Array.from({ length: floors.length + 1 }, (_, i) => (
        <image key={i} href={stairs} x={left} y={top + i * floorHeight} width="60" height={floorHeight} />
      ))}
      {floors.map((t, i) => {
        const y = floorY(i, floors.length),
          on = t.desks.some((d) => d.present) || !t.mine
        return (
          <g key={t.key} className="inside">
            {[0, 1, 2, 3].map((k) =>
              t.desks[k] ? (
                <DeskView
                  key={k}
                  d={t.desks[k]}
                  x={inner + k * width}
                  y={y}
                  chosen={chosen === t.desks[k].id}
                  choose={choose}
                />
              ) : (
                <image key={k} href={plain} x={inner + k * width} y={y} width={width} height={floorHeight} />
              ),
            )}
            {!on && (
              <rect
                x={inner}
                y={y}
                width={right - inner}
                height={floorHeight}
                fill="#0e2430"
                opacity=".32"
                pointerEvents="none"
              />
            )}
            {!t.again && (
              <Plate x={inner + 10 + (t.name.length * 7.4 + 18) / 2} y={y + 8}>
                {t.name}
              </Plate>
            )}
            {t.mine && !t.desks.length && (
              <Plate x={(inner + right) / 2} y={y + 62}>
                Nobody works here yet.
              </Plate>
            )}
            {!t.mine && (
              <Plate x={(inner + right) / 2} y={y + 62}>
                Another team’s students stay with that team.
              </Plate>
            )}
          </g>
        )
      })}
      {/* ground floor: the front desk, the server behind its own walls, the manager */}
      <g className="inside">
        {place(
          'log',
          'Front desk',
          <>
            <image href={front} x={inner} y={ground} width="194" height={floorHeight} />
            <Plate x={inner + 97} y={ground + 100}>
              Front desk
            </Plate>
          </>,
        )}
        {place(
          'security',
          'Server and log',
          <>
            <image href={server} x="590" y={ground} width="290" height={floorHeight} />
            <text x="742" y={ground + 26} className="cap">
              Server
            </text>
            <text x="742" y={ground + 46} className="sub">
              All student data
            </text>
            <text x="742" y={ground + 62} className="sub">
              is on this computer.
            </text>
            <text
              x="742"
              y={ground + 88}
              className="sub onpine"
            >{`Log: ${entries.toLocaleString('en-IN')} entries`}</text>
          </>,
        )}
        {place(
          'security',
          'Registered computers',
          <>
            <image href={boss} x="880" y={ground} width="280" height={floorHeight} />
            <text x="896" y={ground + 82} className="sub onpine">
              {`${computers} registered`}
            </text>
            <text x="896" y={ground + 98} className="sub onpine">
              {computers === 1 ? 'computer' : 'computers'}
            </text>
            <Plate x={1022} y={ground + 107}>
              Manager
            </Plate>
          </>,
        )}
      </g>
      {/* floors, walls and the door */}
      {Array.from({ length: floors.length + 2 }, (_, i) => (
        <rect
          key={i}
          x={left - 14}
          y={top + i * floorHeight - 4}
          width={right - left + 28}
          height="8"
          fill="url(#rail)"
        />
      ))}
      <path
        d={`M${inner} ${top}V${bottom}M590 ${ground}V${bottom}M880 ${ground}V${bottom}`}
        stroke="#c98a50"
        strokeWidth="4"
      />
      <g>
        <rect x={left - 14} y="510" width="14" height="62" fill="#14664e" />
        <rect x={left - 9} y="516" width="4" height="52" rx="2" fill="#59e0b0" />
        <path d={`M${left - 12} 496h-44l-6 18h50z`} fill="#0f5e48" />
      </g>
      <g>
        <path d="M262 576v-60" stroke={dark ? '#6e8581' : '#4a5552'} strokeWidth="4" />
        <g transform="translate(262 498)">
          <circle r="21" fill="#fff" stroke="#c9362b" strokeWidth="5" />
          <g transform="translate(-9 -9)" color="#2b2320">
            <Icon name="phone" size={18} />
          </g>
          <path d="M-13.5 -13.5L13.5 13.5" stroke="#c9362b" strokeWidth="4.5" />
        </g>
        <Board x={292} y={600} stop>
          {refused ? `${refused} turned away` : 'Strangers stay out'}
        </Board>
      </g>
      <g ref={air} />
      <defs>
        <linearGradient id="rail" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d3935a" />
          <stop offset="1" stopColor="#a9672f" />
        </linearGradient>
      </defs>
    </svg>
  )
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** One letter on its way: from its channel to the letterbox, through the door, up the stairs, to the desk. Answers go the other way. */
export function fly(
  air: SVGGElement | null,
  teams: Team[],
  n: { channel: string; owner: number | null; out?: boolean },
  landed?: () => void,
) {
  const to = n.owner ? spot(teams, n.owner) : null,
    from = spot.channels[n.channel]
  if (!air || !to || !from || calm() || document.hidden) return
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.innerHTML = `<rect x="-11" y="-7.5" width="22" height="15" rx="2" fill="${n.out ? '#0f5c43' : '#fff'}" stroke="#17211c" stroke-width="1.5"/><path d="M-10 -6L0 2L10 -6" fill="none" stroke="${n.out ? '#fff' : '#17211c'}" stroke-width="1.5"/><circle class="seal" cx="0" cy="3" r="4.5" fill="#b52a20" stroke="#17211c" stroke-width="1.2" opacity="0"/>`
  air.append(g)
  const inside: [number, number][] = [
      [344, 548],
      [372, 548],
      [372, to.y],
      [to.x, to.y],
    ],
    direct = n.channel === 'walkin' || n.channel === 'video'
  const path: [number, number][] = [
    from,
    ...((direct
      ? [
          [from[0] + 60, 560],
          [250, 560],
        ]
      : [
          [176, 462],
          [176, 500],
          [230, 548],
        ]) as [number, number][]),
    ...inside,
  ]
  const points = n.out ? path.reverse() : path
  const lengths = points.map((p, i) => (i ? Math.hypot(p[0] - points[i - 1]![0], p[1] - points[i - 1]![1]) : 0)),
    total = lengths.reduce((a, b) => a + b, 0)
  let gone = 0
  const time = Math.max(2600, Math.min(4200, total * 3.6))
  const move = g.animate(
    points.map((p, i) => {
      gone += lengths[i]!
      return {
        transform: `translate(${p[0]}px, ${p[1]}px)`,
        offset: gone / total,
        easing: 'cubic-bezier(.4,.1,.5,.95)',
      }
    }),
    { duration: time, fill: 'forwards' },
  )
  // Between the letterbox and the office, a letter is sealed.
  if (!direct)
    g.querySelector('.seal')!.animate(
      [0, 0.24, 0.27, 0.46, 0.5, 1].map((offset, i) => ({
        offset: n.out ? 1 - [1, 0.5, 0.46, 0.27, 0.24, 0][i]! : offset,
        opacity: i === 2 || i === 3 ? 1 : 0,
      })),
      { duration: time },
    )
  move.onfinish = () => {
    landed?.()
    g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }).onfinish = () => g.remove()
  }
}
