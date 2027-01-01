import { inForce } from './estimate.ts'
import { fits } from './slots.ts'
import { openIds } from './questions.ts'
import { dateIn, openBetween } from './hours.ts'
import {
  canAnswer,
  realAnswer,
  day,
  hour,
  minute,
  Refused,
  startOfToday as startOfDay,
  who,
  type Office,
  type Visitor,
} from './office.ts'
import { loads, toPerson } from './allocate.ts'
import { together } from './db.ts'
import { oldFiles } from './law.ts'
import { cameIn, leaves, offAt } from './leave.ts'
import { markOf, passes, type Pass } from './passon.ts'
import { wentQuiet } from './quiet.ts'
import { askedByMany, filterOf, needs } from './work.ts'
import { inOrder, whyNow } from './desk.ts'
import { quicklyUntil } from './wins.ts'
import { unusual, unusualLately } from './unusual.ts'
import { topics } from './words.ts'
import { stages, type Role } from './types.ts'

/** Lists, results and the manager's tools. Nothing here gives out a contact. */
const pageSize = 25

/** Lists refresh by themselves, so the same list counts once a minute. Turning pages is limited: nobody reads forty in an hour. */
export function sawList(o: Office, v: Visitor, what: string, page = 0, ids: number[] = []) {
  o.countListed(v, ids)
  const now = o.now()
  if (
    page &&
    o.db.get(
      "SELECT count(*) AS n FROM log WHERE person_id = ? AND action = 'saw list' AND at > ? AND detail LIKE '%page %'",
      v.person.id,
      now - hour,
    )!.n >= 40
  ) {
    o.log.write(now, who(v), 'alarm', 'Turned more than 40 pages of students in an hour')
    throw new Refused(429, 'limit', 'You have turned 40 pages in the last hour. Search by name instead.')
  }
  o.noteList(v, what, ids)
}

export function queue(o: Office, v: Visitor) {
  const scope = o.scope(v.person),
    now = o.now()
  const list = <T = ReturnType<Office['brief']>>(
    where: string,
    order: string,
    as: (s: any) => T = (s) => o.brief(s) as T,
    ...values: unknown[]
  ) =>
    o.db
      .all(
        `SELECT s.* FROM students s WHERE ${scope.where} AND s.erased_at IS NULL AND ${where} ORDER BY ${order} LIMIT ${pageSize}`,
        ...scope.values,
        ...values,
      )
      .map(as)
  const count = (where: string, ...values: unknown[]) =>
    o.db.get(
      `SELECT count(*) AS n FROM students s WHERE ${scope.where} AND s.erased_at IS NULL AND ${where}`,
      ...scope.values,
      ...values,
    )!.n as number
  const due =
    "s.waiting_since IS NULL AND s.next_at IS NOT NULL AND s.next_at < ? AND s.stage NOT IN ('Enrolled','Closed')"
  const end = startOfDay(now) + day
  const waits = `s.waiting_since IS NOT NULL AND ${canAnswer}`,
    parents = `s.waiting_since IS NOT NULL AND NOT ${canAnswer}`
  /** Why this student stands here, with the questions counted one by one: two of them can stand under one name. */
  const told = (s: any) => {
    const open = openIds(o, s.id)
    return {
      ...o.brief(s),
      why: whyNow(o, s),
      quickUntil: quicklyUntil(o, s),
      open: [...new Set(open.map((q) => q.topic))],
      openQuestionCount: open.length,
      pendingCount: o.db.get(
        'SELECT count(*) AS n FROM questions WHERE student_id = ? AND done_at IS NULL AND done_event IS NOT NULL',
        s.id,
      )!.n as number,
    }
  }
  // Everybody whom somebody can do something for now, in the one order that also gives the next student.
  const ready = o.db
      .all(
        `SELECT s.* FROM students s WHERE ${scope.where} AND s.erased_at IS NULL AND ((${waits}) OR (s.next_at < ? AND s.stage NOT IN ('Enrolled','Closed') AND ${canAnswer}) OR EXISTS (SELECT 1 FROM events e WHERE e.student_id = s.id AND e.at > ? AND e.kind = 'visit') OR (? AND ${canAnswer} AND EXISTS (SELECT 1 FROM applications a WHERE a.student_id = s.id AND a.next_day <= ?)))`,
        ...scope.values,
        now,
        now - 2 * hour,
        o.settings.universities ? 1 : 0,
        dateIn(now),
      )
      .flatMap((s) => {
        const w = whyNow(o, s)
        return w && w.band < 7 ? [{ s, ...w }] : []
      })
      .sort((a, b) => inOrder(a, b) || a.s.id - b.s.id),
    shown = ready.slice(0, pageSize).map((x) => told(x.s)),
    standsAbove = new Set(ready.map((x) => x.s.id as number))
  // Written, and waiting for its hour. The student doesn't wait for anybody, and still nothing has gone out.
  const later =
    "EXISTS (SELECT 1 FROM events e JOIN outbox b ON b.event_id = e.id WHERE e.student_id = s.id AND e.status = 'held' AND b.next_try > ?)"
  const goesAt = (id: number) =>
    o.db.get(
      "SELECT min(b.next_try) AS at FROM events e JOIN outbox b ON b.event_id = e.id WHERE e.student_id = ? AND e.status = 'held'",
      id,
    )!.at as number
  const lists = {
    /** What to do now, first things first. */
    work: shown,
    workCount: ready.length,
    waiting: list(waits, 's.waiting_since', told),
    waitingCount: count(waits),
    parents: list(parents, 's.waiting_since'),
    parentsCount: count(parents),
    scheduled: list(
      `s.waiting_since IS NULL AND ${later}`,
      's.last_at DESC',
      (s) => ({ ...o.brief(s), goesAt: goesAt(s.id) }),
      now + minute,
    ),
    due: list(due, 's.next_at', told, end),
    dueCount: count(due, end),
    /** Planned for later today. Whoever is late stands above already. */
    planned: o.db
      .all(
        `SELECT s.* FROM students s WHERE ${scope.where} AND s.erased_at IS NULL AND ${canAnswer} AND s.next_at >= ? AND s.next_at < ? AND s.stage NOT IN ('Enrolled','Closed') ORDER BY s.next_at, s.id LIMIT ${pageSize}`,
        ...scope.values,
        now,
        end,
      )
      .filter((s) => !standsAbove.has(s.id))
      .map(told),
    quiet: wentQuiet(o, v),
    open: count("s.stage NOT IN ('Enrolled','Closed')"),
    enrolled: count("s.stage = 'Enrolled'"),
    answeredToday: o.db.get(
      `SELECT count(DISTINCT e.student_id) AS n FROM events e WHERE e.person_id = ? AND ${realAnswer} AND e.at > ?`,
      v.person.id,
      startOfDay(now),
    )!.n as number,
  }
  sawList(o, v, 'Waiting and due today', 0, [
    ...new Set(
      [
        ...lists.work,
        ...lists.waiting,
        ...lists.parents,
        ...lists.scheduled,
        ...lists.due,
        ...lists.planned,
        ...lists.quiet.list,
      ].map((s) => s.id),
    ),
  ])
  return lists
}

