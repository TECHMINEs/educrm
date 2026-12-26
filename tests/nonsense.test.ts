import test from 'node:test'
import assert from 'node:assert/strict'
import { Computer, makeOffice } from './helpers.ts'
import { practicePassword, seed } from '../core/seed.ts'
import { minute } from '../core/office.ts'

/** Every address of the office gets nonsense in every field, from every role. New addresses are included by themselves. */
test('nonsense crashes nothing, and shows a counsellor nobody else’s students', async () => {
  const w = makeOffice({ practice: true })
  seed(w.office, w.clock, 60)
  const addresses = [
    ...new Set(
      w.app.routes
        .filter((r) => ['GET', 'POST'].includes(r.method) && r.path.startsWith('/api/') && !r.path.includes('*'))
        .map((r) => `${r.method} ${r.path}`),
    ),
  ]
  assert.ok(addresses.length > 50)
  const odd: unknown[] = [
    null,
    '',
    0,
    -1,
    1e21,
    '1 OR 1=1',
    "'; DROP TABLE students;--",
    {},
    [],
    [[]],
    { toString: 1 },
    true,
    'x'.repeat(5000),
    '__proto__',
    '\u0000',
    '💥',
  ]
  const fields =
    'text channel to sheet at event outcome note seconds video person reason stage step found whose contact theirs number other name course city language under18 parentPhone allow present kind done id role team_id languages courses capacity password list allowed rows phone email days code what trial missing data network answers hours closed privacy helpers value instead how channel means lastDate ownNumbers college blocked photo'.split(
      ' ',
    )
  let state = 7
  const pick = <T>(list: readonly T[]) => {
    state = (state * 1103515245 + 12345) % 2147483648
    return list[Math.floor((state / 2147483648) * list.length)]!
  }
  const others = new Set(w.db.all('SELECT ref FROM students WHERE owner_id IS NOT 5').map((s) => s.ref))
  for (const person of [5, 2, 1]) {
    const c = new Computer(w).register(`Counter ${person}`)
    const enter = () => c.ask('POST', '/api/login', { person, password: practicePassword })
    assert.equal((await enter()).status, 200)
    for (let round = 0; round < 4; round++)
      for (const a of addresses) {
        // What only the practice office has shows every student on purpose.
        if (a.includes('/practice')) continue
        const [method = '', path = ''] = a.split(' ')
        const body = Object.fromEntries(Array.from({ length: 7 }, () => [pick(fields), pick(odd)]))
        const r = await c.ask(
          method,
          path.replace(/:\w+/g, () => String(pick([1, 2, 30, 55, -1, 'x', '1%27', 1e9]))) +
            (method === 'GET' ? `?text=${pick(['', '%25', '1%20OR%201=1'])}&days=${pick([7, 'x'])}` : ''),
          method === 'POST' ? body : undefined,
        )
        assert.ok(r.status < 500, `${a} ${JSON.stringify(body).slice(0, 300)}`)
        if (person === 5 && r.status === 200)
          for (const ref of JSON.stringify(r.data).match(/S-\d{4,}/g) ?? [])
            assert.ok(!others.has(ref) || path === '/api/students', `${a} shows ${ref}`)
        w.clock.at += minute / 3
        if (r.status === 401) {
          w.clock.at += 11 * minute
          await enter()
        }
      }
  }
  assert.ok(w.office.log.check().ok)
  assert.ok(w.db.get('SELECT count(*) AS n FROM students')!.n >= 60)
})
