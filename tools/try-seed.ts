import { makeOffice } from '../tests/helpers.ts'
import { seed } from '../core/seed.ts'
import * as m from '../core/manage.ts'
const w = makeOffice({ practice: true })
const t = performance.now()
seed(w.office, w.clock)
console.log('seed ms', Math.round(performance.now() - t))
const n = (q: string) => w.db.all(q)
console.log(n('select stage, count(*) n, sum(waiting_since is not null) waiting from students group by stage'))
console.log(n('select channel, direction, count(*) n from events group by 1,2'))
console.log(n('select action, count(*) n from log group by 1 order by 2 desc'))
console.log(m.team(w.office, { person: w.office.person(1)!, deviceId: 1, address: 'x', sessionPrint: '' }).people.map((p) => [p.name, p.open, p.waiting, p.present].join(' ')))
console.log(w.office.log.check())