/** Cities with an old and a new name. Whoever writes one finds both. */
const sameCity: Record<string, string> = {
  gurugram: 'gurgaon',
  bangalore: 'bengaluru',
  bombay: 'mumbai',
  calcutta: 'kolkata',
  madras: 'chennai',
  allahabad: 'prayagraj',
  trivandrum: 'thiruvananthapuram',
  baroda: 'vadodara',
}
/** "B.Tech", "b tech" and "BTech" are one word, and "D'Souza" is "dsouza". */
const wordsOf = (x: string) =>
  x
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f.'’]/g, '')
    .replace(/(?<![a-z])([bm]) (?=(?:tech|com|sc|ed|des|arch|pharm|a|ba|ca)(?![a-z]))/g, '$1')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => sameCity[w] ?? w)
/**
 * Every word has to begin a word of the name, the city or the course, or be the number of the file: "sharma riya", "btech gurgaon", "1024".
 * 0: no. 2: all of them stand in the name. A phone number finds nobody, so that nobody can try numbers out.
 */
function fitsWords(asked: string[], name: string, s: { city: string; course: string; ref: string }) {
  if (!asked.length) return 0
  const called = wordsOf(name),
    about = [...wordsOf(s.city), ...wordsOf(s.course)],
    ref = s.ref.toLowerCase().split('-'),
    begins = (list: string[], w: string) => list.some((x) => x.startsWith(w)),
    // From three letters on, the middle of a name counts too: "souza" finds D'Souza.
    named = (w: string) => called.some((x) => x.startsWith(w) || (w.length > 2 && x.includes(w)))
  if (asked.every(named)) return 2
  return asked.every((w) => named(w) || begins(about, w) || ref.includes(w) || ref.join('') === w) ? 1 : 0
}

export function search(
  o: Office,
  v: Visitor,
  q: { text?: string; stage?: string; owner?: string; course?: string; only?: string; page?: number },
) {
  const scope = o.scope(v.person),
    wheres = [scope.where, 's.erased_at IS NULL'],
    values = [...scope.values]
  if (q.course) {
    wheres.push('s.course = ?')
    values.push(q.course)
  }
  if (q.owner === 'none') wheres.push('s.owner_id IS NULL')
  else if (q.owner) {
    wheres.push('s.owner_id = ?')
    values.push(Number(q.owner))
  }
  const only: Record<string, string> = {
    // No channel is left that they allow and for which there is a checked contact, or a parent has to agree first. A call or a visit has to open a way.
    noway: `s.stage NOT IN ('Enrolled','Closed') AND (s.under18 = 1 AND s.parent_ok_at IS NULL OR NOT EXISTS (SELECT 1 FROM consents c JOIN contacts k ON k.student_id = c.student_id AND k.whose = 'student' AND k.checked = 1 AND k.wrong_at IS NULL
      AND k.kind = CASE c.channel WHEN 'email' THEN 'email' WHEN 'webchat' THEN 'chat' ELSE 'phone' END WHERE c.student_id = s.id AND c.whose = 'student' AND c.allowed <> 0 AND c.channel IN ('whatsapp','sms','email','webchat')))`,
  }
  const filter = !q.only ? null : Object.hasOwn(only, q.only) ? only[q.only]! : filterOf(o, v, q.only),
    wanted = filter ? q.only! : ''
  if (filter) wheres.push(filter)
  const page = Math.max(0, Math.min(200, q.page ?? 0)),
    text = (q.text ?? '').trim().toLowerCase()
  // How many stand in each stage, with everything else that was chosen. The stage itself comes after that.
  const all = [...wheres],
    allValues = [...values],
    count = (rows: { stage: string; n: number }[]) =>
      stages.map((stage) => ({ stage, count: rows.find((r) => r.stage === stage)?.n ?? 0 }))
  if (q.stage) {
    wheres.push('s.stage = ?')
    values.push(q.stage)
  }
  const saw = (students: ReturnType<Office['brief']>[]) =>
    sawList(
      o,
      v,
      [q.stage, wanted, text && `search ${o.keys.fingerprint('search', text).slice(0, 6)}`, page && `page ${page + 1}`]
        .filter(Boolean)
        .join(', ') || 'All',
      page,
      students.map((s) => s.id),
    )
  if (!text) {
    const total = o.db.get(`SELECT count(*) AS n FROM students s WHERE ${wheres.join(' AND ')}`, ...values)!.n as number
    const students = o.db
      .all(
        `SELECT s.* FROM students s WHERE ${wheres.join(' AND ')} ORDER BY s.last_at DESC LIMIT ${pageSize} OFFSET ?`,
        ...values,
        page * pageSize,
      )
      .map((s) => o.brief(s))
    saw(students)
    const by = o.db.all(
      `SELECT s.stage, count(*) AS n FROM students s WHERE ${all.join(' AND ')} GROUP BY s.stage`,
      ...allValues,
    )
    return { total, page, pageSize, students, stages: count(by as { stage: string; n: number }[]) }
  }
  const asked = wordsOf(text)
  // Names are encrypted, so they are matched here, in memory, and only within what this person may see.
  const named = o.db
    .all(`SELECT s.* FROM students s WHERE ${all.join(' AND ')} ORDER BY s.last_at DESC`, ...allValues)
    .map((s) => ({ s, fits: fitsWords(asked, o.name(s), s as never) }))
    .filter((x) => x.fits)
    // Whoever is called that comes before whoever only lives there or asked for that course.
    .sort((a, b) => b.fits - a.fits)
    .map((x) => x.s)
  const found = q.stage ? named.filter((s) => s.stage === q.stage) : named,
    students = found.slice(page * pageSize, (page + 1) * pageSize).map((s) => o.brief(s))
  saw(students)
  const by = stages.map((stage) => ({ stage, n: named.filter((s) => s.stage === stage).length }))
  return { total: found.length, page, pageSize, students, stages: count(by) }
}

