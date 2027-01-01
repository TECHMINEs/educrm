/**
 * The recovery, rehearsed: a made-up office works, a copy is made, people say no, the disk is lost, and the copy comes back.
 * Everything happens in one temporary folder that is deleted at the end. Nothing is sent, and no real office is touched: npm run drill
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { blockDevice, queue } from '../core/manage.ts'
import { askPrivacy, finishPrivacy } from '../core/law.ts'
import { Office, type Visitor } from '../core/office.ts'
import { decisions } from '../core/since.ts'
import { backUp, keepSince } from '../server/backup.ts'
import { officeKey } from '../server/keys.ts'
import { openDb } from '../server/sqlite.ts'

const folder = mkdtempSync(join(tmpdir(), 'educrm-drill-')),
  keyPath = join(folder, 'office.key'),
  other = join(folder, 'other-drive')
let failed = 0
const say = (text: string) => console.log(`\n${text}`),
  check = (what: string, ok: boolean) => {
    console.log(ok ? '  ✔' : '  ✖', what)
    if (!ok) failed++
  }
const server = (data: string, ...args: string[]) =>
  spawnSync(process.execPath, ['server/main.ts', ...args], {
    env: { PATH: process.env.PATH, EDUCRM_DATA: join(folder, data), EDUCRM_KEY: keyPath },
    encoding: 'utf8',
  })
const at = (data: string) => new Office({ db: openDb(join(folder, data, 'educrm.db')), key: officeKey(keyPath).key })
const manager = (o: Office): Visitor => ({ person: o.person(1)!, deviceId: 999, address: 'drill', sessionPrint: '' })

try {
  mkdirSync(other)
  say('1. An office with 20 made-up students, and this morning’s copy on two drives.')
  server('office', '--practice', '--seed-only', '--students', '20')
  const o = at('office'),
    db = o.db as ReturnType<typeof openDb>,
    v = manager(o)
  o.db.run("INSERT INTO devices (name, public_key, added_at) VALUES ('Counter 2', 'made-up key', ?)", o.now())
  backUp(db, o.keys.backup, join(folder, 'office', 'backups'), '2026-12-30', other)
  const people = o.db.all(
      "SELECT s.id FROM students s JOIN consents c ON c.student_id = s.id AND c.channel = 'whatsapp' AND c.whose = 'student' AND c.allowed = 1 WHERE s.stage NOT IN ('Closed','Enrolled') AND s.under18 = 0 ORDER BY s.id LIMIT 3",
    ),
    [stop, gone, free] = people.map((s) => s.id as number) as [number, number, number],
    writes = (x: Office, id: number) => x.facts(id).ways.find((w) => w.channel === 'whatsapp')!.ok
  check(
    'three students may be written to on WhatsApp',
    [stop, gone, free].every((id) => writes(o, id)),
  )

  say(
    '2. During the day: one writes STOP, one is deleted on request, and the computer at Counter 2 is lost and blocked.',
  )
  o.receive({
    channel: 'whatsapp',
    kind: 'message',
    from: {
      phone:
        o.practiceContact(stop, 'phone', 'student') ??
        o.keys.unlock(
          o.db.get(
            "SELECT value_enc FROM contacts WHERE student_id = ? AND kind = 'phone' AND whose = 'student'",
            stop,
          )!.value_enc,
          `contact:${stop}`,
        ),
    },
    text: 'STOP',
  })
  askPrivacy(o, v, gone, 'delete')
  finishPrivacy(o, v, o.db.get('SELECT id FROM privacy_requests WHERE student_id = ? AND done_at IS NULL', gone)!.id)
  blockDevice(o, v, o.db.get("SELECT id FROM devices WHERE name = 'Counter 2'")!.id, true)
  keepSince(decisions(o), o.keys.backup, join(folder, 'office', 'backups'), other)
  check('the student who wrote STOP is not written to any more', !writes(o, stop))

  say('3. The disk is gone. Only the other drive and the office key are left.')
  db.raw.close()
  rmSync(join(folder, 'office'), { recursive: true })
  const began = performance.now(),
    back = server('new-computer', '--restore', join(other, 'educrm-2026-12-30.locked'))
  console.log(
    back.stdout
      .trim()
      .split('\n')
      .map((l) => `  | ${l.replace(folder, '…')}`)
      .join('\n'),
  )
  check(`the copy is back in ${((performance.now() - began) / 1000).toFixed(1)} s`, back.status === 0)

  say('4. What the morning didn’t know.')
  const b = at('new-computer')
  check('STOP still holds', !writes(b, stop))
  check(
    'the deleted student is still deleted',
    Boolean(b.db.get('SELECT erased_at FROM students WHERE id = ?', gone)!.erased_at),
  )
  check(
    'the lost computer is still blocked',
    Boolean(b.db.get("SELECT blocked_at FROM devices WHERE name = 'Counter 2'")!.blocked_at),
  )
  check('whoever said nothing can still be written to', writes(b, free))
  check('the log is whole', b.log.check().ok)

  say('5. Nothing leaves before a manager has looked.')
  let sent = 0
  b.deliver = () => sent++
  let refused = ''
  try {
    b.send(manager(b), free, 'whatsapp', 'Hello, this is the office.')
  } catch (e) {
    refused = (e as Error).message
  }
  b.retry()
  check(`sending is refused: “${refused.slice(0, 60)}…”`, Boolean(refused) && !sent)
  b.resume(manager(b))
  b.retry()
  check('after the manager lets it go, nothing old goes out by itself', !sent)
  b.send(manager(b), free, 'whatsapp', 'Hello, this is the office.')
  check('and new messages do', sent === 1)
  check('the counsellors find their work', queue(b, manager(b)).open > 0)
  say('Not shown by this drill: a real broken disk, another computer, a real provider, or how long people take.')
} finally {
  rmSync(folder, { recursive: true, force: true })
}
process.exitCode = failed ? 1 : 0
