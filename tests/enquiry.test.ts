import assert from 'node:assert/strict'
import { test } from 'node:test'
import { collegeIn, fateOf, newerThan, onlyChosen } from '../core/enquiry.ts'
import { formProblem } from '../core/form.ts'
import { askFor, type Standing } from '../core/standing.ts'
import { letterbox } from '../letterbox/app.ts'

const key = 'k'.repeat(43)
test('the form opens only with the whole answer of the letterbox', () => {
  assert.ok(collegeIn({ key, college: 'A College', courses: ['BBA'], contact: 'x' }))
  for (const x of [
    null,
    {},
    { key },
    { key, college: ' ', courses: [] },
    { key: 'short', college: 'A', courses: [] },
    { key, college: 'A', courses: [1] },
    { key, college: 'A' },
  ])
    assert.equal(collegeIn(x), null, JSON.stringify(x))
})
test('a contact for a way that nobody ticked leaves with nobody and hinders nothing', () => {
  const f = { phone: '98', email: 'wrong', allowed: ['webchat'], under18: false, parentPhone: '98', text: 'Hostel?' },
    going = onlyChosen(f)
  assert.deepEqual([going.phone, going.email, going.parentPhone], ['', '', ''])
  assert.equal(formProblem(going), '')
  assert.match(formProblem(onlyChosen({ ...f, allowed: ['webchat', 'sms'] })), /phone number/)
  assert.match(formProblem(onlyChosen({ ...f, allowed: ['email'] })), /email/)
  // Nothing that was typed is lost for somebody who ticks it again.
  assert.equal(f.phone, '98')
})
test('taken, refused and unknown are three different things', () => {
  assert.deepEqual(fateOf(200, null), { is: 'taken' })
  assert.deepEqual(fateOf(429, '42'), { is: 'refused', wait: 42 })
  assert.deepEqual(fateOf(429, null), { is: 'refused', wait: 300 })
  assert.deepEqual(fateOf(429, 'nonsense'), { is: 'refused', wait: 300 })
  assert.deepEqual(fateOf(429, '999999'), { is: 'refused', wait: 3600 })
  assert.deepEqual(fateOf(413, null), { is: 'refused', wait: 0 })
  assert.deepEqual(fateOf(503, null), { is: 'unknown' })
})
test('words that were typed while the earlier ones were being saved stay', () => {
  assert.equal(newerThan('Called home', 'Called home'), '')
  assert.equal(newerThan('Called home', 'Called home. Father agrees'), '. Father agrees')
  assert.equal(newerThan('Called home', 'Something else'), 'Something else')
})
test('the same request for the same paper is a new one when it is made again, and another paper changes nothing', () => {
  type P = Standing['papers'][number]
  const a: P = { kind: 'ID card', done: false, state: 'again', reason: 'glare', asked: 100 }
  assert.notEqual(askFor(a), askFor({ ...a, asked: 200 }))
  assert.equal(askFor(a), askFor({ ...a }))
  assert.notEqual(askFor({ ...a, state: 'missing', reason: null, asked: undefined }), askFor(a))
})
test('the letterbox says how long to wait, and a page on another address may read it', async () => {
  const box = { put: async () => {}, list: async () => [], remove: async () => {} },
    env = { box, officeKey: key, officeSign: key, verifyToken: '' },
    ask = () =>
      letterbox.request(
        '/web',
        {
          method: 'POST',
          body: JSON.stringify({ key: 'a', nonce: 'b', data: 'c' }),
          headers: { 'cf-connecting-ip': '203.0.113.77', origin: 'https://college.example' },
        },
        env,
      )
  for (let i = 0; i < 30; i++) assert.equal((await ask()).status, 200)
  const no = await ask(),
    wait = Number(no.headers.get('retry-after'))
  assert.equal(no.status, 429)
  assert.ok(wait > 0 && wait <= 600, String(wait))
  assert.match(no.headers.get('access-control-expose-headers') ?? '', /Retry-After/i)
})
