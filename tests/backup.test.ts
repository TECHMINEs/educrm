import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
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

test('the server never starts on existing data without its own key, and never makes a new one for it', () => {
  const folder = mkdtempSync(join(tmpdir(), 'educrm-key-')),
    start = (key: string, ...more: string[]) =>
      spawnSync(process.execPath, ['server/main.ts', '--practice', '--seed-only', '--students', '3', ...more], {
        env: { ...process.env, EDUCRM_DATA: join(folder, 'data'), EDUCRM_KEY: join(folder, key) },
        encoding: 'utf8',
      })
  try {
    assert.equal(start('right.key').status, 0)
    assert.equal(start('right.key').status, 0)
    const without = start('missing.key')
    assert.equal(without.status, 1)
    assert.match(without.stderr, /office key is not at/)
    assert.ok(!existsSync(join(folder, 'missing.key')))
    assert.match(start('missing.key', '--restore', 'any.backup').stderr, /office key is not at/)
    writeFileSync(join(folder, 'other.key'), Buffer.alloc(32, 7).toString('base64url'))
    const other = start('other.key')
    assert.equal(other.status, 1)
    assert.match(other.stderr, /belongs to another office/)
    assert.equal(start('right.key').status, 0)
  } finally {
    rmSync(folder, { recursive: true })
  }
})
