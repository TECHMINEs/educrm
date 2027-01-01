import { together } from './db.ts'
import { endOf } from './estimate.ts'
import { hideContacts } from './hide.ts'
import { dateIn } from './hours.ts'
import { Refused, who, type Office, type Visitor } from './office.ts'
import { papers, stages } from './types.ts'
import {
  inDay,
  modes,
  stateName,
  states,
  stepName,
  type Mode,
  type Offer,
  type State,
  type StepKey,
} from './university.ts'

/**
 * For an office that advises for several universities. It helps to apply; it does not admit anybody, it owns no seats and it takes no money.
 * So everything here says where it is known from: a fee from a dated source, a step from the family or from somebody who has seen it.
 * One switch in Settings opens it. A single college that never presses it sees nothing of this.
 */
const over: State[] = ['enrolled', 'refused', 'withdrawn']
/** Where an application may go from here. An end is an end: whoever tries again makes a new one, and the old one keeps its story. */
const from: Record<State, State[]> = {
  wish: ['draft', 'withdrawn'],
  draft: ['sent', 'withdrawn'],
  sent: ['correct', 'offer', 'refused', 'withdrawn'],
  correct: ['sent', 'refused', 'withdrawn'],
  offer: ['enrolled', 'refused', 'withdrawn'],
  enrolled: ['withdrawn'],
  refused: [],
  withdrawn: [],
}
/** How far the student is at least, when one application gets so far. It never goes back by itself, and it never closes a file. */
const stageOf: Partial<Record<State, string>> = {
  sent: 'Applied',
  correct: 'Documents',
  offer: 'Offer',
  enrolled: 'Enrolled',
}

/** Online and distance courses need the student's own DEB ID, made by the student on the government's page. The office never asks for its password or code. */
const stepsOf = (mode: Mode): StepKey[] =>
  mode === 'campus' ? ['form', 'papers', 'fee', 'confirmed'] : ['abc', 'deb', 'form', 'papers', 'fee', 'confirmed']

const on = (o: Office) => {
  if (!o.settings.universities)
    throw new Refused(409, 'universities', 'Applications at several universities are not switched on in Settings.')
}
const offerOf = (o: Office, r: any): Offer => ({
  id: r.id,
  university: r.university,
  course: r.course,
  mode: r.mode,
  intake: r.intake,
  fee: r.fee,
  other: r.other,
  room: r.room,
  deposit: r.deposit,
  lastDay: r.last_day,
  validUntil: r.valid_until,
  source: r.source,
  checkedBy: r.by_id ? (o.person(r.by_id)?.name ?? null) : null,
  checkedAt: r.at,
})
export const offers = (o: Office): Offer[] =>
  o.db.all('SELECT * FROM offers WHERE gone_at IS NULL ORDER BY university, course, id').map((r) => offerOf(o, r))