export function board(o: Office, v: Visitor) {
  const scope = o.scope(v.person)
  const columns = stages
    .filter((s) => s !== 'Closed')
    .map((stage) => ({
      stage,
      count: o.db.get(
        `SELECT count(*) AS n FROM students s WHERE ${scope.where} AND s.erased_at IS NULL AND s.stage = ?`,
        ...scope.values,
        stage,
      )!.n as number,
      students: o.db
        .all(
          `SELECT s.* FROM students s WHERE ${scope.where} AND s.erased_at IS NULL AND s.stage = ? ORDER BY s.waiting_since IS NULL, s.waiting_since, s.last_at DESC LIMIT 8`,
          ...scope.values,
          stage,
        )
        .map((s) => o.brief(s)),
    }))
  sawList(
    o,
    v,
    'Stages',
    0,
    columns.flatMap((c) => c.students.map((s) => s.id)),
  )
  return columns
}

export function team(o: Office, v: Visitor) {
  const people = loads(o.db, v.person.role === 'lead' ? v.person.team_id : null, o.now()),
    now = o.now()
  const scope = o.scope(v.person)
  const oldest = new Map(
    o.db
      .all(
        `SELECT owner_id, min(waiting_since) AS at FROM students s WHERE waiting_since IS NOT NULL AND ${canAnswer} GROUP BY owner_id`,
      )
      .map((r) => [r.owner_id, r.at]),
  )
  const today = new Map(
    o.db
      .all(
        `SELECT e.person_id, count(*) AS n FROM events e WHERE e.at > ? AND ${realAnswer} GROUP BY e.person_id`,
        startOfDay(now),
      )
      .map((r) => [r.person_id, r.n]),
  )
  const end = startOfDay(now) + day
  const coverMap = new Map(
    o.db
      .all(
        `SELECT owner_id, count(*) AS n FROM students s WHERE owner_id IS NOT NULL AND erased_at IS NULL AND stage NOT IN ('Enrolled','Closed') AND ((waiting_since IS NOT NULL AND ${canAnswer}) OR next_at < ?) GROUP BY owner_id`,
        end,
      )
      .map((r) => [r.owner_id as number, r.n as number]),
  )
  const dueMap = new Map(
    o.db
      .all(
        `SELECT owner_id, count(*) AS n FROM students s WHERE owner_id IS NOT NULL AND erased_at IS NULL AND stage NOT IN ('Enrolled','Closed') AND waiting_since IS NULL AND next_at < ? GROUP BY owner_id`,
        end,
      )
      .map((r) => [r.owner_id as number, r.n as number]),
  )
  const nobody = o.db
    .all(
      `SELECT s.* FROM students s WHERE s.owner_id IS NULL AND s.erased_at IS NULL AND s.stage NOT IN ('Enrolled','Closed') ORDER BY s.waiting_since LIMIT ${pageSize}`,
    )
    .map((s) => o.brief(s))
  const lateWhere = `${scope.where} AND s.erased_at IS NULL AND ${filterOf(o, v, 'late')}`,
    late = o.db
      .all(`SELECT s.* FROM students s WHERE ${lateWhere} ORDER BY s.waiting_since LIMIT 8`, ...scope.values)
      .map((s) => o.brief(s)),
    lateTotal = o.db.get(`SELECT count(*) AS n FROM students s WHERE ${lateWhere}`, ...scope.values)!.n as number
  sawList(
    o,
    v,
    'Team',
    0,
    [...nobody, ...late].map((s) => s.id),
  )
  return {
    people: people.map((p) => ({
      id: p.id,
      name: p.name,
      teamId: p.team_id,
      languages: p.languages,
      courses: p.courses,
      capacity: p.capacity,
      present: Boolean(p.present),
      open: p.open,
      waiting: p.waiting,
      dueToday: dueMap.get(p.id) ?? 0,
      cover: coverMap.get(p.id) ?? 0,
      oldest: oldest.get(p.id) ?? null,
      answeredToday: today.get(p.id) ?? 0,
    })),
    nobody,
    late,
    lateTotal,
    leave: leaves(o, v.person.role === 'lead' ? v.person.team_id : null),
    first: firstAnswers(o, v),
  }
}
/** New students without a first answer: who would go to whom, and with whom the rules can't help. */
function firstAnswers(o: Office, v: Visitor) {
  const { moves, stuck } = passes(o, v.person.role === 'lead' ? v.person.team_id : null),
    row = (m: Pass) => ({ ...m, student: o.brief(o.db.get('SELECT * FROM students WHERE id = ?', m.id)) })
  o.noteList(
    v,
    'New without an answer',
    [...moves, ...stuck].map((m) => m.id),
  )
  return {
    ...o.settings.firstAnswer,
    mark: markOf(moves),
    moves: moves.slice(0, 20).map(row),
    stuck: stuck.slice(0, 20).map(row),
    count: moves.length,
  }
}
export function setPresent(o: Office, v: Visitor, personId: number, present: boolean) {
  const p = o.person(personId)
  if (!p || (v.person.role === 'lead' && p.team_id !== v.person.team_id))
    throw new Refused(403, 'team', 'This person is not in your team.')
  o.db.run('UPDATE people SET present = ? WHERE id = ?', present ? 1 : 0, personId)
  if (present) cameIn(o, personId)
  o.log.write(o.now(), who(v), present ? 'marked present' : 'marked away', p.name)
  if (present) o.giveWaiting()
}
/** Shares the waiting students of one person among the others, by the same rules as new ones. */
/** The students of somebody who is away. Whoever waits, and whoever was promised something for today: both would be forgotten. */
function leftBehind(o: Office, v: Visitor, personId: number) {
  const p = o.person(personId)
  if (!p || (v.person.role === 'lead' && p.team_id !== v.person.team_id))
    throw new Refused(403, 'team', 'This person is not in your team.')
  const students = o.db.all(
    `SELECT * FROM students s WHERE owner_id = ? AND erased_at IS NULL AND stage NOT IN ('Enrolled','Closed') AND ((waiting_since IS NOT NULL AND ${canAnswer}) OR next_at < ?)`,
    personId,
    startOfDay(o.now()) + day,
  )
  return { p, students }
}
/** Who would get whom, by the same rule that shares them out, one after the other. */
function computeShare(o: Office, p: ReturnType<Office['person']> & object, students: any[]) {
  const people = loads(o.db, p.team_id, o.now()).map((x) => (x.id === p.id ? { ...x, present: 0 } : { ...x }))
  const moved = new Map<number, number>(),
    slots = new Map<number, number[]>()
  const moves = students.map((s) => {
    const pick = o.pickFor(s.id, people, moved, slots)
    if (pick) {
      if (s.next_kind) slots.set(pick.person.id, [...(slots.get(pick.person.id) ?? []), s.next_at])
      moved.set(s.id, pick.person.id)
      pick.person.open++
      if (s.waiting_since && !(s.under18 && !s.parent_ok_at)) pick.person.waiting++
    }
    return {
      student: o.brief(s),
      to: pick ? { id: pick.person.id, name: o.person(pick.person.id)!.name } : null,
      why: pick?.why ?? 'Nobody has room',
    }
  })
  const digest = JSON.stringify({
    present: Boolean(p.present),
    items: moves.map((m, i) => [
      m.student.id,
      students[i].waiting_since ?? 0,
      students[i].next_at ?? 0,
      m.to?.id ?? null,
    ]),
  })
  return { moves, digest }
}
export function planShare(o: Office, v: Visitor, personId: number) {
  const { p, students } = leftBehind(o, v, personId)
  sawList(
    o,
    v,
    'Before sharing out',
    0,
    students.map((s) => s.id),
  )
  return computeShare(o, p, students).moves
}
export function sharePlan(o: Office, v: Visitor, personId: number) {
  const { p, students } = leftBehind(o, v, personId)
  sawList(
    o,
    v,
    'Before sharing out',
    0,
    students.map((s) => s.id),
  )
  return computeShare(o, p, students)
}
export function shareOut(o: Office, v: Visitor, personId: number, expected?: string) {
  return together(o.db, () => {
    const { p, students } = leftBehind(o, v, personId)
    if (expected) {
      const current = computeShare(o, p, students).digest
      if (current !== expected) throw new Refused(409, 'changed', 'Availability changed. Review again.')
    }
    if (p.present) setPresent(o, v, personId, false)
    let moved = 0,
      left = 0
    for (const s of students)
      if (o.give(s.id, o.now(), p.team_id, 'shared')) moved++
      else left++
    o.log.write(o.now(), who(v), 'shared out', `${moved} students of ${p.name}${left ? `, ${left} found nobody` : ''}`)
    return { moved, left }
  })
}

