import type React from 'react'
import type { RefObject } from 'react'
import { Icon } from './bits.tsx'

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
export function spot(teams: Team[], person: number) {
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

const skins = ['#8d5a3b', '#a66f4a', '#754628', '#b98058'],
  clothes = ['#2f6f58', '#7b8b82', '#c9d6ce', '#3c4a42']
function Sitting({ id, x, y }: { id: number; x: number; y: number }) {
  const skin = skins[id % 4]!,
    cloth = clothes[(id * 3) % 4]!,
    long = id % 2 === 1
  return (
    <g>
      {long && <path d={`M${x - 14} ${y - 2}q-3 24 1 32h26q4 -8 1 -32z`} fill="#231a15" />}
      <path d={`M${x - 25} ${y + 47}v-9q1 -14 15 -17h20q14 3 15 17v9z`} fill={cloth} />
      <path d={`M${x - 5} ${y + 11}h10v10q-5 5 -10 0z`} fill={skin} />
      <circle cx={x} cy={y} r="13" fill={skin} />
      <path
        d={
          long
            ? `M${x - 14} ${y + 2}q-2 -18 14 -18t14 18q-5 -9 -14 -10t-14 10z`
            : `M${x - 13.5} ${y - 1}q-1 -15 13.5 -15t13.5 15q-4 -6 -13.5 -6t-13.5 6z`
        }
        fill="#231a15"
      />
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
}: {
  d: Desk
  x: number
  y: number
  chosen: boolean
  choose: (d: Desk) => void
  quiet?: boolean
}) {
  const table = y + 98,
    sheets = Math.min(d.waiting, 15),
    firstName = d.name.split(' ')[0]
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
      <rect x={x - 6} y={y + 8} width="172" height="116" rx="6" className="hit" fill="none" />
      {d.present ? (
        <Sitting id={d.id} x={x + 88} y={y + 52} />
      ) : (
        <path
          d={`M${x + 70} ${table}v-44q0 -8 8 -8h20q8 0 8 8v44`}
          fill="none"
          stroke="var(--off)"
          strokeWidth="3"
          strokeDasharray="4 5"
        />
      )}
      <g transform={`translate(${x + 118} ${table - 33})`}>
        <rect width="36" height="25" rx="2.5" fill={d.present ? 'var(--screen)' : 'var(--off)'} />
        <rect x="14" y="25" width="8" height="8" fill={d.present ? 'var(--screen)' : 'var(--off)'} />
        {d.present && <rect x="29" y="4" width="3" height="3" fill="#6fc79f" />}
      </g>
      <g>
        {Array.from({ length: sheets }, (_, i) => (
          <rect
            key={i}
            className="sheet"
            x={x + 8 + ((i * 7) % 3) - 1}
            y={table - 4 - i * 4}
            width="36"
            height="3.3"
            fill={i < d.late ? '#f2ab1d' : 'var(--sheet)'}
            stroke="var(--pen)"
            strokeWidth=".8"
          />
        ))}
      </g>
      {d.waiting > 0 && !quiet && (
        <text x={x + 26} y={table - 9 - sheets * 4} textAnchor="middle" className="num">
          {d.waiting}
        </text>
      )}
      <rect x={x} y={table} width="160" height="7" rx="1.5" fill="var(--wood)" />
      <path d={`M${x + 8} ${table + 7}v18M${x + 152} ${table + 7}v18`} stroke="var(--wood)" strokeWidth="5" />
      <text x={x + 80} y={table + 22} textAnchor="middle" className="nm">
        {quiet ? '' : d.present ? firstName : `${firstName}, away`}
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
  quiet,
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
}) {
  const floors = order(teams),
    top = floorY(0, floors.length),
    sky = Math.min(0, top - 62)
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
      viewBox={`0 ${sky} 1180 ${616 - sky}`}
      style={floors.length > 4 ? { maxHeight: 'none' } : undefined}
      role="group"
      aria-label="The office"
    >
      <rect x="0" y="574" width="1180" height="42" fill="var(--street)" />
      <path d="M0 574H1180" stroke="var(--pen)" strokeWidth="2" />
      {/* outside: seven ways in, one letterbox */}
      <text x="24" y="70" className="cap">
        Students
      </text>
      {channels.map(([k, x, y]) => (
        <g key={k} transform={`translate(${x} ${y})`} className="chan3">
          <rect x="-10" y="-9" width="40" height="38" rx="8" fill="var(--card)" stroke="var(--edge)" />
          <g transform="translate(1 1)">
            <Icon name={k} />
          </g>
          <text x="40" y="8">
            {names[k]}
          </text>
          {!quiet && <text x="40" y="25" className="sub">{`${counts[k] ?? 0} today`}</text>}
        </g>
      ))}
      <path
        d="M160 102C196 102 178 300 177 440M160 318C174 330 176 380 176.5 440"
        fill="none"
        stroke="var(--edge)"
        strokeWidth="1.5"
        strokeDasharray="3 5"
      />
      <g>
        <rect x="170" y="520" width="12" height="54" fill="var(--pen)" />
        <path d="M144 524v-46q0 -24 32 -24t32 24v46z" fill="#0b3d2c" stroke="var(--pen)" strokeWidth="2" />
        <rect x="157" y="477" width="38" height="6" rx="3" fill="#f2ab1d" />
        <g transform="translate(166 491)" color="#cfe0d6">
          <Icon name="lock" size={20} />
        </g>
        <text x="164" y="597" textAnchor="middle" className="cap small">
          Letterbox
        </text>
      </g>
      <path
        d="M212 512C250 512 262 548 326 548"
        fill="none"
        stroke="var(--pen)"
        strokeWidth="1.5"
        strokeDasharray="3 5"
      />
      {/* the building */}
      <path d={`M${left - 14} ${top}H${right + 14}L${right - 6} ${top - 26}H${left + 6}z`} fill="var(--roof)" />
      <rect
        x={left}
        y={top}
        width={right - left}
        height={ground - top + floorHeight}
        fill="var(--wall)"
        stroke="var(--pen)"
        strokeWidth="3"
      />
      <text x={(left + right) / 2} y={top - 8} textAnchor="middle" className="sign">
        The office
      </text>
      {floors.map((t, i) => {
        const y = floorY(i, floors.length),
          lit = t.desks.some((d) => d.present) || !t.mine || quiet
        return (
          <g key={t.key}>
            <rect
              x={left + 60}
              y={y + 2}
              width={right - left - 62}
              height={floorHeight - 3}
              fill={lit ? 'var(--room)' : 'var(--roomoff)'}
            />
            <path d={`M${left} ${y + floorHeight}H${right}`} stroke="var(--pen)" strokeWidth="3" />
            <text x={right - 14} y={y + 20} textAnchor="end" className="cap small">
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
              />
            ))}
            {!t.mine && (
              <text x={first} y={y + 70} className="sub">
                Another team’s students stay with that team.
              </text>
            )}
          </g>
        )
      })}
      {/* stairs */}
      <rect x={left + 1.5} y={top + 1} width="58" height={ground - top + floorHeight - 3} fill="var(--stairs)" />
      <path d={`M${left + 60} ${top}V${ground + floorHeight}`} stroke="var(--pen)" strokeWidth="2" />
      {Array.from({ length: Math.floor((ground - top + floorHeight - 24) / 23) }, (_, i) => (
        <path key={i} d={`M${left + 14} ${top + 18 + i * 23}h32`} stroke="var(--stair)" strokeWidth="2" />
      ))}
      {/* ground floor */}
      <rect x={left - 4} y="522" width="8" height="52" fill="#f2ab1d" stroke="var(--pen)" strokeWidth="1.5" />
      {place(
        'log',
        'Front desk',
        <>
          <text x="426" y={ground + 24} className="cap small">
            Front desk
          </text>
          <path d="M430 556h118v18h-118z" fill="var(--wood)" />
          <Sitting id={6} x={488} y={510} />
        </>,
      )}
      {place(
        'security',
        'Server and log',
        <>
          <text x="610" y={ground + 24} className="cap small">
            Server
          </text>
          <rect x="610" y="486" width="64" height="88" rx="3" fill="var(--screen)" />
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <rect x="617" y={494 + i * 19} width="50" height="13" rx="2" fill="#2b3a32" />
              <circle
                className="led"
                style={{ animationDelay: `${i * 0.4}s` }}
                cx="659"
                cy={500.5 + i * 19}
                r="2.5"
                fill="#6fc79f"
              />
            </g>
          ))}
          <text x="686" y="508" className="sub">
            All student data
          </text>
          <text x="686" y="526" className="sub">
            is on this computer.
          </text>
          {!quiet && <text x="686" y="544" className="sub">{`Log: ${entries.toLocaleString('en-IN')} entries`}</text>}
        </>,
      )}
      {place(
        'security',
        'Registered computers',
        <>
          <text x="900" y={ground + 24} className="cap small">
            Manager
          </text>
          <path d="M906 556h110v18H906z" fill="var(--wood)" />
          <Sitting id={3} x={961} y={510} />
          <text x="1036" y="520" className="sub">
            {quiet ? 'Only registered' : `${computers} registered`}
          </text>
          <text x="1036" y="538" className="sub">
            {quiet ? 'computers get in.' : computers === 1 ? 'computer' : 'computers'}
          </text>
        </>,
      )}
      <path d="M590 448V574M880 448V574" stroke="var(--pen)" strokeWidth="2" />
      {/* the door */}
      <g>
        <g transform="translate(262 552)">
          <circle r="19" fill="var(--redtint)" stroke="var(--redtext)" strokeWidth="2" />
          <g transform="translate(-10 -10)" color="var(--redtext)">
            <Icon name="phone" size={20} />
          </g>
          <path d="M-14 14L14 -14" stroke="var(--redtext)" strokeWidth="2.5" />
        </g>
        <text x="272" y="597" textAnchor="middle" className="cap small stopfill">
          {refused ? `${refused} turned away` : 'Strangers stay out'}
        </text>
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
export const QuietOffice = () => (
  <Building
    quiet
    teams={nobody}
    channels={{}}
    refused={0}
    entries={0}
    computers={0}
    manager={false}
    choose={() => {}}
    go={() => {}}
  />
)
