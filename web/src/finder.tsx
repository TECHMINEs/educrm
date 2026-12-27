import { Fragment, useEffect, useRef, useState } from 'react'
import { go, type Me } from './app.tsx'
import { get } from './door.ts'
import { Dialog, Icon, clockTime, count, dayOf, howLong, topicName, type Brief } from './bits.tsx'
import { needWords, type Asked, type Need } from './needs.tsx'
import { about } from './today.tsx'

type Hit = {
  key: string
  icon: string
  name: string
  more?: string
  ref?: string
  take: () => void
  person?: boolean
  next?: boolean
}
type Waits = Brief & { quickUntil?: number | null; open?: string[] }
/** The next four students of a counsellor: a first answer that is due soon, then the longest wait, then what was planned, then who went quiet. */
function dayPlan(r: { waiting: Waits[]; due: Brief[]; quiet: { list: Brief[] } }): Hit[] {
  const now = Date.now(),
    soon = r.waiting.filter((s) => s.quickUntil && s.quickUntil > now),
    waits = [...soon, ...r.waiting.filter((s) => !soon.includes(s))]
  const hit = (s: Brief, more: string): Hit => ({
    key: `n${s.id}`,
    icon: s.lastChannel ?? 'office',
    name: s.name,
    more,
    person: true,
    next: true,
    take: () => go(`today/${s.id}`),
  })
  return [
    ...waits.slice(0, 2).map((s) => {
      const asks = (s.open ?? []).map((t) => topicName[t] ?? 'Another question')
      return hit(s, `waits ${howLong(now - s.waitingSince!)}${asks.length ? `: ${asks.join(', ')}` : ''}`)
    }),
    ...r.due
      .slice(0, 1)
      .map((s) =>
        hit(s, `planned ${dayOf(s.nextAt!) === 'Today' ? clockTime(s.nextAt!) : dayOf(s.nextAt!)}: ${s.nextStep}`),
      ),
    ...r.quiet.list.slice(0, 1).map((s) => hit(s, `quiet for ${howLong(now - s.lastAt)}`)),
  ]
}
/** For a lead or a manager it is about lists, not about single students. */
const officePlan = (r: { needs: Need[]; asked: Asked[] }): Hit[] => [
  ...r.needs.slice(0, 3).map((n) => ({
    key: `need${n.key}`,
    icon: 'students',
    name: `${count(n.count)} ${needWords[n.key]![n.count === 1 ? 0 : 1]}`,
    more: n.since === null ? undefined : `oldest ${howLong(Date.now() - n.since)}`,
    next: true,
    take: () => go(`students?only=${n.key}`),
  })),
  ...r.asked.slice(0, 1).map((a) => ({
    key: `ask${a.topic}`,
    icon: 'today',
    name: `${count(a.students)} students ask: ${topicName[a.topic] ?? a.topic}`,
    next: true,
    take: () => go(`students?only=asks:${a.topic}`),
  })),
]
/** One box for everything: press / or Ctrl K, write two letters, press Enter. */
export function Finder({
  me,
  pages,
  close,
  walkIn,
  lock,
  look,
}: {
  me: Me
  pages: { path: string; name: string; icon: string }[]
  close: () => void
  walkIn: () => void
  lock: () => void
  look: () => void
}) {
  const [text, setText] = useState(''),
    /** What was found, and for which words. An answer to earlier words is never offered for the present ones. */
    [found, setFound] = useState<{ q: string; list: Brief[]; failed?: boolean }>({ q: '', list: [] }),
    [at, setAt] = useState(0),
    listRef = useRef<HTMLUListElement>(null),
    [plan, setPlan] = useState<Hit[]>([]),
    q = text.trim().toLowerCase(),
    looks = q.length > 1 && found.q !== q,
    students = q.length > 1 && !looks ? found.list : []
  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>(`#hit-${at}`)
    active?.scrollIntoView({ block: 'nearest' })
  }, [at])
  useEffect(() => {
    setAt(0)
    if (q.length < 2) return
    let on = true
    const t = setTimeout(async () => {
      try {
        const r = await get(`/api/students?text=${encodeURIComponent(q)}`)
        if (on) setFound({ q, list: r.students.slice(0, 7) })
      } catch {
        if (on) setFound({ q, list: [], failed: true })
      }
    }, 180)
    return () => {
      on = false
      clearTimeout(t)
    }
  }, [q])
  // Before anybody types: what to do next. Fixed rules on their own list, each with its reason.
  useEffect(() => {
    let on = true
    const counsellor = me.person.role === 'counsellor'
    void (counsellor ? get('/api/queue').then(dayPlan) : get('/api/needs').then(officePlan)).then(
      (p) => on && setPlan(p),
      () => {},
    )
    return () => {
      on = false
    }
  }, [me.person.role])
  const longest = async () => {
    const r = await get('/api/queue')
    if (r.waiting[0]) go(`today/${r.waiting[0].id}`)
  }
  const aliases: Record<string, string> = {
    office: 'ऑफ़िस home overview dashboard building desks',
    today: 'आज queue inbox waiting due calls planned',
    team: 'टीम handover cover away workload share',
    week: 'हफ़्ता calendar visits calls schedule holidays',
    stages: 'चरण pipeline board kanban',
    students: 'छात्र directory roster list bulk write to many import csv',
    results: 'नतीजे analytics conversion patterns insights reports',
    channels: 'seat cost pricing calculator gateway letterbox whatsapp sms email',
    staff: 'employees users capacity teams onboarding',
    settings: 'college fees courses hours holidays dlt sms templates privacy network',
    security: 'registered computer device log audit backup restore alerts',
    automations: 'rules by itself automatic workflow auto reply',
    breakin: 'break in simulated test attack proof',
    privacy: 'dpdp data requests deletion retention breach rule 6',
  }
  const doing: Hit[] = [
    { key: 'walkin', icon: 'walkin', name: 'Enter someone who walked in', take: walkIn },
    { key: 'longest', icon: 'clock', name: 'Go to the student who waits longest', take: () => void longest() },
    ...pages.map((p) => ({
      key: p.path,
      icon: p.icon,
      name: p.name,
      more: p.path === 'students' ? 'Directory' : p.path === 'channels' ? 'Gateway & seat cost' : undefined,
      take: () => go(p.path),
    })),
    { key: 'look', icon: 'moon', name: 'Switch between light and dark', take: look },
    { key: 'lock', icon: 'lock', name: 'Lock this computer', take: lock },
  ]
  const hits: Hit[] = [
    ...(q ? [] : plan),
    ...students.map((s) => ({
      key: `s${s.id}`,
      icon: s.lastChannel ?? 'office',
      name: s.name,
      more: `${about(s)}, ${s.stage}`,
      ref: s.ref,
      person: true,
      take: () => go(`${me.person.role === 'counsellor' ? 'today' : 'students'}/${s.id}`),
    })),
    ...doing.filter(
      (d) => !q || d.name.toLowerCase().includes(q) || d.key.includes(q) || (aliases[d.key] ?? '').includes(q),
    ),
  ]
  const take = (h?: Hit) => {
    // While the names are still being looked up, Enter opens nobody: the first line would be about something else in a moment.
    if (h && !looks) {
      close()
      h.take()
    }
  }
  return (
    <Dialog title="Find anything" close={close} wide="top">
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="A name, a city, S-1024, or what you want to do"
        aria-label="Find"
        role="combobox"
        aria-expanded
        aria-controls="hits"
        aria-activedescendant={hits.length && !looks ? `hit-${at}` : undefined}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setAt(Math.max(0, Math.min(hits.length - 1, at + 1)))
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault()
            setAt(Math.max(0, at - 1))
          }
          if (e.key === 'Enter') {
            e.preventDefault()
            take(hits[at])
          }
        }}
      />
      <ul ref={listRef} className="findlist" id="hits" role="listbox">
        {hits.map((h, i) => (
          <Fragment key={h.key}>
            {!q && plan.length > 0 && (i === 0 || i === plan.length) && (
              <li className="nextup" role="presentation">
                {i ? 'Everything else' : 'What to do next'}
              </li>
            )}
            <li
              id={`hit-${i}`}
              role="option"
              aria-selected={i === at && !looks}
              onMouseMove={() => setAt(i)}
              onClick={() => take(h)}
            >
              <Icon name={h.icon} />
              {h.person ? <b translate="no">{h.name}</b> : <span>{h.name}</span>}
              {h.more && <small>{h.more}</small>}
              {h.ref && <small className="ref">{h.ref}</small>}
            </li>
          </Fragment>
        ))}
      </ul>
      <p className="hint" role="status">
        {looks
          ? 'Looking…'
          : found.failed && q.length > 1
            ? 'The search didn’t answer. Please try again.'
            : hits.length
              ? ''
              : 'Nothing fits.'}
      </p>
    </Dialog>
  )
}