/** The median. With an even number, it lies between the two in the middle. */
export const middle = (sorted: number[]) => {
  const n = sorted.length
  return n ? (sorted[Math.floor((n - 1) / 2)]! + sorted[Math.floor(n / 2)]!) / 2 : null
}
/** Everything about the students who arrived in the chosen days, and the same days before them to compare. A team lead sees the own team. */
export function results(o: Office, v: Visitor, q: { days?: number; course?: string } = {}) {
  const days = [7, 14, 30, 90, 365].includes(q.days ?? 0) ? q.days! : 30,
    now = o.now(),
    from = startOfDay(now) - (days - 1) * day,
    scope = o.scope(v.person),
    base = `${scope.where} AND s.erased_at IS NULL ${q.course ? 'AND s.course = ?' : ''}`,
    baseValues = [...scope.values, ...(q.course ? [q.course] : [])],
    where = `${base} AND s.created_at >= ?`,
    values = [...baseValues, from]
  const rows = <T>(sql: string, ...more: unknown[]) => o.db.all(sql, ...values, ...more) as T[]
  const step = days <= 31 ? 1 : days <= 100 ? 7 : 30
  const daily = Array.from({ length: Math.ceil(days / step) }, (_, i) => ({ at: from + i * step * day, arrived: 0 }))
  for (const s of rows<{ at: number }>(`SELECT s.created_at AS at FROM students s WHERE ${where}`)) {
    const d = daily[Math.floor((s.at - from) / (step * day))]
    if (d) d.arrived++
  }
  const sum = (a: number, b: number) => {
    const n = o.db.get(
      `SELECT count(*) AS arrived, coalesce(sum(s.stage = 'Enrolled'), 0) AS enrolled FROM students s WHERE ${base} AND s.created_at >= ? AND s.created_at < ?`,
      ...baseValues,
      a,
      b,
    )!
    const replied = o.db.all(
        `SELECT s.created_at AS came, s.first_reply_at AS got FROM students s WHERE ${base} AND s.first_reply_at IS NOT NULL AND s.created_at >= ? AND s.created_at < ?`,
        ...baseValues,
        a,
        b,
      ) as { came: number; got: number }[],
      up = (x: number, y: number) => x - y,
      waits = replied.map((r) => r.got - r.came).sort(up)
    return {
      arrived: n.arrived as number,
      enrolled: n.enrolled as number,
      firstReply: middle(waits),
      // Worked out for each student by itself. The middle of these isn't the middle above minus the nights.
      whileOpen: middle(replied.map((r) => openBetween(o.settings.hours, r.came, r.got)).sort(up)),
      answered: waits.length,
    }
  }
  // How far each of them ever got. Closing a file later doesn't change that, and who skipped a stage has passed it.
  const furthest = new Map<number, number>()
  for (const r of rows<{ id: number; stage: string; got: string | null }>(
    `SELECT s.id, s.stage, r.stage AS got FROM students s LEFT JOIN reached r ON r.student_id = s.id WHERE ${where}`,
  ))
    furthest.set(
      r.id,
      Math.max(
        furthest.get(r.id) ?? 0,
        ...[r.stage, r.got].map((x) => (x && x !== 'Closed' ? (stages as readonly string[]).indexOf(x) : 0)),
      ),
    )
  const reached = stages.slice(0, 7).map((stage, i) => ({
    stage,
    count: [...furthest.values()].filter((n) => n >= i).length,
  }))
  const people = rows<{ id: number; name: string; students: number; enrolled: number }>(
    `SELECT p.id, p.name, count(*) AS students, sum(s.stage = 'Enrolled') AS enrolled FROM students s JOIN people p ON p.id = s.owner_id WHERE ${where} AND p.left_at IS NULL GROUP BY p.id ORDER BY enrolled DESC, students DESC`,
  )
  const waits = new Map<number, number[]>()
  for (const r of rows<{ id: number; wait: number }>(
    `SELECT s.owner_id AS id, s.first_reply_at - s.created_at AS wait FROM students s WHERE ${where} AND s.first_reply_at IS NOT NULL ORDER BY wait`,
  )) {
    const list = waits.get(r.id)
    if (list) list.push(r.wait)
    else waits.set(r.id, [r.wait])
  }
  return {
    days,
    step,
    now: sum(from, now + 1),
    // The same length of time, up to the same hour of the day.
    before: sum(from - days * day, now + 1 - days * day),
    waiting: o.db.get(
      `SELECT count(*) AS n FROM students s WHERE ${base} AND s.waiting_since IS NOT NULL AND ${canAnswer}`,
      ...baseValues,
    )!.n as number,
    daily,
    reached,
    byChannel: rows(
      `SELECT e.channel, count(*) AS n, sum(e.direction = 'in') AS came FROM events e JOIN students s ON s.id = e.student_id WHERE ${base} AND e.at >= ? AND e.channel <> 'office' AND e.status <> 'stopped' GROUP BY e.channel ORDER BY n DESC`,
    ),
    sources: rows(
      `SELECT s.source, count(*) AS n, sum(s.stage = 'Enrolled') AS enrolled FROM students s WHERE ${where} GROUP BY s.source ORDER BY n DESC LIMIT 12`,
    ),
    closed: rows(
      `SELECT s.closed_reason AS reason, count(*) AS n FROM students s WHERE ${where} AND s.stage = 'Closed' GROUP BY s.closed_reason ORDER BY n DESC LIMIT 6`,
    ),
    teams: rows(
      `SELECT t.name, count(*) AS students, sum(s.stage = 'Enrolled') AS enrolled, sum(s.waiting_since IS NOT NULL AND ${canAnswer}) AS waiting FROM students s JOIN teams t ON t.id = s.team_id WHERE ${where} GROUP BY t.id ORDER BY students DESC`,
    ),
    topics: rows(
      `SELECT s.topic, count(*) AS n FROM students s WHERE ${where} AND s.topic IS NOT NULL GROUP BY s.topic ORDER BY n DESC LIMIT 8`,
    ),
    people: people.map((p) => ({
      name: p.name,
      students: p.students,
      enrolled: p.enrolled,
      firstReply: middle(waits.get(p.id) ?? []),
    })),
  }
}

