import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { join } from 'node:path'
import { p256 } from '@noble/curves/nist.js'
import { bytes, random, toB64, toSign } from '../core/crypto.ts'
import { Office } from '../core/office.ts'
import { seed } from '../core/seed.ts'
import { officeKey } from '../server/keys.ts'
import { openDb } from '../server/sqlite.ts'

/**
 * How many counsellors does one computer carry? Real signed requests over HTTP, at the pace of people at work:
 * each asks for news every 3 seconds, and opens a student, answers and reloads the list every 45 seconds.
 *   npm run load -- 100 40        100 counsellors for 40 seconds
 */
const [seats = 100, seconds = 40] = process.argv.slice(2).map(Number)
const folder = mkdtempSync(join(tmpdir(), 'educrm-load-')),
  port = 4699
const { key } = officeKey(join(folder, 'load.key')),
  db = openDb(join(folder, 'educrm.db')),
  clock = { at: Date.now() }
const office = new Office({ db, key, now: () => clock.at || Date.now(), settings: { practice: true } })
seed(office, clock, seats * 30)
clock.at = 0
const extra: number[] = db.all("SELECT id FROM people WHERE role = 'counsellor'").map((p) => p.id)
while (extra.length < seats)
  extra.push(
    office.addPerson({
      name: `Counsellor ${extra.length}`,
      role: 'counsellor',
      team_id: 1 + (extra.length % 3),
      password: '',
      hashed: 'none.none',
    }),
  )
db.all('SELECT id FROM students ORDER BY id').forEach((s, i) => {
  const id = extra[i % seats]!
  db.run(
    'UPDATE students SET owner_id = ?, team_id = (SELECT team_id FROM people WHERE id = ?) WHERE id = ?',
    id,
    id,
    s.id,
  )
})
const desks = extra.slice(0, seats).map((person) => {
  const secret = p256.utils.randomSecretKey(),
    code = office.makeDeviceCode(`Desk ${person}`, null)
  const d = office.register(
    '127.0.0.1',
    code,
    toB64(p256.getPublicKey(secret, false)),
    toB64(p256.sign(bytes(`register\n${code}`), secret, { prehash: true })),
  )
  return {
    id: d.id,
    secret,
    cookie: `educrm=${office.startSession(person, d.id, '127.0.0.1')}`,
    students: db
      .all('SELECT id FROM students WHERE owner_id = ? AND under18 = 0 LIMIT 40', person)
      .map((s) => s.id as number),
  }
})
const counts = {
  students: db.get('SELECT count(*) AS n FROM students')!.n,
  events: db.get('SELECT count(*) AS n FROM events')!.n,
  log: db.get('SELECT count(*) AS n FROM log')!.n,
}
db.close()

const server = spawn(process.execPath, ['server/main.ts', '--practice'], {
  env: { ...process.env, EDUCRM_DATA: folder, EDUCRM_KEY: join(folder, 'load.key'), PORT: String(port) },
  stdio: ['ignore', 'pipe', 'inherit'],
})
await new Promise((r) => server.stdout.once('data', r))
const cpu = () => {
  // macOS writes 12:34.56, Linux 01:12:34 or 2-01:12:34.
  const [clock = '0', days = '0'] = execFileSync('ps', ['-o', 'time=', '-p', String(server.pid)])
    .toString()
    .trim()
    .split('-')
    .reverse()
  return Number(days) * 86400 + clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0)
}
const times: Record<string, number[]> = { news: [], list: [], open: [], send: [] }
/** What a rule refuses, such as writing to somebody who didn't agree or into a closed file, is right and no failure. It is counted apart. */
let failed = 0,
  refused = 0,
  accepted = 0
async function ask(d: (typeof desks)[number], kind: string, method: string, path: string, data?: object) {
  const body = data ? JSON.stringify(data) : '',
    time = String(Date.now()),
    once = toB64(random(12))
  const sign = toB64(p256.sign(bytes(toSign({ method, path, time, once, body })), d.secret, { prehash: true })),
    t = performance.now()
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: { cookie: d.cookie, 'x-device': String(d.id), 'x-time': time, 'x-once': once, 'x-signature': sign },
    ...(body ? { body } : {}),
  })
  const answer = await res.text()
  times[kind]!.push(performance.now() - t)
  if (kind === 'send' && res.ok) accepted++
  else if (kind === 'send' && (res.status === 403 || answer.includes('"closedfile"'))) refused++
  else if (!res.ok) {
    failed++
    if (failed <= 3) console.error(kind, res.status, answer.slice(0, 200))
  }
}
const end = Date.now() + seconds * 1000,
  wait = (ms: number) => new Promise((r) => setTimeout(r, ms)),
  before = cpu()
await Promise.all(
  desks.map(async (d, i) => {
    await wait((i / seats) * 3000)
    let n = 0,
      work = Date.now() + Math.random() * 45_000
    while (Date.now() < end) {
      await ask(d, 'news', 'GET', '/api/pulse')
      if (Date.now() > work && d.students.length) {
        work += 45_000
        const s = d.students[n++ % d.students.length]!
        await ask(d, 'open', 'GET', `/api/students/${s}`)
        await ask(d, 'send', 'POST', `/api/students/${s}/send`, {
          channel: 'whatsapp',
          text: 'Yes, we are open on Saturday from 10 to 5.',
        })
        await ask(d, 'list', 'GET', '/api/queue')
      }
      await wait(3000)
    }
  }),
)
const used = cpu() - before
const at = (list: number[], p: number) => {
  const s = [...list].sort((a, b) => a - b)
  return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]! * 10) / 10 : null
}
const total = Object.values(times).reduce((a, b) => a + b.length, 0)
console.log(
  JSON.stringify(
    {
      computer: cpus()[0]!.model,
      seats,
      seconds,
      ...counts,
      requests: total,
      'messages accepted': accepted,
      'messages refused by a rule': refused,
      failed,
      'ms, half of the answers': Object.fromEntries(Object.entries(times).map(([k, v]) => [k, at(v, 0.5)])),
      'ms, 99 of 100': Object.fromEntries(Object.entries(times).map(([k, v]) => [k, at(v, 0.99)])),
      'share of one core': `${Math.round((used / seconds) * 1000) / 10}%`,
      'memory MB': Math.round(Number(execFileSync('ps', ['-o', 'rss=', '-p', String(server.pid)])) / 1024),
      'data file MB': Math.round(statSync(join(folder, 'educrm.db')).size / 1e5) / 10,
    },
    null,
    1,
  ),
)
server.kill()
await new Promise((r) => server.once('exit', r))
rmSync(folder, { recursive: true })