/** What a message rests on that names this offer. "" when it was replaced, or its last day has passed. */
export function markOfOffer(o: Office, id: number): string {
  const r = o.db.get('SELECT * FROM offers WHERE id = ? AND gone_at IS NULL', id)
  return r && (endOf(r.valid_until) ?? 0) > o.now()
    ? o.keys.fingerprint('offer', JSON.stringify([r.id, r.fee, r.other, r.room, r.deposit, r.last_day])).slice(0, 16)
    : ''
}
/** A figure is never changed in place. The new one takes over for everybody who comes, and an application keeps the one that it was made with. */
export function saveOffer(o: Office, v: Visitor, b: Partial<Offer>): number {
  o.needs(v, 'manager')
  on(o)
  const text = (x: unknown, n: number) =>
      hideContacts(
        String(x ?? '')
          .trim()
          .slice(0, n),
      ).text,
    sum = (x: unknown, what: string) => {
      if (x === null || x === undefined || x === '') return null
      const n = Number(x)
      if (!Number.isInteger(n) || n < 0 || n > 1e7)
        throw new Refused(400, 'sum', `${what} has to be whole rupees, or empty.`)
      return n
    },
    x = {
      university: text(b.university, 80),
      course: text(b.course, 60),
      mode: b.mode && Object.hasOwn(modes, b.mode) ? b.mode : null,
      intake: text(b.intake, 40),
      fee: sum(b.fee, 'The fee'),
      other: sum(b.other, 'The other charges'),
      room: sum(b.room, 'The room'),
      deposit: sum(b.deposit, 'The deposit'),
      lastDay: String(b.lastDay ?? ''),
      validUntil: String(b.validUntil ?? ''),
      source: text(b.source, 160),
    }
  if (!x.university || !x.course) throw new Refused(400, 'offer', 'Write the university and the course.')
  if (!x.mode) throw new Refused(400, 'offer', 'Choose campus, online or distance.')
  if (x.lastDay && !endOf(x.lastDay)) throw new Refused(400, 'offer', 'This last day does not exist.')
  if (!endOf(x.validUntil)) throw new Refused(400, 'offer', 'Say until when these figures hold.')
  if (!x.source) throw new Refused(400, 'offer', 'Say where these figures come from, such as a letter or a page.')
  return together(o.db, () => {
    const old = b.id ? o.db.get('SELECT * FROM offers WHERE id = ? AND gone_at IS NULL', b.id) : undefined
    if (b.id && !old) throw new Refused(409, 'offer', 'Somebody has changed this offer meanwhile. Please look again.')
    o.db.run(
      'INSERT INTO offers (university, course, mode, intake, fee, other, room, deposit, last_day, valid_until, source, by_id, at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      ...[x.university, x.course, x.mode, x.intake, x.fee, x.other, x.room, x.deposit],
      ...[x.lastDay, x.validUntil, x.source, v.person.id, o.now()],
    )
    const id = o.db.get('SELECT last_insert_rowid() AS id')!.id as number
    if (old) o.db.run('UPDATE offers SET gone_at = ?, next_id = ? WHERE id = ?', o.now(), id, old.id)
    o.log.write(o.now(), who(v), old ? 'changed offer' : 'added offer', `${x.course}, ${x.university}`)
    return id
  })
}
export function removeOffer(o: Office, v: Visitor, id: number) {
  o.needs(v, 'manager')
  const r = o.db.get('SELECT * FROM offers WHERE id = ? AND gone_at IS NULL', id)
  if (!r) throw new Refused(404, 'offer', 'This offer was not found.')
  o.db.run('UPDATE offers SET gone_at = ? WHERE id = ?', o.now(), id)
  o.log.write(o.now(), who(v), 'removed offer', `${r.course}, ${r.university}`)
}

// ─── One student's applications ─────────────────────────────────────────────────────────────────

const mine = (o: Office, v: Visitor, student: number, id: number) => {
  on(o)
  o.student(v, student)
  const a = o.db.get(
    'SELECT a.*, x.university, x.course, x.mode FROM applications a JOIN offers x ON x.id = a.offer_id WHERE a.id = ? AND a.student_id = ?',
    id,
    student,
  )
  if (!a) throw new Refused(404, 'application', 'This application was not found.')
  return a
}
const nameOf = (a: any) => `${a.course} at ${a.university}`
const tell = (o: Office, v: Visitor, student: number, id: number, body: string) => {
  o.addEvent({
    studentId: student,
    at: o.now(),
    channel: 'office',
    direction: 'office',
    kind: 'application',
    personId: v.person.id,
    body,
    extra: { application: id },
  })
}
/** The course is on the list of this student. It says nothing to any university. */
export function wish(o: Office, v: Visitor, student: number, offer: number): number {
  on(o)
  o.student(v, student)
  const x = o.db.get('SELECT * FROM offers WHERE id = ? AND gone_at IS NULL', offer)
  if (!x) throw new Refused(404, 'offer', 'This offer was not found.')
  if (
    o.db.get(
      "SELECT 1 FROM applications a JOIN offers y ON y.id = a.offer_id WHERE a.student_id = ? AND a.state NOT IN ('refused','withdrawn') AND y.university = ? AND y.course = ? AND y.intake = ?",
      student,
      x.university,
      x.course,
      x.intake,
    )
  )
    throw new Refused(409, 'twice', `${nameOf(x)} stands in this file already.`)
  return together(o.db, () => {
    o.db.run(
      "INSERT INTO applications (student_id, offer_id, state, state_at, made_at, by_id) VALUES (?,?,'wish',?,?,?)",
      student,
      offer,
      o.now(),
      o.now(),
      v.person.id,
    )
    const id = o.db.get('SELECT last_insert_rowid() AS id')!.id as number
    o.db.run(
      "INSERT INTO application_states (application_id, state, at, by_id) VALUES (?,'wish',?,?)",
      id,
      o.now(),
      v.person.id,
    )
    o.log.write(o.now(), who(v), 'noted wish', nameOf(x), student)
    return id
  })
}
export const apply = (o: Office, v: Visitor, student: number, id: number) => moveApplication(o, v, student, id, 'draft')