export function security(o: Office) {
  const now = o.now(),
    since = now - day
  const count = (action: string) =>
    o.db.get('SELECT count(*) AS n FROM log WHERE action = ? AND at > ?', action, since)!.n as number
  return {
    devices: o.db
      .all(
        'SELECT id, name, added_at, seen_at, blocked_at FROM devices WHERE hidden = 0 ORDER BY blocked_at IS NOT NULL, name',
      )
      .map((d) => ({ id: d.id, name: d.name, addedAt: d.added_at, seenAt: d.seen_at, blockedAt: d.blocked_at })),
    network: o.settings.network,
    backup: o.lastBackup(),
    refused: count('refused'),
    alarms: count('alarm'),
    opened: count('opened student'),
    kept: o.db.get(
      "SELECT count(*) AS n FROM log WHERE action = 'alarm' AND detail LIKE 'Tried to send a private%' AND at > ?",
      since,
    )!.n as number,
    log: o.log.quickCheck(now),
    paused: o.paused,
    unusual: unusual(o),
  }
}
export function blockDevice(o: Office, v: Visitor, id: number, blocked: boolean) {
  const d = o.db.get('SELECT * FROM devices WHERE id = ?', id)
  if (!d) throw new Refused(404, 'device', 'This computer was not found.')
  if (id === v.deviceId) throw new Refused(400, 'device', "You can't block the computer you are using.")
  o.db.run('UPDATE devices SET blocked_at = ? WHERE id = ?', blocked ? o.now() : null, id)
  if (blocked) o.db.run('UPDATE sessions SET ended_at = ? WHERE device_id = ? AND ended_at IS NULL', o.now(), id)
  o.log.write(o.now(), who(v), blocked ? 'blocked computer' : 'unblocked computer', d.name)
}
export function readLog(o: Office, q: { action?: string; person?: number; student?: string; before?: number }) {
  const wheres = ['1=1'],
    values: unknown[] = []
  if (q.action === 'stopped') wheres.push("l.action IN ('refused','alarm','tried')")
  else if (q.action) {
    wheres.push('l.action = ?')
    values.push(q.action)
  }
  if (q.person) {
    wheres.push('l.person_id = ?')
    values.push(q.person)
  }
  if (q.student) {
    wheres.push('s.ref = ?')
    values.push(q.student.toUpperCase())
  }
  if (q.before) {
    wheres.push('l.id < ?')
    values.push(q.before)
  }
  return o.db.all(
    `SELECT l.id, l.at, l.action, l.detail, l.address, substr(l.seal, 1, 8) AS seal, p.name AS person, d.name AS device, s.ref AS student FROM log l LEFT JOIN people p ON p.id = l.person_id LEFT JOIN devices d ON d.id = l.device_id LEFT JOIN students s ON s.id = l.student_id WHERE ${wheres.join(' AND ')} ORDER BY l.id DESC LIMIT 60`,
    ...values,
  )
}
export function trace(o: Office, v: Visitor, code: string) {
  const row = o.db.get(
    'SELECT c.*, p.name AS person, d.name AS device FROM screen_codes c JOIN people p ON p.id = c.person_id JOIN devices d ON d.id = c.device_id WHERE c.code = ?',
    code.trim().toUpperCase(),
  )
  o.log.write(o.now(), who(v), 'traced photo', row ? 'Found' : 'Not found')
  if (!row) throw new Refused(404, 'code', 'No screen has shown this code.')
  const students = o.db.all(
    'SELECT DISTINCT s.ref FROM log l JOIN students s ON s.id = l.student_id WHERE l.person_id = ? AND l.device_id = ? AND l.at BETWEEN ? AND ?',
    row.person_id,
    row.device_id,
    row.from_at,
    row.from_at + 5 * minute,
  )
  return {
    person: row.person,
    device: row.device,
    from: row.from_at,
    to: row.from_at + 5 * minute,
    students: students.map((s) => s.ref),
  }
}

