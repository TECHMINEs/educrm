import test from 'node:test'
import assert from 'node:assert/strict'
import { Computer, makeOffice } from './helpers.ts'
import { minute } from '../core/office.ts'
import { attacks } from '../core/attacks.ts'

async function office(settings: { practice?: boolean } = {}) {
  const w = makeOffice(settings)
  w.db.run("INSERT INTO teams (id, name) VALUES (1, 'One'), (2, 'Two')")
  const add = (name: string, role: 'counsellor' | 'lead' | 'manager', team: number | null) =>
    w.office.addPerson({ name, role, team_id: team, password: 'correct horse', courses: ['BBA'] })
  const ids = {
    manager: add('Meera', 'manager', null),
    lead: add('Rohit', 'lead', 1),
    asha: add('Asha', 'counsellor', 1),
    divya: add('Divya', 'counsellor', 2),
  }
  const desk = async (person: number) => {
    const c = new Computer(w).register(`Counter ${person}`)
    assert.equal((await c.ask('POST', '/api/login', { person, password: 'correct horse' })).status, 200)
    return c
  }
  const student = (owner: number, phone: string, name = 'Riya Sharma') => {
    const r = w.office.receive({
      channel: 'whatsapp',
      kind: 'message',
      from: { phone },
      text: 'fees kitni hai',
      about: { name, course: 'BBA' },
    })
    w.office.assign(r.studentId, owner, 'test', w.clock.at, null)
    return r.studentId
  }
  return { ...w, ids, desk, student }
}

