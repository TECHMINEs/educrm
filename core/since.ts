import { day, type Office } from './office.ts'
import { together } from './db.ts'
import { putAway } from './law.ts'
import { handOn } from './manage.ts'
import type { Channel } from './types.ts'

/**
 * A copy of yesterday doesn't know what somebody decided today. Whoever wrote STOP, was deleted, or lost their computer must not be back
 * because a disk broke. So every "no" of the last days also lies in a small locked file beside the copies, and is entered again when one is
 * brought back. It holds fingerprints and file numbers: no name, no contact and no word of a message.
 */
export type Since = {
  /** When it was written, and how many entries and students the office had then. */
  at: number
  events: number
  students: number
  no: { prints: string[]; channel: Channel; whose: string; at: number; how: string }[]
  wrong: { print: string; whose: string; at: number }[]
  gone: { ref: string; made: number; at: number }[]
  /** A yes for one university that was taken back: whose, for which application. */
  shared: { ref: string; made: number; application: number; at: number }[]
  computers: { key: string; at: number }[]
  people: { id: number; print: string; at: number }[]
}
const personPrint = (o: Office, p: { id: number; name: string }) => o.keys.fingerprint('person', `${p.id}.${p.name}`)
/** As long as copies are kept, and one day more. */
const daysKept = 15
const top = (o: Office, table: 'events' | 'students') =>
  (o.db.get(`SELECT max(id) AS n FROM ${table}`)!.n as number | null) ?? 0

export function decisions(o: Office): Since {
  const from = o.now() - daysKept * day,
    kinds = { email: 'email', webchat: 'chat' } as Record<string, string>
  return {
    at: o.now(),
    events: top(o, 'events'),
    students: top(o, 'students'),
    // What holds in the end. Whoever said no and then yes again is not in it.
    no: o.db
      .all('SELECT * FROM consents WHERE allowed <> 1 AND at > ? ORDER BY student_id, channel, whose', from)
      .map((c) => ({
        prints: o.db
          .all(
            'SELECT print FROM contacts WHERE student_id = ? AND kind = ? AND whose = ? ORDER BY print',
            c.student_id,
            kinds[c.channel] ?? 'phone',
            c.whose,
          )
          .map((x) => x.print as string),
        channel: c.channel as Channel,
        whose: c.whose as string,
        at: c.at as number,
        how: c.how as string,
      })),
    wrong: o.db.all('SELECT print, whose, wrong_at AS at FROM contacts WHERE wrong_at > ? ORDER BY id', from) as [],
    gone: o.db.all(
      'SELECT ref, created_at AS made, erased_at AS at FROM students WHERE erased_at > ? ORDER BY id',
      from,
    ) as [],
    shared: o.db.all(
      'SELECT s.ref, s.created_at AS made, a.made_at AS application, max(d.ended_at) AS at FROM disclosures d JOIN applications a ON a.id = d.application_id JOIN students s ON s.id = d.student_id WHERE d.ended_at > ? AND NOT EXISTS (SELECT 1 FROM disclosures n WHERE n.application_id = d.application_id AND n.id > d.id) GROUP BY a.id ORDER BY a.id',
      from,
    ) as [],
    computers: o.db.all(
      'SELECT public_key AS key, blocked_at AS at FROM devices WHERE blocked_at > ? ORDER BY id',
      from,
    ) as [],
    people: o.db
      .all<{ id: number; name: string; at: number }>(
        'SELECT id, name, left_at AS at FROM people WHERE left_at > ? ORDER BY id',
        from,
      )
      .map((p) => ({ id: p.id, print: personPrint(o, p), at: p.at })),
  }
}

export type Caught = {
  /** The last thing that the copy knows. */
  copyAt: number
  /** Until when the decisions are known. null: there was no file with them, so a person has to enter everything. */
  knownTo: number | null
  stops: number
  wrong: number
  deletions: number
  computers: number
  people: number
  /** Decisions about somebody who came after the copy was made, and isn't in it. */
  unknown: number
  /** Entries and students that the office had, and the copy hasn't. */
  events: number
  students: number
}
/** Enters every "no" again that the copy doesn't know. Only ever closes something: a yes that came since has to be given once more. */
export function catchUp(o: Office, since: Since | null): Caught {
  const copyAt = (o.db.get('SELECT max(at) AS at FROM log')!.at as number | null) ?? 0,
    r: Caught = {
      copyAt,
      knownTo: since?.at ?? null,
      stops: 0,
      wrong: 0,
      deletions: 0,
      computers: 0,
      people: 0,
      unknown: 0,
      events: 0,
      students: 0,
    }
  // Whoever was signed in at the time of the copy signs in again.
  o.db.run('UPDATE sessions SET ended_at = ? WHERE ended_at IS NULL', o.now())
  if (!since) return r
  r.events = Math.max(0, since.events - top(o, 'events'))
  r.students = Math.max(0, since.students - top(o, 'students'))
  together(o.db, () => {
    for (const g of since.gone) {
      const s = o.db.get('SELECT id, erased_at FROM students WHERE ref = ? AND created_at = ?', g.ref, g.made)
      if (!s) r.unknown++
      else if (!s.erased_at) {
        putAway(o, s.id, 'Deleted on request')
        r.deletions++
      }
    }
    for (const n of since.no) {
      const done = o.sayNoAgain(n)
      if (done === null) r.unknown++
      else r.stops += done
    }
    for (const x of since.shared ?? []) {
      const d = o.db.get(
        'SELECT d.id, d.ended_at FROM disclosures d JOIN applications a ON a.id = d.application_id JOIN students s ON s.id = d.student_id WHERE s.ref = ? AND s.created_at = ? AND a.made_at = ? ORDER BY d.id DESC LIMIT 1',
        x.ref,
        x.made,
        x.application,
      )
      if (!d) r.unknown++
      else if (!d.ended_at) {
        o.db.run('UPDATE disclosures SET ended_at = ? WHERE id = ?', x.at, d.id)
        r.stops++
      }
    }
    for (const w of since.wrong) {
      const c = o.db.all('SELECT id, wrong_at FROM contacts WHERE print = ? AND whose = ?', w.print, w.whose)
      if (!c.length) r.unknown++
      for (const x of c)
        if (!x.wrong_at) {
          o.db.run('UPDATE contacts SET wrong_at = ?, checked = 0 WHERE id = ?', w.at, x.id)
          r.wrong++
        }
    }
    for (const d of since.computers) {
      const found = o.db.get('SELECT id, blocked_at FROM devices WHERE public_key = ?', d.key)
      if (!found) r.unknown++
      else if (!found.blocked_at) {
        o.db.run('UPDATE devices SET blocked_at = ? WHERE id = ?', d.at, found.id)
        r.computers++
      }
    }
    for (const p of since.people) {
      const found = o.db.get<{ id: number; name: string; team_id: number | null; left_at: number | null }>(
        'SELECT id, name, team_id, left_at FROM people WHERE id = ?',
        p.id,
      )
      if (!found || personPrint(o, found) !== p.print) r.unknown++
      else if (!found.left_at) {
        o.db.run('UPDATE people SET left_at = ?, present = 0 WHERE id = ?', p.at, p.id)
        handOn(o, p.id, found.team_id)
        r.people++
      }
    }
  })
  return r
}
