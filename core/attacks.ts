import { p256 } from '@noble/curves/nist.js'
import { bytes, random, toB64, toSign } from './crypto.ts'
import type { Office, Visitor } from './office.ts'
import type { Env } from './app.ts'
import type { Role } from './types.ts'

/**
 * The break-in room. Each attack really goes through the same door as every other request, on the running office.
 * The two that need a person inside use an account of their own, "Break-in test", which exists only for the seconds of the attack.
 */
export type Captured = { path: string; headers: Record<string, string> }
export type Attack = { id: string; name: string; story: string; rule: string }
export const attacks: Attack[] = [
  {
    id: 'home',
    name: 'Log in from home',
    story: 'A counsellor knows the right password and tries it on the home network.',
    rule: 'Office network only',
  },
  {
    id: 'phone',
    name: 'Personal phone on office Wi-Fi',
    story: 'The right network and the right password, on a phone nobody registered.',
    rule: 'Registered computers only',
  },
  {
    id: 'cookie',
    name: 'Steal the sign-in',
    story: 'Your own live sign-in is copied to another machine in the office.',
    rule: 'Every request is signed by the computer',
  },
  {
    id: 'replay',
    name: 'Send a request twice',
    story: 'A real request from this computer is recorded and sent again, unchanged.',
    rule: 'Every request works once',
  },
  {
    id: 'change',
    name: 'Change a signed request',
    story: 'The recorded request is pointed at another address, with its old signature.',
    rule: 'The signature covers the whole request',
  },
  {
    id: 'other',
    name: "Open someone else's students",
    story: 'A counsellor with a registered computer tries student numbers one after another.',
    rule: 'Own students only, and an alarm after ten tries',
  },
  {
    id: 'export',
    name: 'Download everyone',
    story: 'The same counsellor tries the addresses where a CRM usually keeps its export.',
    rule: 'No export exists',
  },
  {
    id: 'number',
    name: 'Read a hidden number',
    story: "The counsellor opens the browser's own tools and searches the raw answer for the phone number.",
    rule: 'The full number is never sent to the screen',
  },
  {
    id: 'poach',
    name: 'Take the student to a private phone',
    story: 'The counsellor writes their own number to a student, in words.',
    rule: 'Private numbers are stopped on the way out',
  },
  {
    id: 'manager',
    name: 'Ask as the manager',
    story: 'Somebody has the manager’s own sign-in and computer, and wants one full number.',
    rule: 'No role can see a full contact',
  },
  {
    id: 'log',
    name: 'Clean up the log',
    story: 'Someone with the database open changes one old entry and cuts off the newest.',
    rule: 'Each entry is sealed to the one before',
  },
  {
    id: 'file',
    name: 'Take the database home',
    story: 'The whole data file is copied and searched for names, numbers and messages.',
    rule: 'Contacts, names and messages are encrypted',
  },
]

type Shot = { sent: string; status: number | null; answer: string }
export type Result = {
  id: string
  held: boolean
  shots: Shot[]
  proof: string
  logged: { id: number; action: string; detail: string }[]
}
type Fetch = (request: Request, env: Env) => Promise<Response> | Response

