import test from 'node:test'
import assert from 'node:assert/strict'
import { makeOffice } from './helpers.ts'
import { seed } from '../core/seed.ts'
import * as manage from '../core/manage.ts'
import * as law from '../core/law.ts'
import type { Visitor } from '../core/office.ts'

/** The demo has to show the same morning whenever a judge opens it. */
for (const [when, at] of [
  ['Sunday morning', Date.UTC(2026, 11, 27, 4)],
  ['Sunday midnight', Date.UTC(2026, 11, 27, 18, 29)],
  ['Monday, the final', Date.UTC(2026, 11, 28, 12, 45)],
  ['before dawn', Date.UTC(2026, 11, 28, 22)],
] as const)
  test(`the made-up office on ${when}`, () => {
    const w = makeOffice({ practice: true })
    w.clock.at = at
    // A slow computer gets a small office. It has to show the same.
    seed(w.office, w.clock, when.includes('Monday') ? 170 : 420)
    const as = (id: number): Visitor => ({ person: w.office.person(id)!, deviceId: 1, address: 'x', sessionPrint: '' })
    const q = manage.queue(w.office, as(5))
    assert.equal(q.waiting[0]!.name, 'Riya Sharma')
    assert.ok(q.waitingCount >= 4 && q.waitingCount <= 9, `${q.waitingCount} waiting`)
    assert.ok(q.due.length > 0)
    const s = w.office.open(as(5), q.waiting[0]!.id)
    assert.equal(s.suggestions[0]!.topic, 'hostel')
    assert.equal(s.found.length, 1)
    assert.equal(new Set(s.events.filter((e) => e.channel !== 'office').map((e) => e.channel)).size, 7)
    const t = manage.team(w.office, as(2)),
      imran = t.people.find((p) => p.name === 'Imran Khan')!
    assert.ok(!imran.present && imran.waiting >= 1)
    assert.ok(manage.results(w.office, as(1), { days: 90 }).now.enrolled > 5)
    assert.equal(law.privacy(w.office, as(1)).list.length, 3)
    const copy = law.privacy(w.office, as(1)).list.find((r) => r.kind === 'copy')!
    assert.ok(w.office.canReach(copy.student.id, 'email'))
    assert.ok(w.office.log.check().ok)
  })