/** The yes that counts now: for this application, not over, and not taken back. */
const shareOf = (o: Office, id: number) =>
  o.db.get('SELECT * FROM disclosures WHERE application_id = ? ORDER BY id DESC LIMIT 1', id)
const stands = (o: Office, d: any) => Boolean(d && !d.ended_at && (endOf(d.until_day) ?? 0) > o.now())

export function moveApplication(o: Office, v: Visitor, student: number, id: number, to: string, reason = '') {
  const a = mine(o, v, student, id)
  if (!from[a.state as State].includes(to as State))
    throw new Refused(
      409,
      'state',
      `From “${stateName[a.state as State]}” it can't go there. Somebody may have moved it meanwhile.`,
    )
  if (to === 'sent' && !stands(o, shareOf(o, id)))
    throw new Refused(409, 'share', `First write down that the family agreed that ${a.university} gets their data.`)
  if (to === 'enrolled' && stepRow(o, id, 'confirmed')?.state !== 'seen')
    throw new Refused(
      409,
      'confirmed',
      'First somebody has to have seen the confirmation of the university. What the family says is not enough.',
    )
  const why = hideContacts(reason.trim().slice(0, 120)).text
  if (['refused', 'withdrawn'].includes(to) && !why)
    throw new Refused(400, 'reason', 'Write in a few words why it ends.')
  together(o.db, () => {
    const ends = over.includes(to as State)
    o.db.run(
      `UPDATE applications SET state = ?, state_at = ?, reason = ?${ends ? ", next_enc = '', next_day = NULL" : ''} WHERE id = ?`,
      to,
      o.now(),
      why || null,
      id,
    )
    o.db.run(
      'INSERT INTO application_states (application_id, state, at, by_id) VALUES (?,?,?,?)',
      id,
      to,
      o.now(),
      v.person.id,
    )
    // Which documents the university got is written down as they were on that day.
    if (to === 'sent')
      o.db.run(
        'UPDATE disclosures SET used_at = coalesce(used_at, ?), files = ? WHERE id = ?',
        o.now(),
        JSON.stringify(o.db.all('SELECT kind, file_id AS file FROM papers WHERE student_id = ?', student)),
        shareOf(o, id)!.id,
      )
    tell(o, v, student, id, `${nameOf(a)}: ${stateName[to as State]}${why ? `. ${why}` : ''}`)
    o.log.write(o.now(), who(v), 'moved application', `${nameOf(a)}: ${stateName[to as State]}`, student)
    const s = o.db.get('SELECT stage FROM students WHERE id = ?', student)!,
      stage = stageOf[to as State]
    if (stage && s.stage !== 'Closed' && stages.indexOf(stage as never) > stages.indexOf(s.stage))
      o.move(v, student, stage)
  })
}
const stepRow = (o: Office, id: number, key: string) =>
  o.db.get('SELECT * FROM application_steps WHERE application_id = ? AND key = ?', id, key)
