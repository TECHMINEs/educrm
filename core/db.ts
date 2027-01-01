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
  language TEXT NOT NULL DEFAULT 'English', source TEXT NOT NULL, stage TEXT NOT NULL DEFAULT 'New', closed_reason TEXT, closed_at INTEGER,
  owner_id INTEGER REFERENCES people(id), team_id INTEGER REFERENCES teams(id), given_why TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL, first_reply_at INTEGER, waiting_since INTEGER, last_at INTEGER NOT NULL, last_channel TEXT,
  next_step_enc TEXT NOT NULL DEFAULT '', next_at INTEGER, next_kind TEXT, remind_at INTEGER, age_known INTEGER NOT NULL DEFAULT 0, under18 INTEGER NOT NULL DEFAULT 0, parent_said_at INTEGER, parent_ok_at INTEGER, parent_checked TEXT, topic TEXT, erased_at INTEGER);
CREATE INDEX IF NOT EXISTS students_owner ON students (owner_id, waiting_since);
CREATE INDEX IF NOT EXISTS students_team ON students (team_id, last_at);
CREATE INDEX IF NOT EXISTS students_last ON students (last_at);
CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id), kind TEXT NOT NULL CHECK (kind IN ('phone','email','chat')),
  whose TEXT NOT NULL DEFAULT 'student', value_enc TEXT NOT NULL, print TEXT NOT NULL, added_at INTEGER NOT NULL, proven INTEGER NOT NULL DEFAULT 0, checked INTEGER NOT NULL DEFAULT 1, wrong_at INTEGER, UNIQUE (student_id, print));
