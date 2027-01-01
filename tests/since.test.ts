import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { random } from '../core/crypto.ts'
import { askPrivacy, finishPrivacy } from '../core/law.ts'
import { blockDevice, removePerson } from '../core/manage.ts'
import { Office, day, minute, type Visitor } from '../core/office.ts'
import { applicationsOf, mayShare, saveOffer, stopSharing, wish } from '../core/offers.ts'
import { catchUp, decisions } from '../core/since.ts'
import { backUp, keepSince, readSince, restore } from '../server/backup.ts'
import { officeKey } from '../server/keys.ts'
import { openDb } from '../server/sqlite.ts'
import { Computer, makeOffice } from './helpers.ts'

/** A disk breaks in the afternoon. The copy is from the morning, and in between people said no. */
function office(folder: string, key = random(32)) {
  const clock = { at: Date.UTC(2026, 11, 26, 6, 30) },
    at = (file: string) => new Office({ db: openDb(join(folder, file)), key, now: () => clock.at }),
    o = at('a.db'),
    person = (name: string, role: 'manager' | 'counsellor') =>
      o.person(o.addPerson({ name, role, password: 'correct horse', capacity: 50 }))!,
    v: Visitor = { person: person('Meera', 'manager'), deviceId: 1, address: 'x', sessionPrint: '' }
  const hear = (n: number, text: string, more: object = {}) => {
    clock.at += minute
    return o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: String(9300100000 + n) },
      text,
      about: { name: `Student ${n}`, course: 'BBA', under18: false, allowed: ['whatsapp', 'call'], ...more },
    }).studentId
  }
  return { o, clock, at, v, hear, person, key }
}
const reach = (o: Office, id: number, channel = 'whatsapp') => o.facts(id).ways.find((w) => w.channel === channel)!.ok

test('what was refused, deleted or blocked after the copy still holds when the copy is brought back', () => {
  const folder = mkdtempSync(join(tmpdir(), 'educrm-since-')),
    backups = join(folder, 'backups')
  try {
    const { o, at, v, hear, person, clock } = office(folder)
    const asha = person('Asha', 'counsellor'),
      kabir = person('Kabir', 'counsellor'),
      [stops, deleted, changes, calm] = [1, 2, 3, 4].map((n) => hear(n, 'What is the fee?')) as [
        number,
        number,
        number,
        number,
      ]
    for (const name of ['Counter 1', 'Counter 2'])
      o.db.run('INSERT INTO devices (name, public_key, added_at) VALUES (?,?,?)', name, `key of ${name}`, clock.at)
    backUp(o.db as ReturnType<typeof openDb>, o.keys.backup, backups, '2026-12-26')

    hear(1, 'STOP')
    askPrivacy(o, v, deleted, 'delete')
    finishPrivacy(o, v, o.db.get('SELECT id FROM privacy_requests')!.id)
    hear(3, 'STOP')
    // They changed their mind, so in the end it is a yes.
    o.permit(v, changes, 'whatsapp', 'phone')
    blockDevice(o, { ...v, deviceId: 99 }, 2, true)
    removePerson(o, v, asha.id)
    hear(9, 'STOP')
    keepSince(decisions(o), o.keys.backup, backups)

    restore(join(backups, 'educrm-2026-12-26.locked'), o.keys.backup, join(folder, 'b.db'))
    const b = at('b.db')
    assert.ok(reach(b, stops) && !b.db.get('SELECT erased_at FROM students WHERE id = ?', deleted)!.erased_at)
    const caught = catchUp(b, readSince(o.keys.backup, backups))
    b.restored('educrm-2026-12-26.locked', caught)

    assert.equal(reach(b, stops), false)
    assert.equal(reach(b, stops, 'call'), reach(o, stops, 'call'))
    assert.equal(b.name(b.db.get('SELECT * FROM students WHERE id = ?', deleted)), 'Deleted')
    assert.equal(reach(b, changes), true)
    assert.equal(reach(b, calm), true)
    assert.ok(b.db.get('SELECT blocked_at FROM devices WHERE id = 2')!.blocked_at)
    assert.equal(b.db.get('SELECT blocked_at FROM devices WHERE id = 1')!.blocked_at, null)
    assert.equal(b.db.get('SELECT count(*) AS n FROM students WHERE owner_id = ?', asha.id)!.n, 0)
    assert.ok((b.db.get('SELECT count(*) AS n FROM students WHERE owner_id = ?', kabir.id)!.n as number) > 0)
    assert.deepEqual([caught.deletions, caught.computers, caught.people], [1, 1, 1])
    // Somebody who came after the copy isn't in it. The manager hears of it instead of a nice zero.
    assert.ok(caught.unknown >= 1 && caught.students === 1 && caught.events > 0)
    // Doing it once more changes nothing, and the pause outlives a restart.
    assert.deepEqual(
      (({ stops, deletions, computers, people }) => [stops, deletions, computers, people])(
        catchUp(b, readSince(o.keys.backup, backups)),
      ),
      [0, 0, 0, 0],
    )
    assert.equal(at('b.db').paused!.caught!.deletions, 1)
    assert.ok(b.log.check().ok)
  } finally {
    rmSync(folder, { recursive: true })
  }
})

