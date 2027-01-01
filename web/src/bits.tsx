import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Stopped, get } from './door.ts'
import type { Channel } from '../../core/types.ts'

const paths: Record<string, ReactNode> = {
  computer: <path d="M4 5h16v11H4zM9.500 20h5M12 16v4" />,
  home: <path d="M4 11.500L12 5l8 6.500M6.500 10v9h11v-9M10 19v-5h4v5" />,
  play: (
    <path
      d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8a.8.8 0 0 0-1.2.7z"
      fill="currentColor"
      stroke="none"
    />
  ),
  hold: <path d="M8.500 6v12M15.500 6v12" strokeWidth="3" />,
  whatsapp: (
    <>
      <path d="M3.2 16.8l1-3.4A7 7 0 1 1 7 16z" />
      <path d="M7.6 7.2c-.3 2.6 2.4 5.3 5 5.2l.7-1.5-1.9-.9-.8.8c-.9-.4-1.5-1-1.9-1.9l.8-.8-.8-1.9z" />
    </>
  ),
  call: (
    <path d="M5 3h2.6l1.2 3.4-1.6 1.3a9 9 0 0 0 5 5l1.4-1.6 3.4 1.2V15a2 2 0 0 1-2.2 2A13.5 13.5 0 0 1 3 5.2 2 2 0 0 1 5 3z" />
  ),
  sms: (
    <>
      <path d="M3 4h14v9.5H8.5L5 16.8v-3.3H3z" />
      <path d="M6.5 7.3h7M6.5 10.2h4.5" />
    </>
  ),
  email: (
    <>
      <path d="M2.8 4.8h14.4v10.4H2.8z" />
      <path d="M3 5.2l7 5.6 7-5.6" />
    </>
  ),
  webchat: (
    <>
      <path d="M2.8 3.8h14.4v12.4H2.8zM2.8 7h14.4" />
      <path d="M6 10.2h5M6 12.9h3.2" />
    </>
  ),
  video: <path d="M2.8 5.6h9.4v8.8H2.8zM12.2 9l5-2.7v7.4l-5-2.7" />,
  walkin: (
    <>
      <path d="M4 17V3h8v14M2.5 17h15M9.4 10v.6" />
      <path d="M12 5.5l3.5 1.2V17" />
    </>
  ),
  office: <path d="M3 17V8.4L10 3l7 5.4V17zM8 17v-4.5h4V17" />,
  today: (
    <>
      <path d="M3 5h14v12H3zM3 8.6h14M7 3v3.4M13 3v3.4" />
      <path d="M7 12.6l2 2 4-3.8" />
    </>
  ),
  students: (
    <>
      <circle cx="7.4" cy="7" r="2.9" />
      <path d="M2.4 16.4c.3-3 2.2-4.6 5-4.6s4.7 1.6 5 4.6M12.6 4.5a2.7 2.7 0 0 1 0 5.1M14.4 12.2c1.9.6 3 2 3.2 4.2" />
    </>
  ),
  week: <path d="M3 5h14v12H3zM3 8.6h14M7 3v3.4M13 3v3.4M7.7 8.6V17M12.3 8.6V17" />,
  board: <path d="M3 3.5h3.8v13H3zM8.1 3.5h3.8v9H8.1zM13.2 3.5H17v6h-3.8z" />,
  team: (
    <>
      <circle cx="10" cy="6" r="2.7" />
      <path d="M5 16.5c.2-3.2 2-5 5-5s4.8 1.8 5 5z" />
    </>
  ),
  results: <path d="M3 17h14M5 14v-3.5M9 14V5M13 14V8.5M16.5 14v-2" />,
  lock: (
    <>
      <path d="M4.5 9h11v8h-11z" />
      <path d="M7 9V6.5a3 3 0 0 1 6 0V9M10 12.2v1.8" />
    </>
  ),
  breakin: (
    <>
      <path d="M4 17V3h12v14M2.5 17h15" />
      <path d="M10.8 3L8.6 8l2.9 2-2.3 7" />
    </>
  ),
  privacy: <path d="M10 2.8l6 2.2v4.5c0 3.7-2.3 6.3-6 7.7-3.7-1.4-6-4-6-7.7V5zM7.2 9.8l2 2 3.6-3.8" />,
  letterbox: (
    <path d="M3 9.2a3.9 3.9 0 0 1 7.8 0V15H3zM6.9 5.3h6.3A3.8 3.8 0 0 1 17 9.1V15h-6.2M5.3 9.8h3.2M10 15v2.8" />
  ),
  search: <path d="M8.7 14.4a5.7 5.7 0 1 0 0-11.4 5.7 5.7 0 0 0 0 11.4zM13 13l4 4" />,
  plus: <path d="M10 4v12M4 10h12" />,
  x: <path d="M5 5l10 10M15 5L5 15" />,
  check: <path d="M4 10.5l4 4 8-9" />,
  next: <path d="M4 10h12M11 5l5 5-5 5" />,
  back: <path d="M16 10H4M9 5l-5 5 5 5" />,
  staff: (
    <>
      <circle cx="8" cy="6.5" r="2.7" />
      <path d="M3 16.5c.2-3.2 2-5 5-5 1 0 1.9.2 2.6.6M14.5 11.500v5M12 14h5" />
    </>
  ),
  key: (
    <>
      <circle cx="7" cy="12.5" r="3.5" />
      <path d="M9.6 10l6.4-6.400M13.5 6l2.2 2.2" />
    </>
  ),
  settings: (
    <>
      <path d="M3 6h7M14 6h3M3 14h3M10 14h7" />
      <circle cx="12" cy="6" r="2" />
      <circle cx="8" cy="14" r="2" />
    </>
  ),
  moon: <path d="M16.5 12.4A7 7 0 0 1 7.6 3.5a7 7 0 1 0 8.9 8.9z" />,
  sun: (
    <>
      <circle cx="10" cy="10" r="3.2" />
      <path d="M10 2.5v2M10 15.500v2M2.5 10h2M15.5 10h2M4.7 4.700l1.4 1.400M13.9 13.900l1.4 1.400M4.7 15.300l1.4-1.400M13.9 6.100l1.4-1.4" />
    </>
  ),
  voice: (
    <path d="M10 3a2.4 2.4 0 0 1 2.4 2.4v4a2.4 2.4 0 0 1-4.8 0v-4A2.4 2.4 0 0 1 10 3zM5 9.400a5 5 0 0 0 10 0M10 14.400V17M7.5 17h5" />
  ),
  photo: (
    <>
      <path d="M3 4h14v12H3z" />
      <path d="M3 13.5l4-4 3.5 3.5 2.5-2.5 4 4" />
      <circle cx="12.6" cy="7.4" r="1.2" />
    </>
  ),
  clock: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4.3l2.8 1.7" />
    </>
  ),
  note: <path d="M4 3h12v10l-4 4H4zM12 17v-4h4M7 7h6M7 10h4" />,
  eye: (
    <>
      <path d="M2.5 10S5.3 5 10 5s7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z" />
      <circle cx="10" cy="10" r="2.2" />
    </>
  ),
  phone: <path d="M6 2.5h8v15H6zM9 15h2" />,
  down: <path d="M5 8l5 5 5-5" />,
  automation: <path d="M11 2.500L4.500 11.500H10l-1 6 6.500-9H10z" />,
  menu: <path d="M3 5.500h14M3 10h14M3 14.500h14" />,
  shield: (
    <>
      <path d="M10 2.500l6 2.200v4.600c0 3.900-2.500 6.700-6 8.200-3.500-1.500-6-4.300-6-8.200V4.700z" />
      <path d="M7.300 9.900l1.900 1.900 3.600-3.900" />
    </>
  ),
  more: <path d="M4.500 10h.01M10 10h.01M15.500 10h.01" strokeWidth="2.400" />,
}
export const Icon = ({ name, size = 18 }: { name: string; size?: number }) => (
  <svg
    className="icon"
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinejoin="round"
    strokeLinecap="round"
    aria-hidden="true"
  >
    {paths[name] ?? paths.note}
  </svg>
)