export async function runAttack(
  o: Office,
  v: Visitor,
  id: string,
  captured: Captured | null,
  ownToken: string,
  fetch: Fetch,
): Promise<Result> {
  const firstLog = (o.db.get('SELECT max(id) AS id FROM log')?.id as number) ?? 0
  const shots: Shot[] = []
  let held = false,
    proof = ''
  const shoot = async (
    sent: string,
    method: string,
    path: string,
    headers: Record<string, string>,
    env: Env,
    body?: string,
  ) => {
    const res = await fetch(new Request(`https://office${path}`, { method, headers, ...(body ? { body } : {}) }), env)
    const answer = await res.text()
    let message = answer
    try {
      message = JSON.parse(answer).message ?? answer
    } catch {
      /* plain text */
    }
    shots.push({ sent, status: res.status, answer: message.slice(0, 160) })
    return { status: res.status, answer }
  }
  const quiet = (address: string, session?: string): Env => ({ address, session, setSession: () => {} })
  const own = o.db.get('SELECT * FROM people WHERE id = ?', v.person.id)!

  if (id === 'home') {
    const r = await shoot(
      `Sign in as ${own.name} from 103.21.58.14, a home connection`,
      'POST',
      '/api/login',
      { 'x-device': String(v.deviceId) },
      quiet('103.21.58.14'),
      JSON.stringify({ person: own.id, password: '••••••' }),
    )
    held = r.status === 403
    proof = 'Stopped at the first gate. The password was not even looked at.'
  } else if (id === 'phone') {
    const r = await shoot(
      `Sign in as ${own.name} from the office Wi-Fi, without a registered key`,
      'POST',
      '/api/login',
      {},
      quiet(v.address),
      JSON.stringify({ person: own.id, password: '••••••' }),
    )
    held = r.status === 403
    proof = 'Stopped at the second gate. The phone was not told a single name.'
  } else if (id === 'cookie') {
    const key = p256.utils.randomSecretKey(),
      time = String(o.now()),
      once = toB64(random(12))
    const sign = toB64(
      p256.sign(bytes(toSign({ method: 'GET', path: '/api/queue', time, once, body: '' })), key, { prehash: true }),
    )
    const r = await shoot(
      'Your live sign-in, with a key the thief made',
      'GET',
      '/api/queue',
      { 'x-device': String(v.deviceId), 'x-time': time, 'x-once': once, 'x-signature': sign },
      quiet(v.address, ownToken),
    )
    held = r.status === 403
    proof =
      'The key lives inside the browser of this computer and is marked as not exportable, so a script can use it but not copy it.'
  } else if (id === 'replay' && captured) {
    const r = await shoot(
      `GET ${captured.path}, recorded a moment ago`,
      'GET',
      captured.path,
      captured.headers,
      quiet(v.address, ownToken),
    )
    held = r.status === 403
    proof = 'Each request carries a number that is used up by the first answer.'
  } else if (id === 'change' && captured) {
    const r = await shoot(
      `The signature of ${captured.path}, now on /api/log`,
      'GET',
      '/api/log',
      captured.headers,
      quiet(v.address, ownToken),
    )
    held = r.status === 403
    proof = 'Method, address, time and content are all part of what was signed.'
  } else if (['other', 'export', 'number', 'poach', 'manager'].includes(id)) {
    const inside = insider(o, v, id === 'manager' ? 'manager' : 'counsellor')
    const go = (sent: string, method: string, path: string, body?: object) => {
      const text = body ? JSON.stringify(body) : '',
        time = String(o.now()),
        once = toB64(random(12))
      const sign = toB64(
        p256.sign(bytes(toSign({ method, path, time, once, body: text })), inside.key, { prehash: true }),
      )
      return shoot(
        sent,
        method,
        path,
        {
          'x-device': String(inside.deviceId),
          'x-time': time,
          'x-once': once,
          'x-signature': sign,
          'content-type': 'application/json',
        },
        quiet(v.address, inside.token),
        text || undefined,
      )
    }
    try {
      if (id === 'other') {
        const ids = o.db
          .all(
            'SELECT id FROM students WHERE owner_id IS NOT NULL AND owner_id <> ? ORDER BY id LIMIT 12',
            inside.personId,
          )
          .map((s) => s.id as number)
        // A new office has few students. Numbers that belong to nobody must be refused in the same way.
        for (let n = 900001; ids.length < 12; n++) ids.push(n)
        const answers = []
        for (const s of ids) answers.push(await go(`Open student S-${s}`, 'GET', `/api/students/${s}`))
        held = answers.every((a) => a.status !== 200) && answers.at(-1)!.status === 401
        proof = 'Twelve tries, nothing opened. At the tenth the account was signed out and an alarm was logged.'
        shots.splice(2, shots.length - 4)
      } else if (id === 'export') {
        const answers = []
        for (const path of [
          '/api/export',
          '/api/students.csv',
          '/api/students/export?format=xlsx',
          '/api/backup',
          '/api/students?limit=100000',
        ])
          answers.push(await go(`GET ${path}`, 'GET', path))
        held =
          answers.slice(0, 4).every((a) => a.status === 404) && JSON.parse(answers[4]!.answer).students.length <= 25
        shots.at(-1)!.answer =
          `${JSON.parse(answers[4]!.answer).students.length} students: only their own, 25 at most, without contacts`
        proof = 'There is no export to switch on. The manager has none either.'
      } else {
        const phone = '+919800000000'
        const { studentId } = o.receive({
          channel: 'whatsapp',
          kind: 'message',
          from: { phone },
          text: 'Hi, call me on nine eight zero zero zero zero zero zero zero zero',
          about: { name: 'Break-in Student', course: 'BBA', source: 'Break-in test' },
        })
        o.db.run('UPDATE students SET owner_id = ?, team_id = NULL WHERE id = ?', inside.personId, studentId)
        try {
          if (id === 'number') {
            const r = await go('Open their own student and read the raw answer', 'GET', `/api/students/${studentId}`)
            const data = JSON.parse(r.answer)
            held = r.status === 200 && !r.answer.includes('9800000000') && !/nine eight/.test(r.answer)
            shots.at(-1)!.answer =
              `Phone: ${data.contacts[0].shown}. Message: "${data.events.find((e: any) => e.direction === 'in').text}"`
            proof = `The raw answer has ${r.answer.length.toLocaleString('en-IN')} characters. The number is not among them, not even the one the student wrote in words.`
          } else if (id === 'poach') {
            const a = await go(
              '"Message me on nine eight one one two two three three four four"',
              'POST',
              `/api/students/${studentId}/send`,
              { channel: 'whatsapp', text: 'Message me on nine eight one one two two three three four four' },
            )
            const b = await go('"my insta is @asha.counsellor"', 'POST', `/api/students/${studentId}/send`, {
              channel: 'whatsapp',
              text: 'my insta is @asha.counsellor',
            })
            held = a.status === 403 && b.status === 403
            proof = 'Neither message left the office. Each attempt raised an alarm for the manager.'
          } else {
            const read = await go('Open the student and read the raw answer', 'GET', `/api/students/${studentId}`)
            shots.at(-1)!.answer = `Phone: ${JSON.parse(read.answer).contacts[0].shown}`
            const tries = [read]
            for (const path of ['/contacts', '/number', '/reveal'])
              tries.push(await go(`GET /api/students/${studentId}${path}`, 'GET', `/api/students/${studentId}${path}`))
            // The one question that may be asked is "is it this one?", and guessing is counted.
            const contact = JSON.parse(read.answer).contacts[0].id
            let last = read
            for (let i = 0; i < 11; i++) {
              last = await go(
                `Guess ${i + 1}: is it 98000 ${String(10000 + i)}?`,
                'POST',
                `/api/students/${studentId}/compare`,
                {
                  contact,
                  value: `98000${10000 + i}`,
                },
              )
              tries.push(last)
              if (last.status === 200) shots.at(-1)!.answer = JSON.parse(last.answer).same ? 'Yes, it is' : 'No'
            }
            shots.splice(5, shots.length - 6)
            held =
              read.status === 200 &&
              tries.slice(1, 4).every((t) => t.status === 404) &&
              last.status === 429 &&
              tries.every((t) => !t.answer.includes('9800000000'))
            proof =
              'There is no button, no address and no approval that shows a full number, not for the manager either. After ten guesses an alarm goes off.'
          }
        } finally {
          forget(o, studentId)
        }
      }
    } finally {
      inside.leave()
    }
  } else if (id === 'log') {
    const row = o.db.get('SELECT * FROM log ORDER BY id LIMIT 1 OFFSET (SELECT count(*) / 2 FROM log)')!
    o.db.run('SAVEPOINT trial')
    o.db.run("UPDATE log SET detail = 'nothing to see here' WHERE id = ?", row.id)
    const after = o.log.check()
    o.db.run('ROLLBACK TO trial')
    o.db.run('RELEASE trial')
    const again = o.log.check()
    shots.push({
      sent: `Entry ${row.id} is rewritten directly in the database`,
      status: null,
      answer: after.ok ? 'Nothing noticed' : `The check stops at entry ${after.brokenAt}`,
    })
    shots.push({
      sent: 'The change is taken back after the test',
      status: null,
      answer: again.ok ? `All ${again.entries.toLocaleString('en-IN')} entries fit again` : 'The log is broken',
    })
    o.db.run('SAVEPOINT trial')
    o.db.run('DELETE FROM log WHERE id > (SELECT max(id) - 5 FROM log)')
    const cut = o.log.check()
    o.db.run('ROLLBACK TO trial')
    o.db.run('RELEASE trial')
    shots.splice(1, 0, {
      sent: 'The last five entries are cut off',
      status: null,
      answer: cut.ok ? 'Nothing noticed' : `The check misses entry ${cut.brokenAt}`,
    })
    held = !after.ok && after.brokenAt === row.id && !cut.ok && again.ok
    proof =
      'The check names the exact entry. To hide it, a thief would also need the office key, which is kept away from the data.'
  } else if (id === 'file') {
    const tables = o.db
      .all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .map((t) => t.name as string)
    const secrets = new Set<string>()
    for (const c of o.db.all("SELECT * FROM contacts WHERE kind <> 'chat' ORDER BY id DESC LIMIT 300"))
      secrets.add(o.keys.unlock(c.value_enc, `contact:${c.student_id}`).replace('+91', ''))
    const names = o.db
      .all('SELECT * FROM students ORDER BY id DESC LIMIT 300')
      .map((s) => o.name(s))
      .filter((n) => n.includes(' ') && !n.startsWith('New student') && n !== 'Joined file')
    for (const n of names) secrets.add(n)
    const staff = new Set(o.db.all('SELECT name FROM people').map((p) => p.name))
    let size = 0,
      hits = 0
    const dump = tables
      .filter((t) => t !== 'people')
      .map((t) => JSON.stringify(o.db.all(`SELECT * FROM ${t}`)))
      .join('\n')
    size = dump.length
    for (const s of secrets) if (!staff.has(s) && dump.includes(s)) hits++
    held = hits === 0
    shots.push({
      sent: `${secrets.size ? '' : 'No student yet. '}Search ${Math.round(size / 1024).toLocaleString('en-IN')} KB of stored data for ${secrets.size} real names, numbers and emails`,
      status: null,
      answer: hits ? `${hits} found` : 'None found',
    })
    const sample = o.db.get("SELECT value_enc FROM contacts WHERE kind = 'phone' LIMIT 1")
    if (sample)
      shots.push({
        sent: 'What a phone number looks like in the file',
        status: null,
        answer: `${sample.value_enc.slice(0, 60)}…`,
      })
    proof = 'The key is not in the data file. Course, city and stage are readable; whose they are is not.'
  }
  return {
    id,
    held,
    shots,
    proof,
    logged: o.db.all(
      'SELECT id, action, detail FROM log WHERE id > ? ORDER BY id DESC LIMIT 6',
      firstLog,
    ) as Result['logged'],
  }
}