/** `said`: the family says so. `seen`: somebody here has looked at the university's page or letter. */
export function setStep(o: Office, v: Visitor, student: number, id: number, key: string, state: string) {
  const a = mine(o, v, student, id)
  if (!stepsOf(a.mode).includes(key as StepKey) || !['open', 'said', 'seen'].includes(state))
    throw new Refused(400, 'step', 'This step does not belong to this application.')
  o.db.run(
    'INSERT INTO application_steps (application_id, key, state, at, by_id) VALUES (?,?,?,?,?) ON CONFLICT DO UPDATE SET state = excluded.state, at = excluded.at, by_id = excluded.by_id',
    id,
    key,
    state,
    o.now(),
    v.person.id,
  )
  o.log.write(
    o.now(),
    who(v),
    'noted step',
    `${nameOf(a)}: ${stepName[key as StepKey]}, ${{ open: 'open again', said: 'the family says so', seen: 'seen' }[state]}`,
    student,
  )
}
/** What may be named in a yes. Nothing else ever goes to a university, and nobody is asked for more. */
export const shareable = ['name', 'phone', 'email', 'date of birth', ...papers] as const
export function mayShare(
  o: Office,
  v: Visitor,
  student: number,
  id: number,
  b: { what: string[]; how: string; until: string },
) {
  const a = mine(o, v, student, id),
    s = o.student(v, student),
    what = shareable.filter((x) => b.what.includes(x)),
    hows: Record<string, string> = {
      desk: 'said at the desk',
      phone: 'said on the phone',
      message: 'wrote it',
      form: 'signed a form',
    }
  if (s.under18 && !s.parent_ok_at) throw new Refused(409, 'parent', 'Under 18: a parent has to agree first.')
  if (!what.length) throw new Refused(400, 'share', 'Choose what the university may get.')
  if (!Object.hasOwn(hows, b.how)) throw new Refused(400, 'share', 'Say how they agreed.')
  if (!((endOf(b.until) ?? 0) > o.now())) throw new Refused(400, 'share', 'Choose a last day for this yes.')
  o.db.run(
    'INSERT INTO disclosures (application_id, student_id, what, how, at, by_id, until_day) VALUES (?,?,?,?,?,?,?)',
    id,
    student,
    JSON.stringify(what),
    b.how,
    o.now(),
    v.person.id,
    b.until,
  )
  tell(
    o,
    v,
    student,
    id,
    `${a.university} may get: ${what.join(', ')}. ${s.under18 ? 'The parent' : 'The student'} ${hows[b.how]}, until ${inDay(b.until, false)}`,
  )
  o.log.write(o.now(), who(v), 'permission to share', `${a.university}: ${what.join(', ')}`, student)
}
/** From now on nothing more goes there. What the university has already is theirs to delete, so somebody has to tell them. */
export function stopSharing(o: Office, v: Visitor, student: number, id: number) {
  const a = mine(o, v, student, id),
    d = shareOf(o, id)
  if (!d || d.ended_at) throw new Refused(409, 'share', 'There is no permission that could end.')
  together(o.db, () => {
    o.db.run('UPDATE disclosures SET ended_at = ? WHERE id = ?', o.now(), d.id)
    tell(o, v, student, id, `${a.university} may get nothing more`)
    o.log.write(o.now(), who(v), 'permission to share ended', a.university, student)
    if (d.used_at) planApplication(o, v, student, id, `Tell ${a.university} to delete what they have`, dateIn(o.now()))
  })
}
export function planApplication(o: Office, v: Visitor, student: number, id: number, step: string, onDay: string) {
  const a = mine(o, v, student, id)
  if (step.trim() && !endOf(onDay)) throw new Refused(400, 'day', 'Choose a day for it.')
  o.db.run(
    'UPDATE applications SET next_enc = ?, next_day = ? WHERE id = ?',
    step.trim() ? o.keys.lock(hideContacts(step.trim().slice(0, 160)).text, `application:${id}`) : '',
    step.trim() ? onDay : null,
    id,
  )
  o.log.write(o.now(), who(v), 'planned for application', nameOf(a), student)
}
const nextOf = (o: Office, a: any) => {
  try {
    return a.next_enc ? o.keys.unlock(a.next_enc, `application:${a.id}`) : null
  } catch {
    return null
  }
}
export function applicationsOf(o: Office, v: Visitor, student: number) {
  on(o)
  o.student(v, student)
  const names = new Map(o.db.all('SELECT id, name FROM people').map((p) => [p.id, p.name as string]))
  return o.db.all('SELECT * FROM applications WHERE student_id = ? ORDER BY id', student).map((a) => {
    const row = o.db.get('SELECT * FROM offers WHERE id = ?', a.offer_id)!,
      d = shareOf(o, a.id),
      steps = new Map(o.db.all('SELECT * FROM application_steps WHERE application_id = ?', a.id).map((s) => [s.key, s]))
    // Followed to its end: a fee can have changed twice since.
    let newer = row.next_id as number | null
    for (let i = 0; newer && i < 20; i++) {
      const n = o.db.get('SELECT next_id, gone_at FROM offers WHERE id = ?', newer)
      if (!n?.next_id) break
      newer = n.next_id
    }
    return {
      id: a.id as number,
      state: a.state as State,
      stateAt: a.state_at as number,
      reason: a.reason as string | null,
      over: over.includes(a.state),
      may: from[a.state as State],
      offer: offerOf(o, row),
      newer,
      next: nextOf(o, a),
      nextDay: a.next_day as string | null,
      steps: stepsOf(row.mode).map((key) => {
        const s = steps.get(key)
        return {
          key,
          name: stepName[key],
          state: (s?.state ?? 'open') as 'open' | 'said' | 'seen',
          at: (s?.at as number | undefined) ?? null,
          by: s?.by_id ? (names.get(s.by_id) ?? null) : null,
        }
      }),
      share: d
        ? {
            what: JSON.parse(d.what) as string[],
            how: d.how as string,
            at: d.at as number,
            until: d.until_day as string,
            ended: Boolean(d.ended_at),
            stands: stands(o, d),
            used: d.used_at as number | null,
          }
        : null,
      story: o.db
        .all('SELECT * FROM application_states WHERE application_id = ? ORDER BY id', a.id)
        .map((x) => ({ state: x.state as State, at: x.at as number, by: names.get(x.by_id) ?? null })),
    }
  })
}
/** What is due for one of the applications by today: for the list of the day. */
export function dueApplication(o: Office, student: number): { id: number; at: number; about: string } | null {
  if (!o.settings.universities) return null
  const a = o.db.get(
    "SELECT a.*, x.university, x.course FROM applications a JOIN offers x ON x.id = a.offer_id WHERE a.student_id = ? AND a.next_day <= ? AND a.state NOT IN ('enrolled','refused','withdrawn') ORDER BY a.next_day, a.id LIMIT 1",
    student,
    dateIn(o.now()),
  )
  return a ? { id: a.id, at: Date.parse(`${a.next_day}T09:00:00+05:30`), about: `${nextOf(o, a)}, ${nameOf(a)}` } : null
}
/** How the applications stand: how many in each state, since when, and which of them wait for something. Students and applications are two numbers. */
export function pipeline(o: Office, v: Visitor, university = '') {
  on(o)
  const scope = o.scope(v.person),
    where = `${scope.where} AND s.erased_at IS NULL${university ? ' AND x.university = ?' : ''}`,
    values = [...scope.values, ...(university ? [university] : [])],
    base = 'FROM applications a JOIN offers x ON x.id = a.offer_id JOIN students s ON s.id = a.student_id',
    today = dateIn(o.now())
  const count = (more: string) =>
      o.db.get(
        `SELECT count(*) AS n, count(DISTINCT a.student_id) AS students ${base} WHERE ${where} AND ${more}`,
        ...values,
      )!,
    all = count("a.state <> 'wish'"),
    rows = o.db
      .all(
        `SELECT a.*, x.university, x.course, x.last_day ${base} WHERE ${where} AND a.state NOT IN ('enrolled','refused','withdrawn') ORDER BY a.next_day IS NULL, a.next_day, a.state_at LIMIT 60`,
        ...values,
      )
      .map((a) => {
        const d = shareOf(o, a.id)
        return {
          id: a.id as number,
          student: o.brief(o.db.get('SELECT * FROM students WHERE id = ?', a.student_id)),
          about: nameOf(a),
          state: a.state as State,
          stateAt: a.state_at as number,
          next: nextOf(o, a),
          nextDay: a.next_day as string | null,
          late: Boolean(a.next_day && a.next_day < today),
          lastDay: a.last_day as string,
          // Why it can't go on, if something is in the way.
          blocked:
            a.state === 'draft' && !stands(o, d)
              ? 'No permission to share yet'
              : a.state === 'correct'
                ? 'The university wants a correction'
                : a.state === 'offer' && stepRow(o, a.id, 'confirmed')?.state !== 'seen'
                  ? 'Not confirmed yet'
                  : null,
        }
      })
  o.noteList(v, 'Applications', [...new Set(rows.map((r) => r.student.id))])
  return {
    applications: all.n as number,
    students: all.students as number,
    states: states.map((state) => ({
      state,
      name: stateName[state],
      count: count(`a.state = '${state}'`).n as number,
    })),
    universities: o.db
      .all('SELECT DISTINCT university FROM offers ORDER BY university')
      .map((x) => x.university as string),
    rows,
  }
}
/** Nothing of an application outlives its student. */
export function forgetApplications(o: Office, student: number) {
  for (const table of ['application_steps', 'application_states'])
    o.db.run(`DELETE FROM ${table} WHERE application_id IN (SELECT id FROM applications WHERE student_id = ?)`, student)
  for (const table of ['disclosures', 'applications']) o.db.run(`DELETE FROM ${table} WHERE student_id = ?`, student)
}