test('the file with the decisions names nobody, opens only with the office key, and is written only when something changed', () => {
  const folder = mkdtempSync(join(tmpdir(), 'educrm-since-'))
  try {
    const { o, hear, clock } = office(folder),
      write = (before = '') =>
        keepSince(decisions(o), o.keys.backup, join(folder, 'backups'), join(folder, 'other'), before)
    hear(1, 'What is the fee?')
    hear(1, 'STOP')
    const plain = JSON.stringify(decisions(o))
    for (const secret of ['Student 1', '9300100001', 'fee', 'Meera']) assert.ok(!plain.includes(secret), secret)
    const mark = write()
    assert.deepEqual(readdirSync(join(folder, 'backups')), ['educrm-since.locked'])
    // A drive that isn't there is not made up.
    assert.ok(!existsSync(join(folder, 'other')))
    assert.ok(
      !readFileSync(join(folder, 'backups', 'educrm-since.locked'))
        .toString('latin1')
        .includes('Wrote'),
    )
    assert.throws(() => readSince(random(32), join(folder, 'backups')))
    assert.equal(readSince(o.keys.backup, join(folder, 'nowhere')), null)
    clock.at += 1000
    assert.equal(write(mark), mark)
    hear(2, 'STOP')
    assert.notEqual(write(mark), mark)
    // After two weeks no copy is old enough to need it.
    clock.at += 16 * day
    assert.deepEqual(decisions(o).no, [])
  } finally {
    rmSync(folder, { recursive: true })
  }
})

test('from the window of the server: the restore enters them again, and says so when it knows nothing', () => {
  const folder = mkdtempSync(join(tmpdir(), 'educrm-since-')),
    keyPath = join(folder, 'one.key'),
    run = (data: string, ...args: string[]) =>
      spawnSync(process.execPath, ['server/main.ts', ...args], {
        env: { ...process.env, EDUCRM_DATA: join(folder, data), EDUCRM_KEY: keyPath },
        encoding: 'utf8',
      })
  try {
    assert.equal(run('first', '--practice', '--seed-only', '--students', '3').status, 0)
    const o = new Office({ db: openDb(join(folder, 'first', 'educrm.db')), key: officeKey(keyPath).key }),
      one = o.db.get("SELECT student_id AS id FROM consents WHERE channel = 'whatsapp' AND allowed = 1")!.id as number,
      copy = join(folder, 'copies', 'educrm-2026-12-26.locked')
    backUp(o.db as ReturnType<typeof openDb>, o.keys.backup, join(folder, 'copies'), '2026-12-26')
    const alone = run('second', '--restore', copy)
    assert.equal(alone.status, 0, alone.stderr)
    assert.match(alone.stdout, /no file with later decisions/)
    o.db.run("UPDATE consents SET allowed = 0, at = ? WHERE student_id = ? AND channel = 'whatsapp'", o.now(), one)
    keepSince(decisions(o), o.keys.backup, join(folder, 'copies'))
    const back = run('third', '--restore', copy)
    assert.equal(back.status, 0, back.stderr)
    assert.match(back.stdout, /Entered again from the decisions noted until .*: \d+ refusals?/)
    const b = new Office({ db: openDb(join(folder, 'third', 'educrm.db')), key: officeKey(keyPath).key })
    assert.equal(b.facts(one).ways.find((w) => w.channel === 'whatsapp')!.ok, false)
    assert.ok(b.paused!.caught!.knownTo)
    // A folder that is in use is never written over, and a wrong key changes nothing. Both say so in a sentence.
    const twice = run('third', '--restore', copy)
    assert.equal(twice.status, 1)
    assert.match(twice.stderr, /There is an office in this folder already\.\s+Nothing was changed/)
    writeFileSync(join(folder, 'other.key'), Buffer.alloc(32, 7).toString('base64url'))
    const wrong = spawnSync(process.execPath, ['server/main.ts', '--restore', copy], {
      env: { ...process.env, EDUCRM_DATA: join(folder, 'fourth'), EDUCRM_KEY: join(folder, 'other.key') },
      encoding: 'utf8',
    })
    assert.equal(wrong.status, 1)
    assert.match(wrong.stderr, /can’t be opened\. Is it the key of this office/)
    assert.doesNotMatch(wrong.stderr, /\bat \S+:\d+/)
    assert.ok(!existsSync(join(folder, 'fourth', 'educrm.db')))
  } finally {
    rmSync(folder, { recursive: true })
  }
})

