import {
  canAnswer,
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
import { topics } from './words.ts'
import { stages, type Role } from './types.ts'

/** Lists, results and the manager's tools. Nothing here gives out a contact. */
const pageSize = 25

/** Lists refresh by themselves, so the same list counts once a minute. Turning pages is limited: nobody reads forty in an hour. */
function sawList(o: Office, v: Visitor, what: string, page = 0, ids: number[] = []) {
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
  if (
    !o.db.get(
      "SELECT 1 FROM log WHERE person_id = ? AND action = 'saw list' AND at > ? AND detail = ? AND device_id = ?",
      v.person.id,
      now - minute,
      what,
      v.deviceId,
    )
  )
    o.log.write(now, who(v), 'saw list', what)
}

export function queue(o: Office, v: Visitor) {
  const scope = o.scope(v.person),
    now = o.now()
  const list = (where: string, order: string, ...values: unknown[]) =>
    o.db
      .all(
        `SELECT s.* FROM students s WHERE ${scope.where} AND s.erased_at IS NULL AND ${where} ORDER BY ${order} LIMIT ${pageSize}`,
        ...scope.values,
        ...values,
      )
      .map((s) => o.brief(s))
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
  const lists = {
    waiting: list(waits, 's.waiting_since'),
    waitingCount: count(waits),
    parents: list(parents, 's.waiting_since DESC'),
    parentsCount: count(parents),
    due: list(due, 's.next_at', end),
    dueCount: count(due, end),
    open: count("s.stage NOT IN ('Enrolled','Closed')"),
    enrolled: count("s.stage = 'Enrolled'"),
    answeredToday: o.db.get(
      "SELECT count(DISTINCT student_id) AS n FROM events WHERE person_id = ? AND direction = 'out' AND at > ?",
      v.person.id,
      startOfDay(now),
    )!.n as number,
  }
  sawList(
    o,
    v,
    'Waiting and due today',
    0,
    [...lists.waiting, ...lists.parents, ...lists.due].map((s) => s.id),
  )
  return lists
}

export function search(
  o: Office,
  v: Visitor,
  q: { text?: string; stage?: string; owner?: string; course?: string; page?: number },
) {
  const scope = o.scope(v.person),
    wheres = [scope.where, 's.erased_at IS NULL'],
    values = [...scope.values]
  if (q.stage) {
    wheres.push('s.stage = ?')
    values.push(q.stage)
  }
  if (q.course) {
    wheres.push('s.course = ?')
    values.push(q.course)
  }
  if (q.owner === 'none') wheres.push('s.owner_id IS NULL')
  else if (q.owner) {
    wheres.push('s.owner_id = ?')
    values.push(Number(q.owner))
  }
  const page = Math.max(0, Math.min(200, q.page ?? 0)),
    text = (q.text ?? '').trim().toLowerCase()
  const saw = (students: ReturnType<Office['brief']>[]) =>
    sawList(
      o,
      v,
      [q.stage, text && `search ${o.keys.fingerprint('search', text).slice(0, 6)}`, page && `page ${page + 1}`]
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
    return { total, page, pageSize, students }
  }
  // Names are encrypted, so they are matched here, in memory, and only within what this person may see.
  const found = o.db
    .all(`SELECT s.* FROM students s WHERE ${wheres.join(' AND ')} ORDER BY s.last_at DESC`, ...values)
    .filter(
      (s) =>
        s.ref.toLowerCase() === text ||
        o.name(s).toLowerCase().includes(text) ||
        s.city.toLowerCase().startsWith(text) ||
        s.course.toLowerCase() === text,
    )
  const students = found.slice(page * pageSize, (page + 1) * pageSize).map((s) => o.brief(s))
  saw(students)
  return { total: found.length, page, pageSize, students }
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

export function askCount(o: Office, v: Visitor): number {
  const scope = o.scope(v.person)
  return o.db.get(
    `SELECT count(*) AS n FROM number_requests r JOIN students s ON s.id = r.student_id WHERE r.decided_at IS NULL AND r.asked_by <> ? AND ${scope.where}`,
    v.person.id,
    ...scope.values,
  )!.n
}
export function team(o: Office, v: Visitor) {
  const people = loads(o.db, v.person.role === 'lead' ? v.person.team_id : null),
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
        "SELECT person_id, count(*) AS n FROM events WHERE at > ? AND direction = 'out' GROUP BY person_id",
        startOfDay(now),
      )
      .map((r) => [r.person_id, r.n]),
  )
  const requests = o.db
    .all(
      `SELECT r.id, r.reason_enc, r.asked_at, p.name AS asker, s.id AS sid FROM number_requests r JOIN people p ON p.id = r.asked_by JOIN students s ON s.id = r.student_id WHERE r.decided_at IS NULL AND r.asked_by <> ? AND ${scope.where} ORDER BY r.asked_at`,
      v.person.id,
      ...scope.values,
    )
    .map((r) => ({
      id: r.id,
      reason: o.keys.unlock(r.reason_enc, `reason:${r.sid}`),
      askedAt: r.asked_at,
      asker: r.asker,
      student: o.brief(o.db.get('SELECT * FROM students WHERE id = ?', r.sid)),
    }))
  const nobody = o.db
    .all(
      `SELECT s.* FROM students s WHERE s.owner_id IS NULL AND s.erased_at IS NULL AND s.stage NOT IN ('Enrolled','Closed') ORDER BY s.waiting_since LIMIT ${pageSize}`,
    )
    .map((s) => o.brief(s))
  const late = o.db
    .all(
      `SELECT s.* FROM students s WHERE ${scope.where} AND s.waiting_since < ? AND ${canAnswer} ORDER BY s.waiting_since LIMIT 8`,
      ...scope.values,
      now - hour,
    )
    .map((s) => o.brief(s))
  sawList(
    o,
    v,
    'Team',
    0,
    [...nobody, ...late, ...requests.map((r) => r.student)].map((s) => s.id),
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
      oldest: oldest.get(p.id) ?? null,
      answeredToday: today.get(p.id) ?? 0,
    })),
    requests,
    nobody,
    late,
  }
}
export function setPresent(o: Office, v: Visitor, personId: number, present: boolean) {
  const p = o.person(personId)
  if (!p || (v.person.role === 'lead' && p.team_id !== v.person.team_id))
    throw new Refused(403, 'team', 'This person is not in your team.')
  o.db.run('UPDATE people SET present = ? WHERE id = ?', present ? 1 : 0, personId)
  o.log.write(o.now(), who(v), present ? 'marked present' : 'marked away', p.name)
  if (present) o.giveWaiting()
}
/** Shares the waiting students of one person among the others, by the same rules as new ones. */
export function shareOut(o: Office, v: Visitor, personId: number) {
  const p = o.person(personId)
  if (!p || (v.person.role === 'lead' && p.team_id !== v.person.team_id))
    throw new Refused(403, 'team', 'This person is not in your team.')
  if (p.present) setPresent(o, v, personId, false)
  let moved = 0
  for (const s of o.db.all(
    `SELECT id FROM students s WHERE owner_id = ? AND waiting_since IS NOT NULL AND ${canAnswer}`,
    personId,
  ))
    if (o.give(s.id, o.now(), p.team_id)) moved++
  o.log.write(o.now(), who(v), 'shared out', `${moved} students of ${p.name}`)
  return { moved }
}

