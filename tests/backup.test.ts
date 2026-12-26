import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { random } from '../core/crypto.ts'
import { Office } from '../core/office.ts'
import { backUp, restore } from '../server/backup.ts'
import { openDb } from '../server/sqlite.ts'

test('a backup is locked, opens only with the office key, and brings everything back', () => {
  const folder = mkdtempSync(join(tmpdir(), 'educrm-backup-')),
    key = random(32)
  try {
    const db = openDb(join(folder, 'a.db')),
      office = new Office({ db, key })
    const { studentId } = office.receive({
      channel: 'sms',
      kind: 'message',
      from: { phone: '9810012345' },
      text: 'hello',
      about: { name: 'Riya Sharma' },
    })
    for (let d = 1; d <= 16; d++)
      backUp(db, office.keys.backup, join(folder, 'backups'), `2026-12-${String(d).padStart(2, '0')}`)
    const files = readdirSync(join(folder, 'backups'))
    assert.equal(files.length, 14)
    const file = join(folder, 'backups', files.at(-1)!)
    assert.ok(!readFileSync(file).includes('SQLite format'))
    assert.throws(() => restore(file, random(32), join(folder, 'wrong.db')))
    restore(file, office.keys.backup, join(folder, 'b.db'))
    const again = new Office({ db: openDb(join(folder, 'b.db')), key })
    assert.equal(again.name(again.db.get('SELECT * FROM students WHERE id = ?', studentId)), 'Riya Sharma')
    assert.ok(again.log.check().ok)
  } finally {
    rmSync(folder, { recursive: true })
  }
})
