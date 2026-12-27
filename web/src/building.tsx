import type React from 'react'
import { type RefObject, useEffect, useRef, useState } from 'react'
import { Icon } from './bits.tsx'
import { Bust } from './people.tsx'
import { type Light, lightNow, Paints, Postbox, Scenery } from './scenery.tsx'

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
  first = 416,
  step = 186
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
    if (k >= 0) return { x: first + k * step + 26, y: floorY(i, floors.length) + 70 }
  }
  return null
}
spot.channels = Object.fromEntries(channels.map(([k, x, y]) => [k, [x + 10, y + 10]])) as Record<
  string,
  [number, number]
>

const read = (): Light => (document.documentElement.dataset.look === 'dark' ? 'night' : lightNow())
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

function Chair({ x, y }: { x: number; y: number }) {
  return <path d={`M${x - 21} ${y + 48}v-30q0 -11 11 -11h20q11 0 11 11v30z`} fill="#4a3a2e" />
}
const Sitting = ({ id, x, y }: { id: number; x: number; y: number }) => (
  <g>
    <Chair x={x} y={y} />
    <Bust id={id} x={x} y={y} />
  </g>
)
function Plant({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M0 -16C-3 -34 -15 -38 -17 -46C-6 -46 -1 -36 0 -28C1 -42 4 -52 13 -58C15 -44 8 -34 2 -16z"
        fill="#3f7d57"
      />
      <path d="M0 -16C5 -28 14 -30 20 -30C17 -21 9 -17 0 -14z" fill="#5a9a6e" />
      <path d="M-10 -17H12L9 0H-7z" fill="#b5633f" />
      <path d="M-11 -19H13V-14H-11z" fill="#c9774f" />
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
/** A desk. The pile grows by one sheet for each student who waits; sheets older than an hour are marigold. */
function DeskView({
  d,
  x,
  y,
  chosen,
  choose,
  quiet,
  lit,
}: {
  d: Desk
  x: number
  y: number
  chosen: boolean
  choose: (d: Desk) => void
  quiet?: boolean
  lit?: boolean
}) {
  const table = y + 98,
    sheets = Math.min(d.waiting, 15),
    firstName = d.name.split(' ')[0]!,
    plate = d.present ? firstName : `${firstName}, away`,
    high = table - 9 - sheets * 4
  const press = quiet
    ? {}
    : {
        className: `desk ${chosen ? 'on' : ''}`,
        role: 'button',
        tabIndex: 0,
        'aria-label': `${d.name}, ${d.present ? 'here' : 'away'}, ${d.waiting} waiting${d.late ? `, ${d.late} for more than an hour` : ''}`,
        onClick: () => choose(d),
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            choose(d)
          }
        },
      }
  return (
    <g {...press}>
      <rect x={x - 8} y={y + 7} width="176" height="118" rx="8" className="hit" fill="none" />
      {/* a window on the back wall, and the lamp over the desk */}
      <g>
        <rect x={x + 110} y={y + 25} width="44" height="33" rx="2" fill="url(#pane)" />
        <path
          d={`M${x + 110} ${y + 25}h44v33h-44zM${x + 132} ${y + 25}v33`}
          fill="none"
          stroke="#8a5f3b"
          strokeWidth="2.4"
        />
      </g>
      {lit && d.present && <path d={`M${x + 58} ${y + 21}h12l34 77H${x + 24}z`} fill="url(#cone)" className="cone" />}
      <path d={`M${x + 64} ${y + 5}v11`} stroke="#5b4636" strokeWidth="1.6" />
      <path d={`M${x + 53} ${y + 22}q1 -8 11 -8t11 8z`} fill={d.present ? 'url(#green)' : '#8b8478'} />
      {d.present ? <Sitting id={d.id} x={x + 88} y={y + 52} /> : <Chair x={x + 88} y={y + 52} />}
      <g transform={`translate(${x + 118} ${table - 33})`}>
        <path d="M14 24h8v6h5v3H9v-3h5z" fill="#3a4244" />
        <rect width="36" height="25" rx="3" fill={d.present ? 'url(#screen)' : '#8f9390'} />
        {d.present && (
          <>
            <path d="M5 7h13M5 12h21M5 17h17" stroke="#8fd0b0" strokeWidth="1.8" strokeLinecap="round" opacity=".85" />
            <circle cx="30.5" cy="6.5" r="1.8" fill="#6fdca8" />
          </>
        )}
      </g>
      <g>
        {Array.from({ length: sheets }, (_, i) => (
          <rect
            key={i}
            className="sheet"
            x={x + 8 + ((i * 7) % 3) - 1}
            y={table - 4 - i * 4}
            width="36"
            height="3.4"
            rx=".6"
            fill={i < d.late ? '#f2ab1d' : '#fffdf8'}
            stroke={i < d.late ? '#a86f00' : '#a8977c'}
            strokeWidth=".7"
          />
        ))}
      </g>
      {d.waiting > 0 && !quiet && (
        <g>
          <rect
            x={x + 26 - 13}
            y={high - 15}
            width="26"
            height="19"
            rx="6"
            fill={d.late ? '#f2ab1d' : '#fff'}
            stroke={d.late ? 'none' : '#17201b26'}
          />
          <text x={x + 26} y={high - 0.5} textAnchor="middle" className="num">
            {d.waiting}
          </text>
        </g>
      )}
      <rect x={x + 4} y={table + 5} width="152" height="21" fill="url(#teakfront)" />
      <rect x={x} y={table} width="160" height="6.5" rx="2" fill="url(#teak)" />
      <path d={`M${x + 2} ${table + 1}h156`} stroke="#e0ad78" strokeWidth="1" opacity=".7" />
      {!quiet && (
        <g>
          <rect
            x={x + 80 - (plate.length * 3.7 + 9)}
            y={table + 8.5}
            width={plate.length * 7.4 + 18}
            height="16"
            rx="3"
            fill="#f7ecd2"
          />
          <text x={x + 80} y={table + 20.5} textAnchor="middle" className="nm">
            {plate}
          </text>
        </g>
      )}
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
  quiet,
  wide = 1960,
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
  quiet?: boolean
  /** How much of the street the picture shows beside the office. */
  wide?: number
}) {
  const light = useLight(),
    floors = order(teams),
    top = floorY(0, floors.length),
    sky = Math.min(0, top - 92),
    bottom = ground + floorHeight,
    lit = light !== 'day'
  const place = (path: string, label: string, children: React.ReactNode) =>
    manager && !quiet ? (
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
      viewBox={quiet ? `0 -480 ${wide} 1096` : `0 ${sky} 1180 ${616 - sky}`}
      preserveAspectRatio={quiet ? 'xMinYMax meet' : undefined}
      style={floors.length > 4 ? { maxHeight: 'none' } : undefined}
      role="group"
      aria-label="The office"
    >
      <Paints light={light} />
      <Scenery light={light} top={quiet ? -3000 : sky - 40} />
      {/* outside: seven ways in, one letterbox */}
      {!quiet && (
        <text x="24" y="70" className="cap outside">
          Students
        </text>
      )}
      <g className="route" fill="none" strokeWidth="2" strokeDasharray="1 7" strokeLinecap="round">
        {channels.slice(0, 6).map(([k, , y]) => (
          <path key={k} d={`M144 ${y + 10}h20q12 0 12 12V446`} />
        ))}
        <path d="M206 520C236 520 262 562 330 562" />
        <path d="M156 556h40" />
      </g>
      {channels.map(([k, x, y]) => (
        <g key={k} transform={`translate(${x} ${y})`} className="chan3">
          {/* Seen from far away, on the first page, a sign is read and a word isn't. */}
          <rect
            x="-10"
            y="-9"
            width={quiet ? 44 : 118}
            height={quiet ? 40 : 38}
            rx="10"
            fill={quiet ? `var(--${k})` : 'var(--card)'}
            stroke="#17201b1f"
            transform={quiet ? 'translate(58 0)' : undefined}
          />
          {!quiet && <rect x="-5" y="-4" width="28" height="28" rx="7" fill={`var(--${k})`} />}
          <g transform={quiet ? 'translate(57 -2)' : 'translate(0 1)'} color={`var(--${k}ink)`}>
            <Icon name={k} size={quiet ? 26 : undefined} />
          </g>
          {quiet ? (
            <title>{names[k]}</title>
          ) : (
            <text x="32" y="7.5" className="nm2">
              {names[k]}
            </text>
          )}
          {!quiet && <text x="32" y="23" className="sub">{`${counts[k] ?? 0} today`}</text>}
        </g>
      ))}
      {/* the letterbox at the gate, red as every letterbox in India */}
      <g>
        <Postbox />
        {!quiet && (
          <Board x={156} y={600}>
            Letterbox
          </Board>
        )}
      </g>
      {/* the building */}
      <path d={`M${left - 12} ${bottom}h${right - left + 24}l-10 5H${left - 2}z`} fill="#000" opacity=".2" />
      {/* on the roof: the water tank and some plants */}
      <g>
        <path d={`M1046 ${top - 14}v-16M1092 ${top - 14}v-16`} stroke="#5d554b" strokeWidth="4" />
        <path d={`M1036 ${top - 30}v-30q0 -5 8 -6l14 -4h20l14 4q8 1 8 6v30z`} fill="#2b3036" />
        <path d={`M1036 ${top - 40}h64M1036 ${top - 50}h64`} stroke="#444b53" strokeWidth="2" />
        <Plant x={384} y={top - 14} />
        <Plant x={424} y={top - 14} />
        <Plant x={988} y={top - 14} />
      </g>
      <rect x={left - 12} y={top - 6} width={right - left + 24} height={bottom - top + 6} fill="url(#facade)" />
      <rect x={left - 18} y={top - 16} width={right - left + 36} height="12" rx="2" className="slab" />
      <path d={`M${left - 14} ${top - 3.5}h${right - left + 28}`} stroke="#000" strokeOpacity=".16" strokeWidth="3" />
      <g>
        <path d={`M680 ${top - 16}v-10M816 ${top - 16}v-10`} stroke="#5d554b" strokeWidth="5" />
        <rect x="640" y={top - 62} width="216" height="38" rx="8" fill="url(#green)" />
        <rect x="644" y={top - 58} width="208" height="30" rx="5" fill="none" stroke="#e3bf6c" strokeWidth="1.2" />
        <text x="748" y={top - 37} textAnchor="middle" className="sign">
          The office
        </text>
      </g>
      {floors.map((t, i) => {
        const y = floorY(i, floors.length),
          on = t.desks.some((d) => d.present) || !t.mine || quiet
        return (
          <g key={t.key} className={on ? 'inside' : 'inside shut'}>
            <rect
              x={left + 60}
              y={y}
              width={right - left - 60}
              height={floorHeight}
              fill={on ? 'url(#room)' : 'url(#shut)'}
            />
            <path
              d={`M${left + 60} ${y + 2}h${right - left - 60}`}
              stroke="#5b3b1e"
              strokeOpacity=".22"
              strokeWidth="5"
            />
            <path
              d={`M${left + 60} ${y + floorHeight - 8}h${right - left - 60}v8h-${right - left - 60}z`}
              fill="#7a4e2b"
              opacity=".28"
            />
            <text x={right - 8} y={y + 18} textAnchor="end" className="cap small">
              {t.again ? '' : t.name}
            </text>
            {t.mine && !quiet && !t.desks.length && (
              <text x={first} y={y + 70} className="sub">
                Nobody works here yet.
              </text>
            )}
            {t.desks.map((d, k) => (
              <DeskView
                key={d.id}
                d={d}
                x={first + k * step}
                y={y}
                chosen={chosen === d.id}
                choose={choose}
                quiet={quiet}
                lit={lit}
              />
            ))}
            {!t.mine && (
              <text x={first} y={y + 70} className="sub">
                Another team’s students stay with that team.
              </text>
            )}
            <rect x={left - 12} y={y + floorHeight - 3} width={right - left + 24} height="6" className="slab" />
          </g>
        )
      })}
      {/* ground floor: the front desk, the server behind its own walls, the manager */}
      <rect x={left + 60} y={ground + 3} width="194" height={floorHeight - 3} fill="url(#room)" />
      <rect x="590" y={ground + 3} width="290" height={floorHeight - 3} fill="url(#cool)" />
      <rect x="880" y={ground + 3} width={right - 880} height={floorHeight - 3} fill="url(#room)" />
      {/* stairs */}
      <rect x={left} y={top - 2} width="60" height={bottom - top + 2} fill="url(#room)" />
      <rect x={left} y={top - 2} width="60" height={bottom - top + 2} fill="#5b3b1e" opacity=".16" />
      {Array.from({ length: floors.length }, (_, i) => {
        const y = bottom - i * floorHeight
        return (
          <g key={i} fill="none" strokeLinejoin="round">
            <path
              d={`M${left + 6} ${y}${'h5.4v-8'.repeat(8)}h5v5L${left + 12} ${y}z`}
              fill="#9a6a41"
              stroke="#754a29"
              strokeWidth="1"
            />
            <path
              d={`M${left + 54} ${y - 64}${'h-5.4v-8'.repeat(8)}h-5v5L${left + 48} ${y - 64}z`}
              fill="#855934"
              stroke="#6a4224"
              strokeWidth="1"
            />
            <path
              d={`M${left + 9} ${y - 22}L${left + 50} ${y - 78}M${left + 51} ${y - 86}L${left + 10} ${y - 142}`}
              stroke="#5b4636"
              strokeWidth="1.8"
              strokeLinecap="round"
              opacity=".5"
            />
          </g>
        )
      })}
      <path d={`M${left + 60} ${top - 2}V${bottom}`} className="wallline" />
      <g className="inside">
        {place(
          'log',
          'Front desk',
          <>
            <text x="416" y={ground + 26} className="cap small">
              Front desk
            </text>
            <Plant x={568} y={bottom} />
            <Sitting id={6} x={484} y={509} />
            <rect x="426" y="557" width="118" height="17" fill="url(#teakfront)" />
            <rect x="420" y="551" width="130" height="7" rx="2" fill="url(#teak)" />
            <path d="M436 551v-3q0 -6 7 -6t7 6v3z" fill="url(#brass)" />
          </>,
        )}
        {place(
          'security',
          'Server and log',
          <>
            <text x="610" y={ground + 26} className="cap small">
              Server
            </text>
            <rect x="608" y="482" width="70" height="92" rx="5" fill="#1b2528" />
            <rect x="612" y="486" width="62" height="84" rx="3" fill="#29363a" />
            {[0, 1, 2, 3].map((i) => (
              <g key={i}>
                <rect x="616" y={490 + i * 20} width="54" height="16" rx="2.5" fill="#151d20" />
                <path d={`M621 ${495 + i * 20}h24M621 ${501 + i * 20}h24`} stroke="#43565b" strokeWidth="2" />
                <circle
                  className="led"
                  style={{ animationDelay: `${i * 0.4}s` }}
                  cx="662"
                  cy={498 + i * 20}
                  r="2.6"
                  fill="#5fe0a0"
                />
              </g>
            ))}
            {!quiet && (
              <>
                <text x="694" y="506" className="sub">
                  All student data
                </text>
                <text x="694" y="524" className="sub">
                  is on this computer.
                </text>
              </>
            )}
            {!quiet && <text x="694" y="546" className="sub">{`Log: ${entries.toLocaleString('en-IN')} entries`}</text>}
          </>,
        )}
        {place(
          'security',
          'Registered computers',
          <>
            <text x="900" y={ground + 26} className="cap small">
              Manager
            </text>
            <Sitting id={3} x={958} y={509} />
            <rect x="902" y="557" width="112" height="17" fill="url(#teakfront)" />
            <rect x="896" y="551" width="124" height="7" rx="2" fill="url(#teak)" />
            <g transform="translate(980 526)">
              <path d="M12 18h6v7h-6z" fill="#3a4244" />
              <rect width="30" height="20" rx="3" fill="url(#screen)" />
              <circle cx="25" cy="5" r="1.7" fill="#6fdca8" />
            </g>
            {!quiet && (
              <>
                <text x="1036" y="520" className="sub">{`${computers} registered`}</text>
                <text x="1036" y="538" className="sub">
                  {computers === 1 ? 'computer' : 'computers'}
                </text>
              </>
            )}
          </>,
        )}
      </g>
      <path d={`M590 ${ground + 3}V${bottom}M880 ${ground + 3}V${bottom}`} className="wallline" />
      {/* the door, its awning, and the sign for computers that nobody registered */}
      <g>
        <rect x={left - 12} y="516" width="12" height="58" fill="url(#brass)" />
        <path d={`M${left - 11} 500h-42l-6 18h48z`} fill="url(#green)" />
        <path
          d={`M${left - 59} 518q4 7 8 0q4 7 8 0q4 7 8 0q4 7 8 0q4 7 8 0q4 7 8 0z`}
          fill="#f3e8d4"
          stroke="#0b4632"
          strokeWidth=".8"
        />
      </g>
      <g>
        <path d="M250 574v-60" stroke="#5d6a64" strokeWidth="4" />
        <g transform="translate(250 496)">
          <circle r="21" fill="#fff" stroke="#c23127" strokeWidth="5" />
          <g transform="translate(-9 -9)" color="#2b2320">
            <Icon name="phone" size={18} />
          </g>
          <path d="M-13.5 -13.5L13.5 13.5" stroke="#c23127" strokeWidth="4.5" />
        </g>
        {!quiet && (
          <Board x={284} y={600} stop>
            {refused ? `${refused} turned away` : 'Strangers stay out'}
          </Board>
        )}
      </g>
      <g ref={air} />
    </svg>
  )
}