export const everyone = (o: Office) =>
  o.db
    .all(
      `SELECT p.*, p.present AND NOT ${offAt(o.now())} AS here, t.name AS team FROM people p LEFT JOIN teams t ON t.id = p.team_id WHERE p.hidden = 0 AND p.left_at IS NULL ORDER BY p.role, p.name`,
    )
    .map((r) => ({ ...toPerson(r), present: r.here as number, team: r.team as string | null }))

/** The office as a picture: who sits where, what lies on each desk, what just came in, and who was turned away. */
export function floor(o: Office, v: Visitor, since: number) {
  const now = o.now(),
    today = startOfDay(now),
    lead = v.person.role === 'lead'
  const late = new Map(
    o.db
      .all(
        `SELECT owner_id, count(*) AS n FROM students s WHERE waiting_since < ? AND ${canAnswer} GROUP BY owner_id`,
        now - hour,
      )
      .map((r) => [r.owner_id, r.n as number]),
  )
  const teams = o.db.all('SELECT id, name FROM teams ORDER BY id').map((t) => ({
    id: t.id as number,
    name: t.name as string,
    mine: !lead || t.id === v.person.team_id,
    desks:
      lead && t.id !== v.person.team_id
        ? []
        : loads(o.db, t.id, now).map((p) => ({
            id: p.id,
            name: p.name,
            present: Boolean(p.present),
            waiting: p.waiting,
            late: late.get(p.id) ?? 0,
            open: p.open,
            capacity: p.capacity,
            languages: p.languages,
          })),
  }))
  const scope = o.scope(v.person)
  const last = o.db.get('SELECT coalesce(max(id), 0) AS id FROM events')!.id as number
  const news = o.db
    .all(
      `SELECT e.id, e.channel, e.direction, s.ref, s.owner_id AS owner, s.given_why AS why, e.extra FROM events e JOIN students s ON s.id = e.student_id WHERE e.id > ? AND e.direction <> 'office' AND ${scope.where} ORDER BY e.id DESC LIMIT 6`,
      since || last,
      ...scope.values,
    )
    .reverse()
    .map((e) => ({
      id: e.id as number,
      channel: e.channel as string,
      out: e.direction === 'out',
      ref: e.ref as string,
      owner: e.owner as number | null,
      why: e.why as string,
      hidden: Boolean(JSON.parse(e.extra).hidden),
    }))
  const channels = Object.fromEntries(
    o.db
      .all("SELECT channel, count(*) AS n FROM events WHERE direction = 'in' AND at > ? GROUP BY channel", today)
      .map((r) => [r.channel, r.n as number]),
  )
  // A team lead sees that someone was turned away. Who and where is for the manager.
  const refused = o.db.get(
    "SELECT count(*) AS n, max(id) AS id FROM log WHERE action = 'refused' AND person_id IS NULL AND at > ?",
    today,
  )!
  const lastRefused = refused.id ? o.db.get('SELECT at, detail FROM log WHERE id = ?', refused.id) : undefined
  const asked = (more: string, ...values: unknown[]) =>
    o.db.get(
      `SELECT count(*) AS n FROM questions q JOIN students s ON s.id = q.student_id WHERE ${scope.where} AND s.erased_at IS NULL AND ${more}`,
      ...scope.values,
      ...values,
    )!.n as number
  return {
    advice: advise(o, v),
    needs: needs(o, v),
    asked: askedByMany(o, v),
    /** Questions of students, one by one: answered since this morning, and still open. */
    questions: {
      answered: asked('q.done_at >= ?', startOfDay(o.now())),
      open: asked("q.done_at IS NULL AND s.stage <> 'Closed'"),
    },
    /** Waiting, and on nobody's desk, because nobody had room. They belong to the sum. */
    nobody: o.db.get(
      `SELECT count(*) AS waiting, coalesce(sum(s.waiting_since < ?), 0) AS late FROM students s WHERE ${scope.where} AND s.owner_id IS NULL AND s.waiting_since IS NOT NULL AND s.erased_at IS NULL AND ${canAnswer}`,
      now - hour,
      ...scope.values,
    ) as { waiting: number; late: number },
    log:
      v.person.role === 'manager'
        ? (({ ok, entries, full }) => ({ ok, entries, full }))(o.log.quickCheck(o.now()))
        : null,
    teams,
    last,
    news,
    channels,
    setup:
      v.person.role === 'manager' && !o.settings.practice
        ? {
            staff: teams.some((t) => t.desks.length > 0),
            answers: o.settings.answersChecked && o.settings.courses.length > 0,
            privacy: Boolean(o.settings.privacy),
            sms: o.settings.smsTexts === null || o.settings.smsTexts.length > 0,
            computers: o.db.get('SELECT count(*) AS n FROM devices WHERE hidden = 0 AND blocked_at IS NULL')!.n > 1,
            letterbox: o.settings.outside,
          }
        : null,
    refused: refused.n as number,
    lastRefused: lastRefused
      ? { id: refused.id as number, at: lastRefused.at as number, detail: lastRefused.detail as string }
      : null,
    entries: o.db.get('SELECT coalesce(max(id), 0) AS n FROM log')!.n as number,
    computers: o.db.get('SELECT count(*) AS n FROM devices WHERE hidden = 0 AND blocked_at IS NULL')!.n as number,
  }
}

