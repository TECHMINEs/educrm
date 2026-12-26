import test from 'node:test'
import assert from 'node:assert/strict'
import { letterbox, MemoryBox } from '../letterbox/app.ts'
import { letterKeys } from '../server/keys.ts'
import { Post } from '../server/post.ts'
import { hmacHex, random } from '../core/crypto.ts'
import { newPair, seal, unseal } from '../core/seal.ts'
import { writers, type Config } from '../core/channels/index.ts'
import { makeOffice } from './helpers.ts'

function world() {
  const w = makeOffice({ practice: true }),
    box = new MemoryBox(),
    keys = letterKeys(random(32)),
    bindings = { box, officeKey: keys.openPublic, officeSign: keys.signPublic, verifyToken: 'verify-me' }
  w.db.run("INSERT INTO teams (id, name) VALUES (1, 'One')")
  w.office.addPerson({ name: 'Asha', role: 'counsellor', team_id: 1, password: 'x' })
  const config: Config = {
    whatsapp: { token: 't', phoneId: '77', appSecret: 'meta-secret', template: 'follow_up', language: 'en' },
    exotel: {
      sid: 's',
      key: 'k',
      token: 't',
      host: 'api.in.exotel.com',
      callerId: '08047100100',
      secret: 'exo',
      desks: { 'desk-1': '09811111111' },
      callback: 'https://x',
    },
    leads: { secret: 'lead-secret' },
    sms: { authKey: 'a', template: 't1', secret: 'sms-secret' },
    email: { host: 'h', port: 465, user: 'u', password: 'p', from: 'f', secret: 'mail-secret' },
  }
  const real = globalThis.fetch
  globalThis.fetch = ((url: string, init: RequestInit) =>
    letterbox.fetch(new Request(url, init), bindings)) as typeof fetch
  return {
    ...w,
    box,
    keys,
    config,
    post: new Post(w.office, config, 'https://letters.example', keys, true),
    ask: (path: string, init?: RequestInit) =>
      letterbox.fetch(new Request(`https://letters.example${path}`, init), bindings),
    end: () => {
      globalThis.fetch = real
    },
  }
}
const meta = (text: string, id = 'wamid.A') =>
  JSON.stringify({
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: '919810012345', profile: { name: 'Riya Sharma' } }],
              messages: [{ from: '919810012345', id, timestamp: '1798266000', type: 'text', text: { body: text } }],
            },
          },
        ],
      },
    ],
  })