/** The same picture without a name or a number in it, for people who are not signed in. */
const nobody: Team[] = [3, 2, 1].map((t) => ({
  id: t,
  name: '',
  mine: true,
  desks: [0, 1, 2, 3].map((k) => ({
    id: t * 5 + k * 3,
    name: '',
    present: (t + k) % 5 !== 0,
    waiting: [2, 4, 1, 3, 5][(t * 2 + k) % 5]!,
    late: 0,
    open: 0,
    capacity: 1,
    languages: [],
  })),
}))
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
let shown = false
/**
 * The one thing that moves by itself on the start page, and only once: three letters go from their channel into the letterbox, are sealed, and
 * land on three desks as one more sheet each. That is the whole product in five seconds.
 */
/** The whole office stays in sight: below the card on a narrow screen, left of it on a wide one. */
const street = () => (innerWidth <= 880 ? 1180 : Math.max(1960, Math.round((1180 * innerWidth) / (innerWidth - 480))))
export function QuietOffice({ letters }: { letters?: boolean }) {
  const air = useRef<SVGGElement>(null),
    [teams, setTeams] = useState(nobody),
    [wide, setWide] = useState(street)
  useEffect(() => {
    const f = () => setWide(street())
    addEventListener('resize', f)
    return () => removeEventListener('resize', f)
  }, [])
  useEffect(() => {
    if (!letters || shown || calm()) return
    shown = true
    const sheet = (id: number) =>
      setTeams((all) =>
        all.map((t) => ({ ...t, desks: t.desks.map((d) => (d.id === id ? { ...d, waiting: d.waiting + 1 } : d)) })),
      )
    const timers = (
      [
        ['whatsapp', 0, 0],
        ['email', 1, 1],
        ['call', 2, 1],
      ] as const
    ).map(([channel, floor, desk], i) =>
      setTimeout(
        () => {
          const id = nobody[floor]!.desks[desk]!.id
          fly(air.current, nobody, { channel, owner: id }, () => sheet(id))
        },
        900 + i * 1100,
      ),
    )
    return () => timers.forEach(clearTimeout)
  }, [letters])
  return (
    <Building
      quiet
      wide={wide}
      teams={teams}
      channels={{}}
      refused={0}
      entries={0}
      computers={0}
      manager={false}
      choose={() => {}}
      go={() => {}}
      air={air}
    />
  )
}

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