// ─── Staff ──────────────────────────────────────────────────────────────────────────────────────

export const staff = (o: Office) => ({
  teams: o.db.all(
    'SELECT t.id, t.name, count(p.id) AS people FROM teams t LEFT JOIN people p ON p.team_id = t.id AND p.left_at IS NULL AND p.hidden = 0 GROUP BY t.id ORDER BY t.name',
  ),
  people: everyone(o).map((p) => ({
    ...p,
    open: o.db.get(
      "SELECT count(*) AS n FROM students WHERE owner_id = ? AND stage NOT IN ('Enrolled','Closed')",
      p.id,
    )!.n as number,
  })),
})
export function addTeam(o: Office, v: Visitor, name: string) {
  name = name.trim().slice(0, 40)
  if (!name) throw new Refused(400, 'name', 'Give the team a name.')
  if (o.db.get('SELECT 1 FROM teams WHERE name = ?', name))
    throw new Refused(409, 'name', 'There is a team with this name.')
  o.db.run('INSERT INTO teams (name) VALUES (?)', name)
  o.log.write(o.now(), who(v), 'made team', name)
}
export type StaffForm = {
  id?: number
  name: string
  role: Role
  team: number | null
  languages: string[]
  courses: string[]
  capacity: number
  password?: string
}
export function savePerson(o: Office, v: Visitor, f: StaffForm) {
  const name = String(f.name ?? '')
      .trim()
      .slice(0, 60),
    words = (x: unknown) => (Array.isArray(x) ? x.map((y) => String(y).slice(0, 40)).slice(0, 20) : [])
  if (!name) throw new Refused(400, 'name', 'Write the name.')
  if (!['counsellor', 'lead', 'manager'].includes(f.role)) throw new Refused(400, 'role', 'Choose a role.')
  if (f.role !== 'manager' && !o.db.get('SELECT 1 FROM teams WHERE id = ?', f.team))
    throw new Refused(400, 'team', 'Choose a team.')
  if (f.password !== undefined && f.password.length < 10)
    throw new Refused(400, 'password', 'Take ten characters or more.')
  const team = f.role === 'manager' ? null : f.team,
    capacity = Math.max(1, Math.min(500, Math.round(Number(f.capacity) || 40)))
  if (!f.id) {
    if (!f.password) throw new Refused(400, 'password', 'Set a first password.')
    const id = o.addPerson({
      name,
      role: f.role,
      team_id: team,
      languages: words(f.languages),
      courses: words(f.courses),
      capacity,
      password: f.password,
    })
    o.log.write(o.now(), who(v), 'added person', `${name}, ${f.role}`)
    o.giveWaiting()
    return { id }
  }
  const old = o.person(f.id)
  if (!old) throw new Refused(404, 'person', 'This person was not found.')
  if (old.id === v.person.id && f.role !== 'manager')
    throw new Refused(400, 'role', "You can't take the manager's role from yourself.")
  o.db.run(
    'UPDATE people SET name = ?, role = ?, team_id = ?, languages = ?, courses = ?, capacity = ? WHERE id = ?',
    name,
    f.role,
    team,
    JSON.stringify(words(f.languages)),
    JSON.stringify(words(f.courses)),
    capacity,
    old.id,
  )
  if (team !== old.team_id) o.db.run('UPDATE students SET team_id = ? WHERE owner_id = ?', team, old.id)
  // A lead or manager has no list of their own, so nobody would look after these students any more.
  const went =
    old.role === 'counsellor' && f.role !== 'counsellor' ? handOn(o, old.id, old.team_id) : { moved: 0, left: 0 }
  if (f.password || f.role !== old.role) o.endSessions(old.id, f.password)
  o.log.write(
    o.now(),
    who(v),
    'changed person',
    `${name}${f.password ? ', new password' : ''}${f.role !== old.role ? `, now ${f.role}` : ''}`,
  )
  o.giveWaiting()
  return { id: old.id, ...went }
}
/** Somebody leaves: out at once, students go to colleagues, and what they did stays in the log under their name. */
export function removePerson(o: Office, v: Visitor, id: number) {
  const p = o.person(id)
  if (!p) throw new Refused(404, 'person', 'This person was not found.')
  if (id === v.person.id) throw new Refused(400, 'person', "You can't remove yourself.")
  return together(o.db, () => {
    o.db.run('UPDATE people SET left_at = ?, present = 0 WHERE id = ?', o.now(), id)
    o.endSessions(id)
    const { moved, left } = handOn(o, id, p.team_id)
    o.log.write(
      o.now(),
      who(v),
      'removed person',
      `${p.name}. ${moved} students went to colleagues${left ? `, ${left} found nobody with room` : ''}`,
    )
    return { moved, left }
  })
}
/** Everybody whom this person looks after gets somebody else, first in the same team. Whoever finds nobody stands under Team, without a counsellor. */
export function handOn(o: Office, id: number, team: number | null) {
  let moved = 0,
    left = 0
  for (const s of o.db.all("SELECT id FROM students WHERE owner_id = ? AND stage NOT IN ('Enrolled','Closed')", id))
    if (o.give(s.id, o.now(), team, 'shared') || o.give(s.id, o.now(), null, 'shared')) moved++
    else left++
  return { moved, left }
}

// ─── Worth doing now ────────────────────────────────────────────────────────────────────────────