test('the computer on which an office came back can be registered, and only until a manager lets messages go', () => {
  const folder = mkdtempSync(join(tmpdir(), 'educrm-since-'))
  try {
    const { o, v } = office(folder)
    assert.equal(o.firstComputer(), "Manager's computer")
    o.db.run("INSERT INTO devices (name, public_key, added_at) VALUES ('Counter 1', 'one', 1)")
    // Somebody can sign in at Counter 1 and make a code, so the server's window shows none.
    assert.equal(o.firstComputer(), '')
    // On a new computer nobody may reach Counter 1. Without this the office would be back, and closed to everybody.
    o.restored('educrm-2026-12-26.locked')
    assert.equal(o.firstComputer(), 'New office computer')
    o.resume(v)
    assert.equal(o.firstComputer(), '')
    assert.equal(makeOffice().office.firstComputer(), 'Server')
  } finally {
    rmSync(folder, { recursive: true })
  }
})
test('a yes for a university that was taken back after the copy is taken back again', () => {
  const folder = mkdtempSync(join(tmpdir(), 'educrm-since-')),
    backups = join(folder, 'backups')
  try {
    const { o, at, v, hear, person, clock } = office(folder)
    person('Asha', 'counsellor')
    o.settings.universities = true
    o.keepSettings()
    const id = hear(1, 'What is the fee?'),
      offer = saveOffer(o, v, {
        university: 'Kaveri College',
        course: 'BCA',
        mode: 'campus',
        validUntil: '2027-05-31',
        source: 'Letter',
      }),
      a = wish(o, v, id, offer)
    mayShare(o, v, id, a, { what: ['name'], how: 'desk', until: '2027-05-31' })
    backUp(o.db as ReturnType<typeof openDb>, o.keys.backup, backups, '2026-12-26')
    clock.at += minute
    stopSharing(o, v, id, a)
    keepSince(decisions(o), o.keys.backup, backups)
    restore(join(backups, 'educrm-2026-12-26.locked'), o.keys.backup, join(folder, 'b.db'))
    const b = at('b.db')
    assert.equal(applicationsOf(b, v, id)[0]!.share!.stands, true)
    catchUp(b, readSince(o.keys.backup, backups))
    assert.equal(applicationsOf(b, v, id)[0]!.share!.stands, false)
  } finally {
    rmSync(folder, { recursive: true })
  }
})

test('a full disk: what doesn’t fit is said, nothing is done by halves, and afterwards the work goes on', async () => {
  const w = makeOffice(),
    o = w.office,
    sent: number[] = []
  o.addPerson({ name: 'Asha', role: 'counsellor', password: 'correct horse', capacity: 500 })
  o.deliver = (_, event) => sent.push(event)
  const c = new Computer(w).register()
  assert.equal((await c.ask('POST', '/api/login', { person: 1, password: 'correct horse' })).status, 200)
  const id = o.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone: '9300100001' },
      text: 'What is the fee?',
      about: { name: 'Ira', course: 'BBA', under18: false, allowed: ['whatsapp'] },
    }).studentId,
    count = () =>
      ['events', 'outbox', 'questions', 'log'].map((t) => o.db.get(`SELECT count(*) AS n FROM ${t}`)!.n as number),
    pages = o.db.get('SELECT * FROM pragma_page_count')!.page_count as number,
    errors = console.error
  o.db.get(`PRAGMA max_page_count = ${pages}`)
  console.error = () => {}
  try {
    // Until the last free corner of the last page is used up.
    let r = { status: 200, data: null as { message?: string } | null },
      before = count(),
      n = 0
    while (r.status === 200 && n++ < 400) {
      before = count()
      w.clock.at += 1000
      r = await c.ask('POST', `/api/students/${id}/send`, {
        channel: 'whatsapp',
        text: `Answer ${n} ${'x'.repeat(600)}`,
      })
    }
    assert.equal(r.status, 500)
    assert.match(r.data!.message!, /Nothing was changed/)
    const after = count()
    assert.deepEqual(after.slice(0, 3), before.slice(0, 3))
    assert.equal(sent.length, 0)
    o.db.get('PRAGMA max_page_count = 1000000')
    w.clock.at += 1000
    assert.equal(
      (await c.ask('POST', `/api/students/${id}/send`, { channel: 'whatsapp', text: 'Now it fits.' })).status,
      200,
    )
    assert.ok(o.log.check().ok)
  } finally {
    console.error = errors
  }
})
