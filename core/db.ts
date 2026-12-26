/** The little that EduCRM needs from a database. Node's SQLite and the browser's SQLite both fit behind it. */
export type Row = Record<string, any>
export interface Db {
  run(sql: string, ...values: unknown[]): void
  get<T = Row>(sql: string, ...values: unknown[]): T | undefined
  all<T = Row>(sql: string, ...values: unknown[]): T[]
}

/** Runs the work as one step: all of it is saved, or none of it. */
export function together<T>(db: Db, work: () => T): T {
  db.run('SAVEPOINT step')
  try {
    const result = work()
    db.run('RELEASE step')
    return result
  } catch (error) {
    db.run('ROLLBACK TO step')
    db.run('RELEASE step')
    throw error
  }
}

/** Columns ending in _enc are encrypted. A "print" is a keyed fingerprint: it finds a match and can't be turned back. */
const schema = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS teams (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('counsellor','lead','manager')),
  team_id INTEGER REFERENCES teams(id), languages TEXT NOT NULL DEFAULT '[]', courses TEXT NOT NULL DEFAULT '[]',
  capacity INTEGER NOT NULL DEFAULT 40, present INTEGER NOT NULL DEFAULT 1, pass TEXT NOT NULL,
  fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, left_at INTEGER);
CREATE TABLE IF NOT EXISTS devices (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, public_key TEXT NOT NULL UNIQUE, added_by INTEGER, added_at INTEGER NOT NULL,
  seen_at INTEGER, blocked_at INTEGER, hidden INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS device_codes (print TEXT PRIMARY KEY, name TEXT NOT NULL, made_by INTEGER, expires_at INTEGER NOT NULL, used_at INTEGER);
CREATE TABLE IF NOT EXISTS sessions (print TEXT PRIMARY KEY, person_id INTEGER NOT NULL, device_id INTEGER NOT NULL, started_at INTEGER NOT NULL, seen_at INTEGER NOT NULL, ended_at INTEGER);
CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY, ref TEXT NOT NULL UNIQUE, name_enc TEXT NOT NULL, course TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'English', source TEXT NOT NULL, stage TEXT NOT NULL DEFAULT 'New', closed_reason TEXT,
  owner_id INTEGER REFERENCES people(id), team_id INTEGER REFERENCES teams(id), given_why TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL, first_reply_at INTEGER, waiting_since INTEGER, last_at INTEGER NOT NULL, last_channel TEXT,
  next_step_enc TEXT NOT NULL DEFAULT '', next_at INTEGER, age_known INTEGER NOT NULL DEFAULT 0, under18 INTEGER NOT NULL DEFAULT 0, parent_ok_at INTEGER, topic TEXT, erased_at INTEGER);
CREATE INDEX IF NOT EXISTS students_owner ON students (owner_id, waiting_since);
CREATE INDEX IF NOT EXISTS students_team ON students (team_id, last_at);
CREATE INDEX IF NOT EXISTS students_last ON students (last_at);
CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id), kind TEXT NOT NULL CHECK (kind IN ('phone','email','chat')),
  whose TEXT NOT NULL DEFAULT 'student', value_enc TEXT NOT NULL, print TEXT NOT NULL UNIQUE, added_at INTEGER NOT NULL, proven INTEGER NOT NULL DEFAULT 0, checked INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS contacts_student ON contacts (student_id);
CREATE TABLE IF NOT EXISTS consents (student_id INTEGER NOT NULL, channel TEXT NOT NULL, allowed INTEGER NOT NULL, at INTEGER NOT NULL, how TEXT NOT NULL, whose TEXT NOT NULL DEFAULT 'student', PRIMARY KEY (student_id, channel, whose));
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id), at INTEGER NOT NULL, channel TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('in','out','office')), kind TEXT NOT NULL, person_id INTEGER, body_enc TEXT NOT NULL DEFAULT '',
  extra TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT '', provider_id TEXT, UNIQUE (channel, provider_id));
CREATE INDEX IF NOT EXISTS events_student ON events (student_id, at);
CREATE INDEX IF NOT EXISTS events_news ON events (student_id, id);
CREATE INDEX IF NOT EXISTS events_person ON events (person_id, at);
CREATE INDEX IF NOT EXISTS events_at ON events (at);
CREATE TABLE IF NOT EXISTS found_contacts (id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL, student_id INTEGER NOT NULL, kind TEXT NOT NULL, value_enc TEXT NOT NULL, saved_at INTEGER);
CREATE TABLE IF NOT EXISTS files (id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id), event_id INTEGER, type TEXT NOT NULL, size INTEGER NOT NULL, data_enc TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS files_student ON files (student_id);
CREATE TABLE IF NOT EXISTS sheets (id INTEGER PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, data_enc TEXT NOT NULL, added_by INTEGER, at INTEGER NOT NULL, gone_at INTEGER);
CREATE TABLE IF NOT EXISTS papers (student_id INTEGER NOT NULL, kind TEXT NOT NULL, file_id INTEGER, checked_by INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (student_id, kind));
CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL, channel TEXT NOT NULL, whose TEXT NOT NULL DEFAULT 'student', tries INTEGER NOT NULL DEFAULT 0, next_try INTEGER NOT NULL, sent_at INTEGER, problem TEXT);
CREATE TABLE IF NOT EXISTS number_requests (
  id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL, contact_id INTEGER NOT NULL, asked_by INTEGER NOT NULL, reason_enc TEXT NOT NULL, asked_at INTEGER NOT NULL,
  decided_by INTEGER, decided_at INTEGER, allowed INTEGER, opened_at INTEGER);
CREATE TABLE IF NOT EXISTS screen_codes (code TEXT PRIMARY KEY, person_id INTEGER NOT NULL, device_id INTEGER NOT NULL, from_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS privacy_requests (id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL, kind TEXT NOT NULL, asked_at INTEGER NOT NULL, due_at INTEGER NOT NULL, done_at INTEGER, done_by INTEGER);
CREATE TABLE IF NOT EXISTS log (
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, person_id INTEGER, device_id INTEGER, address TEXT NOT NULL, action TEXT NOT NULL,
  student_id INTEGER, detail TEXT NOT NULL, prev TEXT NOT NULL, seal TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS log_head (one INTEGER PRIMARY KEY CHECK (one = 1), entries INTEGER NOT NULL, seal TEXT NOT NULL, mac TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS log_person ON log (person_id, action, at);
CREATE INDEX IF NOT EXISTS log_refused ON log (address, at);
CREATE INDEX IF NOT EXISTS log_student ON log (student_id, at);
`
export function prepare(db: Db) {
  for (const statement of schema.split(';')) if (statement.trim()) db.run(statement)
}