test('every provider comes through the letterbox to one student; the letterbox keeps nothing it can read', async () => {
  const w = world()
  try {
    const raw = meta('Fees kitni hai? secret words')
    await w.ask('/in/whatsapp', {
      method: 'POST',
      body: raw,
      headers: { 'x-hub-signature-256': `sha256=${hmacHex('meta-secret', raw)}` },
    })
    await w.ask('/in/exotel/exo?CallSid=c1&CallFrom=09810012345&Direction=incoming&DialCallDuration=62')
    await w.ask('/in/sms/sms-secret', {
      method: 'POST',
      body: JSON.stringify({ mobile: '919810012345', message: 'hostel?', requestId: 's1' }),
    })
    const chat = newPair()
    await w.ask('/web', {
      method: 'POST',
      body: JSON.stringify(
        seal(w.keys.openPublic, {
          provider: 'web',
          headers: {},
          raw: JSON.stringify({
            form: true,
            chat: `abc.${chat.publicKey}`,
            phone: '98100 12345',
            email: 'riya@example.com',
            name: 'Riya Sharma',
            course: 'BBA',
            allowed: ['whatsapp', 'webchat'],
            text: 'Tell me more',
          }),
        }),
      ),
    })
    await w.ask('/in/email/mail-secret', {
      method: 'POST',
      body: JSON.stringify({
        from: 'Riya <riya@example.com>',
        subject: 'Documents',
        text: 'Which ones?\nOn Monday someone wrote:\n> old',
        id: 'm1',
      }),
    })
    const kept = JSON.stringify([...w.box.kept])
    // Longer words only: four letters like "riya" can come up in locked text by chance.
    assert.doesNotMatch(kept, /secret words|9810012345|riya@example|Riya Sharma|Tell me more/i)
    assert.equal(await w.post.collect(), 5)
    assert.equal(await w.post.collect(), 0)
    // Only what everybody may read is left: the college's name, its courses, and whom to ask about data.
    assert.deepEqual([...w.box.kept.keys()], ['about'])
    assert.deepEqual(Object.keys(JSON.parse(w.box.kept.get('about')!)), ['college', 'courses', 'contact'])
    assert.equal(w.db.get('SELECT count(*) AS n FROM students')!.n, 1)
    assert.deepEqual(
      w.db.all("SELECT channel FROM events WHERE direction = 'in' ORDER BY id").map((e) => e.channel),
      ['whatsapp', 'call', 'sms', 'webchat', 'email'],
    )
    // The answer to a web chat can be opened only by that browser.
    const v = { person: w.office.person(1)!, deviceId: 1, address: 'x', sessionPrint: '' },
      id = w.db.get('SELECT id FROM students')!.id
    // Her number was typed into a form, so this chat has to be checked before anyone answers it.
    assert.throws(() => w.office.send(v, id, 'webchat', 'Hello Riya'), /Check first/)
    w.office.checkContact(v, id, w.office.open(v, id).contacts.find((c) => c.kind === 'chat')!.id, true)
    w.office.send(v, id, 'webchat', 'Hello Riya')
    // Locking takes a moment longer on a busy computer.
    let letters: any[] = []
    for (let i = 0; i < 100 && !letters.length; i++) {
      await new Promise((r) => setTimeout(r, 20))
      letters = ((await (await w.ask('/chat/abc')).json()) as any).letters
    }
    assert.equal(unseal(chat.secret, letters[0].sealed).text, 'Hello Riya')
    assert.throws(() => unseal(newPair().secret, letters[0].sealed))
  } finally {
    w.end()
  }
})
test('forged messages are refused, logged, and do not block the rest; strangers cannot collect', async () => {
  const w = world()
  try {
    await w.ask('/in/whatsapp', { method: 'POST', body: meta('fake'), headers: { 'x-hub-signature-256': 'sha256=00' } })
    await w.ask('/in/sms/wrong', { method: 'POST', body: '{"mobile":"9810012345","message":"fake"}' })
    await w.ask('/web', { method: 'POST', body: JSON.stringify({ key: 'x', nonce: 'y', data: 'z' }) })
    const raw = meta('real', 'wamid.B')
    await w.ask('/in/whatsapp', {
      method: 'POST',
      body: raw,
      headers: { 'x-hub-signature-256': `sha256=${hmacHex('meta-secret', raw)}` },
    })
    await w.post.collect()
    assert.equal(w.db.get("SELECT count(*) AS n FROM events WHERE direction = 'in'")!.n, 1)
    assert.equal(w.db.get("SELECT count(*) AS n FROM log WHERE action = 'refused'")!.n, 3)
    assert.equal((await w.ask('/collect', { method: 'POST', body: '{}' })).status, 403)
    assert.equal(await (await w.ask('/in/whatsapp?hub.verify_token=verify-me&hub.challenge=42')).text(), '42')
    assert.equal((await w.ask('/in/whatsapp?hub.verify_token=no&hub.challenge=42')).status, 403)
  } finally {
    w.end()
  }
})
test('what we send has the shape the providers ask for', () => {
  const { config, end } = world()
  end()
  const o = { channel: 'whatsapp', to: '+919810012345', text: 'Hi\nthere', ref: 'S-1' } as const
  assert.deepEqual(JSON.parse(writers.whatsapp!(o, config)!.body), {
    messaging_product: 'whatsapp',
    to: '919810012345',
    type: 'text',
    text: { body: 'Hi\nthere' },
  })
  assert.equal(
    JSON.parse(writers.whatsapp!({ ...o, late: true }, config)!.body).template.components[0].parameters[0].text,
    'Hi there',
  )
  const call = new URLSearchParams(writers.call!({ ...o, channel: 'call', desk: 'desk-1' }, config)!.body)
  assert.equal(call.get('From'), '09811111111')
  assert.equal(call.get('To'), '+919810012345')
  assert.equal(call.get('CallerId'), '08047100100')
})
test('leads come from portals, Google and Meta; without a yes nobody may write', async () => {
  const w = world()
  try {
    await w.ask('/in/leads/lead-secret', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Asif K',
        mobile: '9811122233',
        course: 'MBA',
        portal: 'Shiksha',
        consent: 'yes',
        id: 'L1',
      }),
    })
    await w.ask('/in/leads/lead-secret', {
      method: 'POST',
      body: JSON.stringify({
        lead_id: 'G1',
        user_column_data: [
          { column_id: 'FULL_NAME', string_value: 'Gita P' },
          { column_id: 'PHONE_NUMBER', string_value: '+919811122244' },
        ],
        source: 'Google ad',
      }),
    })
    await w.ask('/in/leads/guess', { method: 'POST', body: '{}' })
    await w.post.collect()
    const v = { person: w.office.person(1)!, deviceId: 1, address: 'x', sessionPrint: '' },
      [a, g] = w.db.all('SELECT id FROM students ORDER BY id').map((s) => w.office.open(v, s.id))
    assert.deepEqual(
      [a!.name, a!.source, a!.ways[0]!.ok, g!.name, g!.ways[0]!.ok],
      ['Asif K', 'Shiksha', true, 'Gita P', false],
    )
  } finally {
    w.end()
  }
})
test('the letterbox keeps no junk, answers broken input clearly, and counts a whole IPv6 range as one', async () => {
  const w = world(),
    web = async (body: string, from = '203.0.113.5') =>
      (await w.ask('/web', { method: 'POST', body, headers: { 'cf-connecting-ip': from } })).status
  try {
    assert.equal((await w.ask('/in/whatsapp', { method: 'POST', body: meta('unsigned') })).status, 403)
    assert.equal((await w.ask('/in/sms', { method: 'POST', body: '{}' })).status, 403)
    assert.equal((await w.ask('/in/unknown/x', { method: 'POST', body: '{}' })).status, 404)
    for (const body of ['', 'null', '[]', '7', '{"key":1}', 'not json', '{"key":{},"nonce":"a","data":"b"}'])
      assert.equal(await web(body), 400, body)
    assert.equal(await web('x'.repeat(70_000)), 413)
    const letter = JSON.stringify({ key: 'x', nonce: 'y', data: 'z' }),
      answers: number[] = []
    for (let i = 0; i < 32; i++) answers.push(await web(letter, `2001:db8:1:2:${i.toString(16)}::1`))
    assert.deepEqual([answers[29], answers[30]], [200, 429])
    assert.equal(await web(letter, '2001:db8:1:3::1'), 200)
  } finally {
    w.end()
  }
})
test('an error inside an answer that says OK counts as not sent, and is tried again', async () => {
  const w = world(),
    letters = globalThis.fetch
  try {
    const add = (name: string, role: 'counsellor') =>
      w.office.addPerson({ name, role, team_id: null, password: 'correct horse', courses: ['BBA'] })
    const v = { person: w.office.person(add('Asha', 'counsellor'))!, deviceId: 1, address: 'x', sessionPrint: '' }
    const id = w.office.receive({
      channel: 'sms',
      kind: 'message',
      from: { phone: '9810012345' },
      text: 'fees?',
    }).studentId
    w.office.assign(id, v.person.id, 'test', w.clock.at, null)
    const status = async (answer: object) => {
      globalThis.fetch = (async () => Response.json(answer)) as typeof fetch
      const { eventId } = w.office.send(v, id, 'sms', 'Hello')
      await new Promise((r) => setTimeout(r, 30))
      return w.db.get('SELECT status FROM events WHERE id = ?', eventId)!.status
    }
    assert.equal(await status({ type: 'error', message: 'Invalid authkey', code: '201' }), 'retry')
    assert.match(String(w.db.get('SELECT problem FROM outbox')!.problem), /Invalid authkey/)
    assert.equal(await status({ type: 'success', message: '3763646c3058373530393938' }), 'sent')
  } finally {
    globalThis.fetch = letters
    w.end()
  }
})
test('in India only registered SMS texts go out, filled in, with the number the provider knows them by', () => {
  const w = makeOffice(),
    o = w.office,
    out: any[] = []
  o.deliver = (x) => void out.push(x)
  const as = (id: number) => ({ person: o.person(id)!, deviceId: 1, address: '192.168.1.2', sessionPrint: '' })
  w.db.run("INSERT INTO teams (id, name) VALUES (1, 'One')")
  const add = (role: 'counsellor' | 'manager') =>
      as(
        o.addPerson({
          name: role,
          role,
          team_id: role === 'manager' ? null : 1,
          password: 'correct horse',
          courses: ['BBA'],
        }),
      ),
    asha = add('counsellor'),
    manager = add('manager')
  const student = (phone: string, course = 'BBA') => {
    const id = o.receive({
      channel: 'sms',
      kind: 'message',
      from: { phone },
      text: 'fees?',
      about: { name: 'Riya S', course },
    }).studentId
    o.assign(id, asha.person.id, 'test', w.clock.at, null)
    return id
  }
  const id = student('9810012345')
  const texts = [
    { id: '1107', topic: 'fees', text: 'Fee for {course} at Aravalli (AI): {fee} a year.' },
    { id: '1108', topic: '', text: 'Dear {name}, we will call you today. Aravalli' },
  ]
  assert.throws(() => o.set(manager, { smsTexts: [{ id: '', text: 'x' }] }), /needs its number/)
  assert.throws(() => o.set(manager, { smsTexts: [{ id: '1', text: 'Hi {phone}' }] }), /can't be filled in/)
  o.set(manager, { smsTexts: texts })
  assert.throws(() => o.send(asha, id, 'sms', 'Hello Riya, how are you?'), /registered/)
  assert.throws(() => o.send(asha, id, 'sms', 'Dear 98111 22334, we will call you today. Aravalli'), /registered/)
  const [fee, call] = o.open(asha, id).smsTexts!
  assert.equal(fee!.text, 'Fee for BBA at Aravalli (AI): ₹1,85,000 a year.')
  o.send(asha, id, 'sms', fee!.text)
  assert.deepEqual(out.at(-1).registered, { id: '1107', values: ['BBA', '₹1,85,000'] })
  const body = JSON.parse(
    writers.sms!(out.at(-1), { sms: { authKey: 'a', template: 't', secret: 's' } })!.body as string,
  )
  assert.deepEqual([body.template_id, body.recipients[0].var1, body.recipients[0].message], ['1107', 'BBA', undefined])
  assert.equal(call!.text, 'Dear Riya, we will call you today. Aravalli')
  // The link to a video call is no registered text. By SMS alone there is no way to send it.
  o.db.run(
    "INSERT INTO consents (student_id, channel, whose, allowed, at, how) VALUES (?, 'video', 'student', 1, 0, 'test')",
    id,
  )
  assert.throws(() => o.call(asha, id, true), /link needs WhatsApp/)
  // To many: the same text for each, and whoever has an empty gap is left out and named.
  student('9810012346', 'Unknown course')
  w.clock.at += 60_000
  for (const x of w.db.all('SELECT id FROM students'))
    w.db.run('UPDATE students SET waiting_since = NULL WHERE id = ?', x.id)
  w.db.run("UPDATE students SET stage = 'Contacted'")
  const many = { stage: 'Contacted', channel: 'sms' as const }
  assert.throws(() => o.writeToMany(manager, { ...many, text: 'Hi all' }, false), /registered/)
  const r = o.writeToMany(manager, { ...many, text: texts[0]!.text }, false)
  assert.equal(r.to, 1)
  assert.match(r.left[0]!.why, /gap/)
  w.clock.at += 1000
  o.retry()
  assert.equal(out.at(-1).text, fee!.text)
  // WhatsApp stays free.
  assert.equal(o.set(manager, { smsTexts: null }), undefined)
  o.send(asha, id, 'sms', 'Any words')
})
