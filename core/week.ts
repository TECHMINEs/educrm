import { day, minute, startOfToday, type Office, type Visitor } from './office.ts'
import { dateIn, isOpen } from './hours.ts'
import { sawList } from './manage.ts'
import { fits, heldFor } from './slots.ts'

/**
 * Everything that is planned, by day: calls, visits, other steps, and the times that were offered and wait for a yes.
 * Everybody sees the students whom they may open anyway, and the look is written into the log like any other list.
 */
export type Planned = {
  id: number
  name: string
  course: string
  owner: string | null
  at: number
  what: 'call' | 'visit' | 'step'
  step: string
  /** Offered to the student, who hasn't said yes. */
  asked: boolean
  /** How far such an offer is. Yes: somebody still has to put it into the plan. */
  state?: 'going' | 'offered' | 'agreed' | 'check'
  /** Two families of one counsellor at the same time. */
  clash: boolean
  /** Nobody is in the office then. */
  closed: boolean
}
export type Day = { at: number; date: string; open: boolean; off: string; list: Planned[]; more: number }
export type Week = {
  from: number
  days: Day[]
  before: number
  now: number
  calls: number
  visits: number
  asked: number
}

/** So many names stand in one day. Whoever sees a whole office would otherwise use up the names of an hour with one look. */
const inOneDay = 10

export function weekOf(o: Office, v: Visitor, away = 0, every = true): Week {
  const now = o.now(),
    today = startOfToday(now),
    // Monday comes first.
    monday = today - ((new Date(today + day / 2).getUTCDay() + 6) % 7) * day,
    from = monday + Math.max(-52, Math.min(52, Math.trunc(away) || 0)) * 7 * day,
    to = from + 7 * day,
    scope = o.scope(v.person),
    mine = `${scope.where} AND s.erased_at IS NULL AND s.stage <> 'Closed'`,
    names = new Map(o.db.all('SELECT id, name FROM people').map((p) => [p.id, p.name as string])),
    line = (s: any, at: number, more: Pick<Planned, 'what' | 'asked' | 'step'>): Planned => ({
      id: s.id,
      name: o.brief(s).name,
      course: s.course,
      owner: names.get(s.owner_id) ?? null,
      at,
      clash: false,
      closed: more.what !== 'step' && !fits(o, at),
      ...more,
    }),
    rows = o.db.all(
      `SELECT s.* FROM students s WHERE ${mine} AND s.next_at >= ? AND s.next_at < ?`,
      ...scope.values,
      from,
      to,
    ),
    asked = o.db
      .all(
        `SELECT s.*, p.at AS offered, p.kind AS offeredkind FROM students s JOIN proposals p ON p.student_id = s.id JOIN events e ON e.id = p.out_event
       WHERE ${mine} AND p.at >= ? AND p.at < ? AND p.at > ? AND e.at > ? AND e.status NOT IN ('stopped','failed')`,
        ...scope.values,
        from,
        to,
        now,
        now - heldFor,
      )
      .map(
        (s) =>
          ({ ...s, state: o.offerState(o.db.get('SELECT * FROM proposals WHERE student_id = ?', s.id)) }) as Record<
            string,
            any
          >,
      )
      .filter((s) => ['going', 'offered', 'agreed', 'check'].includes(s.state)),
    all = [
      ...rows.map((s) => line(s, s.next_at, { what: s.next_kind ?? 'step', asked: false, step: o.brief(s).nextStep })),
      ...asked.map((s) => ({ ...line(s, s.offered, { what: s.offeredkind, asked: true, step: '' }), state: s.state })),
    ].sort((a, b) => a.at - b.at || a.id - b.id),
    owner = new Map([...rows, ...asked].map((s) => [s.id as number, s.owner_id])),
    talks = all.filter((x) => x.what !== 'step')
  for (const [i, a] of talks.entries())
    for (const b of talks.slice(i + 1)) {
      if (b.at - a.at >= o.settings.callMinutes * minute) break
      if (a.id !== b.id && owner.get(a.id) && owner.get(a.id) === owner.get(b.id)) a.clash = b.clash = true
    }
  const wanted = every ? all : talks,
    days = Array.from({ length: 7 }, (_, i) => {
      const at = from + i * day,
        // What is still to come today goes before what has been.
        list = wanted.filter((x) => x.at >= at && x.at < at + day),
        shown = [
          ...list.filter((x) => x.at >= now || at !== today),
          ...list.filter((x) => x.at < now && at === today).reverse(),
        ]
          .slice(0, inOneDay)
          .sort((a, b) => a.at - b.at || a.id - b.id)
      return { at, list: shown, more: list.length - shown.length }
    })
  sawList(
    o,
    v,
    'Week',
    0,
    days.flatMap((d) => d.list.map((x) => x.id)),
  )
  const { hours } = o.settings
  return {
    from,
    now,
    before: o.db.get(
      `SELECT count(*) AS n FROM students s WHERE ${mine} AND s.next_at < ? AND s.next_at < ?`,
      ...scope.values,
      from,
      today,
    )!.n as number,
    calls: talks.filter((x) => x.what === 'call' && !x.asked).length,
    visits: talks.filter((x) => x.what === 'visit' && !x.asked).length,
    asked: talks.filter((x) => x.asked).length,
    days: days.map((d) => {
      const date = dateIn(d.at)
      return {
        ...d,
        date,
        open: isOpen(hours, d.at + hours.from * minute),
        off: hours.off?.find((x) => x.day === date)?.name ?? '',
      }
    }),
  }
}