export const channelName: Record<Channel | 'office', string> = {
  whatsapp: 'WhatsApp',
  call: 'Call',
  sms: 'SMS',
  email: 'Email',
  webchat: 'Web chat',
  video: 'Video',
  walkin: 'Walk-in',
  office: 'Office',
}
/** Each of the seven channels has its own colour, everywhere it appears: in the timeline, in the queue, on the page Channels. */
export const Tile = ({ channel, size = 36 }: { channel: string; size?: number }) => (
  <span className="tile" data-channel={channel} style={{ width: size, height: size }}>
    <Icon name={channel} size={Math.round(size * 0.5)} />
  </span>
)
export const topicName: Record<string, string> = {
  fees: 'Fees',
  scholarship: 'Scholarship',
  hostel: 'Hostel',
  apply: 'How to apply',
  eligibility: 'Can I apply?',
  deadline: 'Last date',
  documents: 'Documents',
  placement: 'Jobs after',
  visit: 'Campus visit',
  course: 'The course',
  callme: 'Wants a call',
  parent: 'Parent asking',
  payment: 'Payment problem',
  no: 'Not interested',
}

export type Brief = {
  id: number
  ref: string
  name: string
  course: string
  city: string
  language: string
  source: string
  stage: string
  ownerId: number | null
  teamId: number | null
  waitingSince: number | null
  lastAt: number
  lastChannel: Channel | null
  createdAt: number
  nextStep: string
  nextAt: number | null
  topic: string | null
  needsParent: boolean
}