CREATE INDEX IF NOT EXISTS contacts_print ON contacts (print);
CREATE TABLE IF NOT EXISTS consents (student_id INTEGER NOT NULL, channel TEXT NOT NULL, allowed INTEGER NOT NULL, at INTEGER NOT NULL, how TEXT NOT NULL, whose TEXT NOT NULL DEFAULT 'student', PRIMARY KEY (student_id, channel, whose));
CREATE TABLE IF NOT EXISTS consent_history (id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL, channel TEXT NOT NULL, whose TEXT NOT NULL, allowed INTEGER NOT NULL, at INTEGER NOT NULL, noted_at INTEGER NOT NULL, how TEXT NOT NULL, event_id INTEGER, counted INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS consent_history_student ON consent_history (student_id);
CREATE TABLE IF NOT EXISTS reached (student_id INTEGER NOT NULL, stage TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (student_id, stage)) WITHOUT ROWID;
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
CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL, channel TEXT NOT NULL, whose TEXT NOT NULL DEFAULT 'student', tries INTEGER NOT NULL DEFAULT 0, next_try INTEGER NOT NULL, sent_at INTEGER, problem TEXT, to_print TEXT, attempt_at INTEGER);
CREATE TABLE IF NOT EXISTS put_away (id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL, data_enc TEXT NOT NULL, at INTEGER NOT NULL, erase_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS screen_codes (code TEXT PRIMARY KEY, person_id INTEGER NOT NULL, device_id INTEGER NOT NULL, from_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS screen_codes_owner ON screen_codes (person_id, device_id, from_at);
CREATE TABLE IF NOT EXISTS privacy_requests (id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL, kind TEXT NOT NULL, asked_at INTEGER NOT NULL, due_at INTEGER NOT NULL, done_at INTEGER, done_by INTEGER, event_id INTEGER, outcome_enc TEXT);
CREATE TABLE IF NOT EXISTS log (
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, person_id INTEGER, device_id INTEGER, address TEXT NOT NULL, action TEXT NOT NULL,
  student_id INTEGER, detail TEXT NOT NULL, prev TEXT NOT NULL, seal TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS letters (id TEXT PRIMARY KEY, at INTEGER NOT NULL, tries INTEGER NOT NULL, state TEXT NOT NULL, sealed TEXT) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS questions (id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL, event_id INTEGER NOT NULL, topic TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, done_at INTEGER, done_event INTEGER, done_by INTEGER, UNIQUE (event_id, topic, subject));
CREATE INDEX IF NOT EXISTS questions_student ON questions (student_id, done_at);
CREATE TABLE IF NOT EXISTS proposals (student_id INTEGER PRIMARY KEY, event_id INTEGER, kind TEXT NOT NULL, wish INTEGER NOT NULL, at INTEGER NOT NULL, made_at INTEGER NOT NULL, out_event INTEGER, freed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS paper_state (student_id INTEGER NOT NULL, kind TEXT NOT NULL, file_id INTEGER, sent_at INTEGER, reason TEXT, reason_at INTEGER, asked_by INTEGER, PRIMARY KEY (student_id, kind)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS listed (log_id INTEGER PRIMARY KEY, ids TEXT NOT NULL, mac TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS incidents (id INTEGER PRIMARY KEY, from_at INTEGER NOT NULL, person_id INTEGER NOT NULL DEFAULT 0, device_id INTEGER NOT NULL DEFAULT 0, known_at INTEGER NOT NULL, first_by INTEGER, told_at INTEGER, UNIQUE (from_at, person_id, device_id));
CREATE TABLE IF NOT EXISTS log_head (one INTEGER PRIMARY KEY CHECK (one = 1), entries INTEGER NOT NULL, seal TEXT NOT NULL, mac TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS offers (id INTEGER PRIMARY KEY, university TEXT NOT NULL, course TEXT NOT NULL, mode TEXT NOT NULL CHECK (mode IN ('campus','online','distance')), intake TEXT NOT NULL DEFAULT '', fee INTEGER, other INTEGER, room INTEGER, deposit INTEGER,
  last_day TEXT NOT NULL DEFAULT '', valid_until TEXT NOT NULL, source TEXT NOT NULL, by_id INTEGER, at INTEGER NOT NULL, gone_at INTEGER, next_id INTEGER);
CREATE TABLE IF NOT EXISTS applications (id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id), offer_id INTEGER NOT NULL REFERENCES offers(id), state TEXT NOT NULL, state_at INTEGER NOT NULL, reason TEXT, next_enc TEXT NOT NULL DEFAULT '', next_day TEXT, made_at INTEGER NOT NULL, by_id INTEGER);
CREATE INDEX IF NOT EXISTS applications_student ON applications (student_id);
CREATE TABLE IF NOT EXISTS application_states (id INTEGER PRIMARY KEY, application_id INTEGER NOT NULL, state TEXT NOT NULL, at INTEGER NOT NULL, by_id INTEGER);
CREATE INDEX IF NOT EXISTS application_states_of ON application_states (application_id);
CREATE TABLE IF NOT EXISTS application_steps (application_id INTEGER NOT NULL, key TEXT NOT NULL, state TEXT NOT NULL, at INTEGER NOT NULL, by_id INTEGER, PRIMARY KEY (application_id, key)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS disclosures (id INTEGER PRIMARY KEY, application_id INTEGER NOT NULL, student_id INTEGER NOT NULL, what TEXT NOT NULL, how TEXT NOT NULL, at INTEGER NOT NULL, by_id INTEGER, until_day TEXT NOT NULL, used_at INTEGER, files TEXT, ended_at INTEGER);
CREATE INDEX IF NOT EXISTS disclosures_of ON disclosures (application_id);
CREATE TABLE IF NOT EXISTS leave (id INTEGER PRIMARY KEY, person_id INTEGER NOT NULL REFERENCES people(id), from_day TEXT NOT NULL, to_day TEXT NOT NULL, part TEXT NOT NULL DEFAULT '', by_id INTEGER, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS leave_person ON leave (person_id, to_day);
CREATE INDEX IF NOT EXISTS log_person ON log (person_id, action, at);
CREATE INDEX IF NOT EXISTS log_refused ON log (address, at);
CREATE INDEX IF NOT EXISTS log_student ON log (student_id, at);
`
/** An office that began with an earlier version gets what is new. Nothing that is in it is lost. */
function bringUpToDate(db: Db) {
  const has = (table: string) => new Set(db.all(`SELECT name FROM pragma_table_info('${table}')`).map((c) => c.name)),
    students = has('students')
  if (!students.size) return
  for (const [name, type] of [
    ['next_kind', 'TEXT'],
    ['closed_at', 'INTEGER'],
    ['parent_said_at', 'INTEGER'],
    ['parent_checked', 'TEXT'],
    ['remind_at', 'INTEGER'],
  ])
    if (!students.has(name)) db.run(`ALTER TABLE students ADD COLUMN ${name} ${type}`)
  for (const [table, name, type] of [
    ['outbox', 'to_print', 'TEXT'],
    ['outbox', 'attempt_at', 'INTEGER'],
    ['proposals', 'out_event', 'INTEGER'],
    ['proposals', 'freed', 'INTEGER NOT NULL DEFAULT 0'],
    ['privacy_requests', 'event_id', 'INTEGER'],
    ['privacy_requests', 'outcome_enc', 'TEXT'],
  ] as const) {
    const columns = has(table)
    if (columns.size && !columns.has(name)) db.run(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`)
  }
  // A question about fees belongs to a course, so one message can hold two of them.
  if (has('questions').size && !has('questions').has('subject'))
    together(db, () => {
      db.run('ALTER TABLE questions RENAME TO questions_before')
      db.run('DROP INDEX IF EXISTS questions_student')
      for (const statement of schema.split(';')) if (/TABLE IF NOT EXISTS questions /.test(statement)) db.run(statement)
      const shared = 'id, student_id, event_id, topic, at, done_at, done_event, done_by'
      db.run(`INSERT INTO questions (${shared}) SELECT ${shared} FROM questions_before`)
      db.run('DROP TABLE questions_before')
    })
  // One phone could belong to one student only. Now brothers and sisters can share it, so the table is made again.
  if (!has('contacts').has('wrong_at'))
    together(db, () => {
      db.run('ALTER TABLE contacts RENAME TO contacts_before')
      db.run('DROP INDEX IF EXISTS contacts_student')
      for (const statement of schema.split(';')) if (/TABLE IF NOT EXISTS contacts /.test(statement)) db.run(statement)
      const shared = 'id, student_id, kind, whose, value_enc, print, added_at, proven, checked'
      db.run(`INSERT INTO contacts (${shared}) SELECT ${shared} FROM contacts_before`)
      db.run('DROP TABLE contacts_before')
      db.run('DROP TABLE IF EXISTS number_requests')
    })
}
export function prepare(db: Db) {
  bringUpToDate(db)
  for (const statement of schema.split(';')) if (statement.trim()) db.run(statement)
}