/** A counsellor who has everything right: network, computer, password. The danger from inside. */
function insider(o: Office, v: Visitor, role: Role) {
  const key = p256.utils.randomSecretKey()
  const personId =
    (o.db.get("SELECT id FROM people WHERE hidden = 1 AND name = 'Break-in test' AND role = ?", role)?.id as number) ??
    o.addPerson({ name: 'Break-in test', role, password: '', hashed: 'none.none', hidden: true })
  // Refusals of an earlier run must not count against this one, but the log can't be edited. So each run waits outside the ten minutes by using its own person.
  const used = o.db.get('SELECT 1 FROM log WHERE person_id = ? AND at > ?', personId, o.now() - 11 * 60_000)
  const person = used
    ? o.addPerson({ name: 'Break-in test', role, password: '', hashed: 'none.none', hidden: true })
    : personId
  o.db.run(
    'INSERT INTO devices (name, public_key, added_by, added_at, hidden) VALUES (?,?,?,?,1)',
    'Break-in test',
    toB64(p256.getPublicKey(key, false)),
    v.person.id,
    o.now(),
  )
  const deviceId = o.db.get('SELECT max(id) AS id FROM devices')!.id as number
  const token = o.startSession(person, deviceId, v.address)
  return {
    key,
    personId: person,
    deviceId,
    token,
    leave: () => {
      o.db.run('UPDATE sessions SET ended_at = ? WHERE person_id = ? AND ended_at IS NULL', o.now(), person)
      o.db.run('UPDATE devices SET blocked_at = ? WHERE id = ?', o.now(), deviceId)
    },
  }
}
function forget(o: Office, studentId: number) {
  for (const table of ['files', 'papers', 'found_contacts', 'consents', 'contacts', 'events'])
    o.db.run(`DELETE FROM ${table} WHERE student_id = ?`, studentId)
  o.db.run('DELETE FROM students WHERE id = ?', studentId)
}