const middle = (sorted: number[]) => (sorted.length ? sorted[Math.floor(sorted.length / 2)]! : null)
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
    const waits = o.db
      .all(
        `SELECT s.first_reply_at - s.created_at AS wait FROM students s WHERE ${base} AND s.first_reply_at IS NOT NULL AND s.created_at >= ? AND s.created_at < ? ORDER BY wait`,
        ...baseValues,
        a,
        b,
      )
      .map((r) => r.wait as number)
    return { arrived: n.arrived as number, enrolled: n.enrolled as number, firstReply: middle(waits) }
  }
  const byStage = new Map(
    rows<{ stage: string; n: number }>(
      `SELECT s.stage, count(*) AS n FROM students s WHERE ${where} GROUP BY s.stage`,
    ).map((r) => [r.stage, r.n]),
  )
  const reached = stages.slice(0, 7).map((stage, i) => ({
    stage,
    count: stages.slice(i, 7).reduce((n, x) => n + (byStage.get(x) ?? 0), 0),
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
    before: sum(from - days * day, from),
    waiting: o.db.get(
      `SELECT count(*) AS n FROM students s WHERE ${base} AND s.waiting_since IS NOT NULL AND ${canAnswer}`,
      ...baseValues,
    )!.n as number,
    daily,
    reached,
    byChannel: rows(
      `SELECT e.channel, count(*) AS n, sum(e.direction = 'in') AS came FROM events e JOIN students s ON s.id = e.student_id WHERE ${base} AND e.at >= ? AND e.channel <> 'office' GROUP BY e.channel ORDER BY n DESC`,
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
    numbers: count('saw full number'),
    log: o.log.quickCheck(now),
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

// ─── Privacy desk ───────────────────────────────────────────────────────────────────────────────

const kinds = ['copy', 'correct', 'delete'] as const
export function privacy(o: Office, v: Visitor) {
  const list = o.db.all('SELECT * FROM privacy_requests ORDER BY done_at IS NOT NULL, due_at LIMIT 50').map((r) => ({
    id: r.id,
    kind: r.kind,
    askedAt: r.asked_at,
    dueAt: r.due_at,
    doneAt: r.done_at,
    student: o.brief(o.db.get('SELECT * FROM students WHERE id = ?', r.student_id)),
  }))
  const n = (sql: string) => o.db.get(sql)!.n as number
  sawList(
    o,
    v,
    'Privacy desk',
    0,
    list.map((r) => r.student.id),
  )
  return {
    list,
    noParent: n('SELECT count(*) AS n FROM students WHERE under18 = 1 AND parent_ok_at IS NULL AND erased_at IS NULL'),
    under18: n('SELECT count(*) AS n FROM students WHERE under18 = 1 AND erased_at IS NULL'),
    saidNo: n("SELECT count(*) AS n FROM consents WHERE allowed = 0 AND how = 'Wrote STOP'"),
    consents: n('SELECT count(*) AS n FROM consents WHERE allowed = 1'),
  }
}
export function askPrivacy(o: Office, v: Visitor, studentId: number, kind: string) {
  o.student(v, studentId)
  if (!kinds.includes(kind as 'copy')) throw new Refused(400, 'kind', 'Choose a copy, a correction or deletion.')
  o.db.run(
    'INSERT INTO privacy_requests (student_id, kind, asked_at, due_at) VALUES (?,?,?,?)',
    studentId,
    kind,
    o.now(),
    o.now() + 90 * day,
  )
  o.log.write(o.now(), who(v), 'privacy request', kind, studentId)
}
export function finishPrivacy(o: Office, v: Visitor, id: number) {
  const r = o.db.get('SELECT * FROM privacy_requests WHERE id = ? AND done_at IS NULL', id)
  if (!r) throw new Refused(404, 'request', 'This request was already done.')
  together(o.db, () => {
    if (r.kind === 'delete') {
      const s = r.student_id
      // Contacts go at once, so nobody can write or call. The text goes too. The log stays, as Rule 8 asks for a year.
      for (const table of ['contacts', 'found_contacts', 'number_requests', 'consents', 'files', 'papers'])
        o.db.run(`DELETE FROM ${table} WHERE student_id = ?`, s)
      o.db.run("UPDATE events SET body_enc = '' WHERE student_id = ?", s)
      o.db.run(
        "UPDATE students SET name_enc = ?, city = '', stage = 'Closed', closed_reason = 'Deleted on request', waiting_since = NULL, next_step_enc = '', next_at = NULL, erased_at = ? WHERE id = ?",
        o.keys.lock('Deleted', `name:${s}`),
        o.now(),
        s,
      )
    }
    o.db.run('UPDATE privacy_requests SET done_at = ?, done_by = ? WHERE id = ?', o.now(), v.person.id, id)
    o.log.write(o.now(), who(v), 'privacy request done', r.kind, r.student_id)
  })
}
/** Everything the Board's 72-hour report needs that the log can answer. The office writes the rest. */
export function breach(o: Office, v: Visitor, q: { person?: number; device?: number; from: number; to: number }) {
  const wheres = ['at BETWEEN ? AND ?'],
    values: unknown[] = [q.from, q.to]
  if (q.person) {
    wheres.push('person_id = ?')
    values.push(q.person)
  }
  if (q.device) {
    wheres.push('device_id = ?')
    values.push(q.device)
  }
  const where = wheres.join(' AND ')
  const students = o.db.all(
    `SELECT DISTINCT student_id AS id FROM log WHERE ${where} AND student_id IS NOT NULL AND action IN ('opened student','saw full number')`,
    ...values,
  )
  const numbers = o.db.get(
    `SELECT count(DISTINCT student_id) AS n FROM log WHERE ${where} AND action = 'saw full number'`,
    ...values,
  )!.n as number
  const stopped = o.db.get(`SELECT count(*) AS n FROM log WHERE ${where} AND action IN ('refused','alarm')`, ...values)!
    .n as number
  const under18 = students.filter((s) => o.db.get('SELECT under18 FROM students WHERE id = ?', s.id)?.under18).length
  o.log.write(o.now(), who(v), 'prepared breach report', `${students.length} students`)
  return {
    students: students.length,
    numbers,
    stopped,
    under18,
    reportBy: o.now() + 72 * hour,
    log: o.log.quickCheck(o.now()),
    person: q.person ? o.person(q.person)?.name : null,
    device: q.device ? o.db.get('SELECT name FROM devices WHERE id = ?', q.device)?.name : null,
    from: q.from,
    to: q.to,
  }
}
export const everyone = (o: Office) =>
  o.db
    .all(
      'SELECT p.*, t.name AS team FROM people p LEFT JOIN teams t ON t.id = p.team_id WHERE p.hidden = 0 AND p.left_at IS NULL ORDER BY p.role, p.name',
    )
    .map((r) => ({ ...toPerson(r), team: r.team as string | null }))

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
        : loads(o.db, t.id).map((p) => ({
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
  return {
    advice: advise(o, v),
    teams,
    last,
    news,
    channels,
    setup:
      v.person.role === 'manager' && !o.settings.practice
        ? {
            staff: teams.some((t) => t.desks.length > 0),
            answers: o.settings.answersChecked && o.settings.courses.length > 0,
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
  if (f.password || f.role !== old.role) o.endSessions(old.id, f.password)
  o.log.write(
    o.now(),
    who(v),
    'changed person',
    `${name}${f.password ? ', new password' : ''}${f.role !== old.role ? `, now ${f.role}` : ''}`,
  )
  o.giveWaiting()
  return { id: old.id }
}
/** Somebody leaves: out at once, students go to colleagues, and what they did stays in the log under their name. */
export function removePerson(o: Office, v: Visitor, id: number) {
  const p = o.person(id)
  if (!p) throw new Refused(404, 'person', 'This person was not found.')
  if (id === v.person.id) throw new Refused(400, 'person', "You can't remove yourself.")
  return together(o.db, () => {
    o.db.run('UPDATE people SET left_at = ?, present = 0 WHERE id = ?', o.now(), id)
    o.endSessions(id)
    let moved = 0
    for (const s of o.db.all("SELECT id FROM students WHERE owner_id = ? AND stage NOT IN ('Enrolled','Closed')", id)) {
      if (!o.give(s.id, o.now(), p.team_id)) o.give(s.id)
      moved++
    }
    o.log.write(o.now(), who(v), 'removed person', `${p.name}. ${moved} students went to colleagues`)
    return { moved }
  })
}

// ─── Worth doing now ────────────────────────────────────────────────────────────────────────────

export type Advice = { text: string; button: string; go: string }
const several = (n: number, one: string, many: string) => (n === 1 ? `One ${one}` : `${n} ${many}`)
const lasting = (ms: number) => {
  const m = Math.round(ms / minute)
  return m < 60 ? `${m} minutes` : m < 48 * 60 ? `${Math.round(m / 60)} hours` : `${Math.round(m / 1440)} days`
}
/** At most three sentences, the most pressing first. Simple questions to the office's own data, so everybody can check them. */
export function advise(o: Office, v: Visitor): Advice[] {
  const now = o.now(),
    scope = o.scope(v.person),
    out: Advice[] = [],
    people = loads(o.db, v.person.role === 'lead' ? v.person.team_id : null)
  const away = people.filter((p) => !p.present && p.waiting > 0).sort((a, b) => b.waiting - a.waiting)[0]
  if (away)
    out.push({
      text: `${away.name.split(' ')[0]} is away, and ${several(away.waiting, 'student waits', 'students wait').replace('One', 'one')} on that desk.`,
      button: 'Share them out',
      go: 'team',
    })
  const asks = askCount(o, v)
  if (asks)
    out.push({
      text: `${several(asks, 'counsellor asks', 'counsellors ask')} to see a full number.`,
      button: 'Decide',
      go: 'team',
    })
  const late = o.db.get(
    `SELECT s.id, s.waiting_since AS since, p.name FROM students s JOIN people p ON p.id = s.owner_id WHERE ${scope.where} AND p.present = 1 AND s.waiting_since < ? AND ${canAnswer} ORDER BY s.waiting_since LIMIT 1`,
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
    const b = o.lastBackup()
    if (b && (b.problem || !b.at || b.at < now - 2 * day))
      out.unshift({
        text: b.at ? `The last backup is ${lasting(now - b.at)} old.` : 'No backup could be made yet.',
        button: 'See why',
        go: 'security',
      })
    const wish = o.db.get(
      "SELECT count(*) AS n FROM privacy_requests WHERE done_at IS NULL AND (kind = 'delete' OR due_at < ?)",
      now + 30 * day,
    )!.n as number
    if (wish)
      out.push({
        text: `${several(wish, 'request about personal data is', 'requests about personal data are')} open.`,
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
  return out.slice(0, 3)
}