test('gate 1: only the office network', async () => {
  const w = await office(),
    c = await w.desk(w.ids.asha)
  assert.equal((await c.ask('GET', '/api/queue')).status, 200)
  for (const address of ['103.21.58.14', '192.168.2.20', '10.0.0.5', '::1', 'not an address'])
    assert.equal((await c.ask('GET', '/api/queue', undefined, { address })).data.code, 'network', address)
  assert.equal((await c.ask('GET', '/api/queue', undefined, { address: '::ffff:192.168.1.77' })).status, 200)
})
test('gate 2: only registered computers, each request signed, used once, in time and unchanged', async () => {
  const w = await office(),
    c = await w.desk(w.ids.asha)
  assert.equal((await c.ask('GET', '/api/queue', undefined, { headers: {} })).data.code, 'device')
  const thief = new Computer(w)
  thief.id = c.id
  thief.session = c.session
  assert.equal((await thief.ask('GET', '/api/queue')).data.code, 'signature')
  const h = c.headers('GET', '/api/queue')
  assert.equal((await c.ask('GET', '/api/board', undefined, { headers: h })).data.code, 'signature')
  assert.equal((await c.ask('GET', '/api/queue', undefined, { headers: h })).status, 200)
  assert.equal((await c.ask('GET', '/api/queue', undefined, { headers: h })).data.code, 'repeat')
  const old = c.headers('GET', '/api/queue')
  w.clock.at += 2 * minute
  assert.equal((await c.ask('GET', '/api/queue', undefined, { headers: old })).data.code, 'late')
  const signed = c.headers('POST', '/api/students', '{"name":"A"}')
  assert.equal((await c.ask('POST', '/api/students', { name: 'B' }, { headers: signed })).data.code, 'signature')
})
test('gate 3: a sign-in belongs to one computer, ends after a pause, and guesses are limited', async () => {
  const w = await office(),
    a = await w.desk(w.ids.asha),
    b = await w.desk(w.ids.divya)
  assert.equal((await b.ask('GET', '/api/me', undefined, { session: a.session })).data.code, 'session')
  w.clock.at += 11 * minute
  assert.equal((await a.ask('GET', '/api/me')).data.code, 'idle')
  for (let i = 0; i < 5; i++)
    assert.equal((await a.ask('POST', '/api/login', { person: w.ids.lead, password: 'guess' })).status, 401)
  assert.equal((await a.ask('POST', '/api/login', { person: w.ids.lead, password: 'correct horse' })).status, 429)
})
test('gate 4: roles', async () => {
  const w = await office(),
    a = await w.desk(w.ids.asha),
    l = await w.desk(w.ids.lead)
  for (const p of ['/api/team', '/api/results', '/api/security', '/api/log', '/api/privacy'])
    assert.equal((await a.ask('GET', p)).data.code, 'role', p)
  assert.equal((await l.ask('GET', '/api/team')).status, 200)
  assert.equal((await l.ask('GET', '/api/log')).data.code, 'role')
})
test('gate 5: own students only, with the same answer for a student that does not exist', async () => {
  const w = await office(),
    a = await w.desk(w.ids.asha),
    other = w.student(w.ids.divya, '9810000001'),
    mine = w.student(w.ids.asha, '9810000002')
  assert.equal((await a.ask('GET', `/api/students/${mine}`)).status, 200)
  const x = await a.ask('GET', `/api/students/${other}`),
    y = await a.ask('GET', '/api/students/99999')
  assert.equal(x.status, 404)
  assert.equal(x.raw, y.raw)
  // Ten refusals in ten minutes sign a person out, so the clock moves on between them.
  const acts = 'send call note stage next compare newcontact permit parentcheck movemessage privacy'.split(' ')
  for (const act of acts) {
    w.clock.at += 2 * minute
    assert.notEqual(
      (
        await a.ask('POST', `/api/students/${other}/${act}`, {
          text: 'x',
          channel: 'whatsapp',
          stage: 'Offer',
          kind: 'copy',
          contact: 1,
          reason: 'because',
        })
      ).status,
      200,
      act,
    )
  }
  assert.equal((await a.ask('GET', '/api/me')).status, 200)
})
test('every way in without a sign-in is closed, except those that name nobody', async () => {
  const w = await office(),
    c = new Computer(w).register()
  for (const r of w.app.routes.filter(
    (r) =>
      r.path.startsWith('/api/') &&
      !['/api/hello', '/api/register', '/api/setup', '/api/people', '/api/login', '/api/*'].includes(r.path),
  )) {
    const path = r.path.replace(':id', '1001')
    assert.equal((await c.ask(r.method, path, r.method === 'GET' ? undefined : {})).status, 401, `${r.method} ${path}`)
    assert.equal(
      (await c.ask(r.method, path, r.method === 'GET' ? undefined : {}, { headers: {} })).status,
      403,
      `${r.method} ${path} unsigned`,
    )
  }
})
test('an hour has a limit of opened students, and every open is logged', async () => {
  const w = await office(),
    a = await w.desk(w.ids.asha)
  const ids = Array.from({ length: 61 }, (_, i) => w.student(w.ids.asha, `98100${String(10000 + i)}`))
  for (const id of ids.slice(0, 60)) assert.equal((await a.ask('GET', `/api/students/${id}`)).status, 200)
  assert.equal((await a.ask('GET', `/api/students/${ids[60]}`)).status, 429)
  assert.equal((await a.ask('GET', `/api/students/${ids[0]}`)).status, 200)
  // The first one was opened twice, so it stands there twice.
  assert.equal(w.db.get("SELECT count(*) AS n FROM log WHERE action = 'opened student'")!.n, 61)
  assert.equal(w.db.get("SELECT count(*) AS n FROM log WHERE action = 'alarm'")!.n, 1)
})
test('a computer code works once, for ten minutes, and a blocked computer is out at once', async () => {
  const w = await office(),
    a = await w.desk(w.ids.asha),
    m = await w.desk(w.ids.manager)
  const c = new Computer(w)
  c.register('Counter 9')
  assert.throws(() => {
    const late = w.office.makeDeviceCode('Late', null)
    w.clock.at += 11 * minute
    w.office.register('192.168.1.9', late, 'x', 'y')
  })
  w.clock.at -= 11 * minute
  assert.equal((await m.ask('POST', `/api/devices/${a.id}/block`, { blocked: true })).status, 200)
  assert.equal((await a.ask('GET', '/api/queue')).data.code, 'device')
})
test('all twelve break-ins are held, and leave nothing behind but the log', async () => {
  const w = await office({ practice: true }),
    m = await w.desk(w.ids.manager)
  for (let i = 0; i < 14; i++) w.student(w.ids.divya, `98200${String(10000 + i)}`, `Person Number${i}`)
  const before = w.db.get('SELECT count(*) AS n FROM students')!.n
  for (const attack of [...attacks, attacks[5]!]) {
    const headers = m.headers('GET', '/api/me')
    await m.ask('GET', '/api/me', undefined, { headers })
    const r = await m.ask('POST', `/api/attacks/${attack.id}`, { captured: { path: '/api/me', headers } })
    assert.equal(r.status, 200, r.raw)
    assert.ok(r.data.held, `${attack.id}: ${r.raw}`)
  }
  assert.equal(w.db.get('SELECT count(*) AS n FROM students')!.n, before)
  assert.ok(w.office.log.check().ok)
})
test('the break-in room also works in an empty office', async () => {
  const w = await office({ practice: true }),
    m = await w.desk(w.ids.manager)
  for (const id of ['other', 'export', 'number', 'poach', 'manager', 'log', 'file']) {
    const r = await m.ask('POST', `/api/attacks/${id}`, {})
    assert.ok(r.data.held, `${id}: ${r.raw}`)
  }
})
test('a real office has no break-in room: the simulated attacks belong to training', async () => {
  const w = await office(),
    m = await w.desk(w.ids.manager),
    before = w.db.get('SELECT count(*) AS n FROM students')!.n
  assert.equal((await m.ask('GET', '/api/attacks')).status, 404)
  for (const attack of attacks) assert.equal((await m.ask('POST', `/api/attacks/${attack.id}`, {})).status, 404)
  assert.equal(w.db.get('SELECT count(*) AS n FROM students')!.n, before)
})
test('a flood of refused requests does not fill the log, and turning pages has a limit', async () => {
  const w = await office(),
    c = await w.desk(w.ids.manager)
  for (let i = 0; i < 60; i++) await c.ask('GET', '/api/queue', undefined, { address: '103.21.58.14' })
  assert.equal(w.db.get("SELECT count(*) AS n FROM log WHERE action = 'refused'")!.n, 30)
  for (let i = 1; i <= 40; i++) assert.equal((await c.ask('GET', `/api/students?page=${i}`)).status, 200)
  assert.equal((await c.ask('GET', '/api/students?page=41')).status, 429)
})