export type Advice = { text: string; button: string; go: string }
const several = (n: number, one: string, many: string) => (n === 1 ? `One ${one}` : `${n} ${many}`)
const lasting = (ms: number) => {
  const m = Math.round(ms / minute)
  return m < 60 ? `${m} minutes` : m < 48 * 60 ? `${Math.round(m / 60)} hours` : `${Math.round(m / 1440)} days`
}
/** One sentence for each thing to decide, the most pressing first. Simple questions to the office's own data, so everybody can check them. */
export function advise(o: Office, v: Visitor): Advice[] {
  const now = o.now(),
    scope = o.scope(v.person),
    out: Advice[] = [],
    people = loads(o.db, v.person.role === 'lead' ? v.person.team_id : null, o.now())
  const end = startOfDay(now) + day
  const awayCover = new Map(
    o.db
      .all(
        `SELECT owner_id, count(*) AS n FROM students s WHERE owner_id IS NOT NULL AND erased_at IS NULL AND stage NOT IN ('Enrolled','Closed') AND ((waiting_since IS NOT NULL AND ${canAnswer}) OR next_at < ?) GROUP BY owner_id`,
        end,
      )
      .map((r) => [r.owner_id as number, r.n as number]),
  )
  const away = people
    .filter((p) => !p.present && (awayCover.get(p.id) ?? 0) > 0)
    .sort((a, b) => (awayCover.get(b.id) ?? 0) - (awayCover.get(a.id) ?? 0))[0]
  if (away) {
    const need = awayCover.get(away.id) ?? 0
    out.push({
      text:
        away.waiting > 0
          ? `${away.name.split(' ')[0]} is away, and ${several(away.waiting, 'student waits', 'students wait').replace('One', 'one')} on that desk.`
          : `${away.name.split(' ')[0]} is away, and ${several(need, 'student needs', 'students need').replace('One', 'one')} cover.`,
      button: 'Review handover',
      go: 'team',
    })
  }
  const late = o.db.get(
    `SELECT s.id, s.waiting_since AS since, p.name FROM students s JOIN people p ON p.id = s.owner_id WHERE ${scope.where} AND p.present = 1 AND NOT ${offAt(o.now())} AND s.waiting_since < ? AND ${canAnswer} ORDER BY s.waiting_since LIMIT 1`,
    ...scope.values,
    now - 2 * hour,
  )
  if (late)
    out.push({
      text: `A student of ${late.name.split(' ')[0]} has waited for ${lasting(now - late.since)}.`,
      button: 'Open the file',
      go: `students/${late.id}`,
    })
  if (v.person.role === 'manager') {
    if (o.settings.courses.length && !inForce(o.fees(), now))
      out.push({
        text: 'No fee is told to students: the year of your fees is missing or over.',
        button: 'Enter it',
        go: 'settings',
      })
    const odd = unusualLately(o)[0]
    if (odd && odd.weight >= 60)
      out.unshift({ text: `${odd.name}: ${odd.text}`, button: 'Look into it', go: 'security' })
    const b = o.lastBackup()
    if (b && (b.problem || !b.at || b.at < now - 2 * day))
      out.unshift({
        text: b.at ? `The last backup is ${lasting(now - b.at)} old.` : 'No backup could be made yet.',
        button: 'See why',
        go: 'security',
      })
    const old = oldFiles(o)
    if (old)
      out.push({
        text: `${several(old, 'file has', 'files have')} had no contact for a year. The notice promises that they are erased.`,
        button: 'Look at it',
        go: 'privacy',
      })
    const shut = o.db
      .all(
        "SELECT next_at AS at FROM students WHERE next_kind IS NOT NULL AND next_at > ? AND stage <> 'Closed' AND erased_at IS NULL",
        now,
      )
      .filter((x) => !fits(o, x.at)).length
    if (shut)
      out.push({
        text: `${several(shut, 'appointment falls', 'appointments fall')} into hours when the office is closed. The families still count on it.`,
        button: 'See the week',
        go: 'week',
      })
    const wish = o.db.get(
      "SELECT count(*) AS n FROM privacy_requests WHERE done_at IS NULL AND (kind = 'delete' OR due_at < ?)",
      now + 30 * day,
    )!.n as number
    if (wish)
      out.push({
        text: `${several(o.db.get('SELECT count(*) AS n FROM privacy_requests WHERE done_at IS NULL')!.n as number, 'request about personal data is', 'requests about personal data are')} open.`,
        button: 'Answer',
        go: 'privacy',
      })
    const week = (from: number, to: number) =>
      new Map(
        o.db
          .all(
            "SELECT json_extract(extra, '$.topic') AS topic, count(*) AS n FROM events WHERE direction = 'in' AND at BETWEEN ? AND ? GROUP BY topic",
            from,
            to,
          )
          .map((r) => [r.topic as string | null, r.n as number]),
      )
    const before = week(now - 14 * day, now - 7 * day)
    const rise = [...week(now - 7 * day, now)]
      .filter(([topic, n]) => topic && n >= 8 && n >= 1.5 * (before.get(topic) ?? 0))
      .sort((a, b) => b[1] - (before.get(b[0]) ?? 0) - (a[1] - (before.get(a[0]) ?? 0)))[0]
    if (rise)
      out.push({
        text: `Questions about “${topics.find((t) => t.key === rise[0])?.name}” rose from ${before.get(rise[0]) ?? 0} to ${rise[1]} this week. Is the answer still right?`,
        button: 'Look at it',
        go: 'settings',
      })
  }
  const papersMissing = o.db.get(
    `SELECT count(*) AS n FROM students s WHERE ${scope.where} AND s.stage = 'Documents' AND s.waiting_since IS NULL AND (SELECT count(*) FROM papers p WHERE p.student_id = s.id) < 4`,
    ...scope.values,
  )!.n as number
  if (papersMissing > 2)
    out.push({ text: `${papersMissing} students still owe documents.`, button: 'Write to them', go: 'students/many' })
  // Before anything else: this office sends nothing at all.
  if (v.person.role === 'manager' && o.paused)
    out.unshift({
      text: 'A backup was brought back. Nothing goes out until you have checked it.',
      button: 'Check it',
      go: 'security',
    })
  return out
}