const zone = { timeZone: 'Asia/Kolkata' } as const
export const clockTime = (t: number) =>
  new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', ...zone }).toUpperCase()
export const dateOf = (t: number) =>
  new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...zone })
export function dayOf(t: number) {
  const d = dateOf(t),
    now = Date.now()
  return d === dateOf(now)
    ? 'Today'
    : d === dateOf(now - 864e5)
      ? 'Yesterday'
      : d === dateOf(now + 864e5)
        ? 'Tomorrow'
        : d
}
/** Inside a sentence: "today", but "29 Dec". */
export const dayIn = (t: number) => dayOf(t).replace(/^[TY]/, (x) => x.toLowerCase())
export function howLong(ms: number) {
  const m = Math.max(0, Math.round(ms / 6e4))
  return m < 1
    ? 'now'
    : m < 60
      ? `${m} min`
      : m < 1440
        ? `${Math.floor(m / 60)} h${m < 600 && m % 60 ? ` ${m % 60} min` : ''}`
        : `${Math.floor(m / 1440)} ${m < 2880 ? 'day' : 'days'}`
}
export const count = (n: number) => n.toLocaleString('en-IN')
export const some = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`

/** News from the office. Views ask again when the mark changes. */
let mark = '',
  listeners = new Set<() => void>()
export const setMark = (m: string) => {
  if (m !== mark) {
    mark = m
    for (const l of listeners) l()
  }
}
export const refresh = () => {
  for (const l of listeners) l()
}

export function useOffice<T = any>(path: string | null) {
  const [state, set] = useState<{ path: string | null; data: T | null; problem: string; gone?: boolean }>({
    path,
    data: null,
    problem: '',
  })
  const latest = useRef(path),
    seq = useRef(0)
  latest.current = path
  const load = useCallback(async () => {
    if (!path) return
    const mineSeq = ++seq.current
    try {
      const data = await get<T>(path)
      if (latest.current === path && seq.current === mineSeq) set({ path, data, problem: '' })
    } catch (e) {
      // `gone`: the office answered, and said no. That is something else than an office that doesn't answer.
      if (latest.current === path && seq.current === mineSeq)
        set({ path, data: null, problem: (e as Error).message, gone: [403, 404].includes((e as Stopped).status) })
    }
  }, [path])
  useEffect(() => {
    void load()
    listeners.add(load)
    return () => {
      listeners.delete(load)
    }
  }, [load])
  const mine = state.path === path
  return {
    data: mine ? state.data : null,
    problem: mine ? state.problem : '',
    gone: Boolean(mine && state.gone),
    load,
  }
}

let say: (text: string, kind?: 'good' | 'bad') => void = () => {}
export const tell = (text: string, kind: 'good' | 'bad' = 'good') => say(text, kind)
export function Tells() {
  const [list, set] = useState<{ id: number; text: string; kind: string }[]>([])
  useEffect(() => {
    let n = 0
    say = (text, kind = 'good') => {
      const id = ++n
      set((l) => [...l.slice(-2), { id, text, kind }])
      setTimeout(() => set((l) => l.filter((x) => x.id !== id)), kind === 'bad' ? 7000 : 3500)
    }
  }, [])
  return (
    <div className="tells" role="status" aria-live="polite">
      {list.map((t) => (
        <p key={t.id} className={`tell ${t.kind}`}>
          <Icon name={t.kind === 'bad' ? 'x' : 'check'} />
          {t.text}
        </p>
      ))}
    </div>
  )
}
/** Does something, shows what went wrong, and brings the screen up to date. */
export async function act(work: () => Promise<unknown>, done?: string) {
  try {
    await work()
    if (done) tell(done)
    refresh()
    return true
  } catch (e) {
    if (!(e instanceof Stopped && ['person', 'idle', 'network', 'device'].includes(e.code)))
      tell((e as Error).message, 'bad')
    return false
  }
}
export function Dialog({
  title,
  close,
  children,
  wide,
  still,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean | 'top'
  /** Something to read first, with fields further down: it opens at its top, and no field takes the focus. */
  still?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null),
    headingId = useId(),
    before = useRef<HTMLElement | null>(null)
  useEffect(() => {
    before.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    ref.current?.showModal()
    if (still) ref.current?.querySelector<HTMLElement>('header button')?.focus()
    else ref.current?.querySelector<HTMLElement>('input:not([type=checkbox]):not([type=file]), textarea')?.focus()
    return () => {
      if (before.current?.isConnected) before.current.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      className={wide === 'top' ? 'top' : wide ? 'wide' : ''}
      onClose={() => {
        close()
        if (before.current?.isConnected) before.current.focus()
      }}
      onClick={(e) => {
        if (e.target === ref.current) ref.current.close()
      }}
    >
      <div className="dialog">
        <header>
          <h2 id={headingId}>{title}</h2>
          <button className="plain square" aria-label="Close" onClick={() => ref.current?.close()}>
            <Icon name="x" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export const Waiting = ({ since }: { since: number }) => {
  const ms = Date.now() - since
  return <span className={ms > 36e5 ? 'due late' : 'due'}>{howLong(ms) === 'now' ? 'just now' : howLong(ms)}</span>
}
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>
export const Loading = ({ problem }: { problem?: string }) =>
  problem ? (
    <p className="empty bad">{problem}</p>
  ) : (
    <div className="loading" aria-label="Loading">
      <i />
      <i />
      <i />
    </div>
  )

/** Somebody in a call doesn't touch the mouse. The screen stays open for them, here and on the server, but not for a call that was forgotten. */
export function useBusy(from: number) {
  useEffect(() => {
    const t = setInterval(() => {
      if (Date.now() - from > 40 * 60_000) return
      dispatchEvent(new Event('educrm-busy'))
      void get('/api/me').catch(() => {})
    }, 60_000)
    return () => clearInterval(t)
  }, [])
}

/** Notes of a call that isn't over yet, while this page is open. They are never stored, and go when somebody locks. */
const callNotes = new Map<number, string>()
addEventListener('educrm-locked', () => callNotes.clear())
export function useCallNote(eventId: number) {
  const [note, set] = useState(callNotes.get(eventId) ?? '')
  return [
    note,
    (text: string) => {
      set(text)
      callNotes.set(eventId, text)
    },
  ] as const
}

/** A menu closes when somebody presses beside it or Escape, and the focus goes back to its button. */
export function useOutside(open: boolean, close: () => void) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) close()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      close()
      box.current?.querySelector('button')?.focus()
    }
    addEventListener('pointerdown', out)
    addEventListener('keydown', key)
    return () => {
      removeEventListener('pointerdown', out)
      removeEventListener('keydown', key)
    }
  }, [open])
  return box
}

/** The first and the last stage stand out, what lies between is quiet. */
export const stageLook = (stage: string) => `s-${stage.toLowerCase().replace(/[^a-z]/g, '')}`
/** The parts of a long page. Each has an address of its own, so that Back and a link lead to the same place. */
export const PageTabs = ({ base, now, list }: { base: string; now: string; list: (readonly [string, string])[] }) => (
  <nav className="pagetabs" aria-label="Parts of this page">
    {list.map(([to, name]) => (
      <a key={to} href={`#/${base}${to && `/${to}`}`} aria-current={to === now ? 'page' : undefined}>
        {name}
      </a>
    ))}
  </nav>
)
