import { useEffect, useRef, useState } from 'react'
import { toB64 } from '../../core/crypto.ts'
import { post } from './door.ts'
import { Icon, Loading, act, some, tell, useOffice } from './bits.tsx'
import { NoticeText } from './notice.tsx'
import { Universities } from './universities.tsx'
import type { DayOff } from '../../core/hours.ts'
import { useRoute, type Me } from './app.tsx'

type Answer = { key: string; name: string; english: string; hindi: string; changed: boolean }
type Data = {
  college: string
  network: string[]
  courses: { name: string; fee: string; needs?: string }[]
  lastDate: string
  room: string
  feeYear: string
  feesUntil: string
  cutoffs: { course: string; intake: string; at: number; by?: string; set?: number }[]
  callMinutes: number
  ownNumbers: string[]
  answers: Answer[]
  answersChecked: boolean
  smsTexts: { id: string; text: string; topic: string }[] | null
  privacy: string
  helpers: string[]
  firstAnswer: { minutes: number; pass: boolean }
  universities: boolean
  hours: { days: number[]; from: number; to: number; off?: DayOff[] }
  closed: { on: boolean; answer: boolean; english: string; hindi: string }
  address: string
}

const week = [
  [1, 'Monday'],
  [2, 'Tuesday'],
  [3, 'Wednesday'],
  [4, 'Thursday'],
  [5, 'Friday'],
  [6, 'Saturday'],
  [0, 'Sunday'],
] as const
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`,
  minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

/** The areas of this page, one at a time. Beside each stand the values that belong to it, so that the list can show where something is not saved yet. */
const areas = [
  ['college', 'College', 'office', ['college', 'lastDate', 'ownNumbers']],
  ['fees', 'Courses and fees', 'results', ['courses', 'feeYear', 'feesUntil', 'cutoffs', 'room', 'callMinutes']],
  ['hours', 'Hours and holidays', 'clock', ['hours', 'closed', 'firstAnswer']],
  ['answers', 'Suggested answers', 'webchat', ['answers']],
  ['sms', 'SMS texts', 'sms', ['smsTexts']],
  ['files', 'Files for students', 'note', []],
  ['universities', 'Universities', 'board', ['universities']],
  ['privacy', 'Privacy', 'privacy', ['privacy', 'helpers']],
  ['network', 'Office network', 'lock', ['network']],
] as const satisfies readonly (readonly [string, string, string, readonly (keyof Data)[]])[]
/** The three days on which every office in India is closed by law. All others differ from state to state. */
const national = [
  ['01-26', 'Republic Day'],
  ['08-15', 'Independence Day'],
  ['10-02', 'Gandhi Jayanti'],
] as const
const dayText = (day: string) =>
  new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

/** What a college changes without a programmer: its courses, its answers, its network. */
export function SettingsPage({ id }: { me: Me; id: string }) {
  const at = areas.some(([k]) => k === id) ? id : 'college'
  const { data, problem } = useOffice<Data>('/api/settings'),
    [f, set] = useState<Data | null>(null),
    [saving, setSaving] = useState(false),
    [answered, setAnswered] = useState(false),
    [day, setDay] = useState(''),
    [reason, setReason] = useState(''),
    baseRef = useRef<Data | null>(null),
    draftRef = useRef<Data | null>(null)
  draftRef.current = f
  useEffect(() => {
    if (!data) return
    const prevBase = baseRef.current
    baseRef.current = data
    if (!prevBase || !draftRef.current) {
      set(data)
      return
    }
    // Merge refreshed server values only into keys the user has not edited since the previous baseline,
    // so an edit typed while a save is in flight is never wiped out.
    const current = draftRef.current
    const next: Data = { ...current }
    for (const k of Object.keys(data) as (keyof Data)[]) {
      if (JSON.stringify(current[k]) === JSON.stringify(prevBase[k])) (next as any)[k] = data[k]
    }
    set(next)
  }, [data])
  // Every area begins at its top, and on a phone its name stands in sight.
  useEffect(() => {
    document.querySelector('#page')?.scrollTo(0, 0)
    const here = document.querySelector<HTMLElement>('.areas [aria-current]'),
      row = here?.parentElement
    if (here && row) row.scrollLeft = here.offsetLeft - (row.clientWidth - here.offsetWidth) / 2
  }, [at, Boolean(f)])
  // Whoever comes from a question that many asked lands at that answer, or at the date that its fee waits for.
  const { query } = useRoute(),
    ready = Boolean(f)
  useEffect(() => {
    if (!ready || !query) return
    const q = new URLSearchParams(query),
      topic = q.get('topic') ?? '',
      box = document.querySelector<HTMLDetailsElement>(`.settings details[data-topic="${CSS.escape(topic)}"]`),
      field = document.querySelector<HTMLElement>(`.settings [data-field="${CSS.escape(q.get('field') ?? '')}"]`)
    if (box) box.open = true
    const to = box?.querySelector('summary') ?? field
    to?.focus({ preventScroll: true })
    to?.scrollIntoView({ block: 'center' })
  }, [ready, query])
  if (!f) return <Loading problem={problem} />
  const put = (x: Partial<Data>) => {
      set((old) => (old ? { ...old, ...x } : old))
    },
    course = (i: number, x: object) => put({ courses: f.courses.map((c, k) => (k === i ? { ...c, ...x } : c)) }),
    answer = (key: string, x: object) => {
      setAnswered(true)
      put({ answers: f.answers.map((a) => (a.key === key ? { ...a, ...x } : a)) })
    }
  const off = f.hours.off ?? [],
    setOff = (list: DayOff[]) =>
      put({
        hours: {
          ...f.hours,
          off: [...new Map(list.map((o) => [o.day, o])).values()].sort((a, b) => a.day.localeCompare(b.day)),
        },
      }),
    today = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10),
    upcoming = national.map(([d, name]) => {
      const year = Number(today.slice(0, 4))
      return { day: `${`${year}-${d}` >= today ? year : year + 1}-${d}`, name }
    }),
    open = (keys: readonly (keyof Data)[]) =>
      data !== null && keys.some((k) => JSON.stringify(f[k]) !== JSON.stringify(data![k])),
    dirtyAreas = areas.filter(([, , , keys]) => open(keys)).map(([, name]) => name),
    dirty = dirtyAreas.length > 0
  const save = async () => {
    if (saving || !dirty) return
    const snapshot = f
    const sendAnswers = answered || snapshot.answersChecked
    setSaving(true)
    const ok = await act(async () => {
      const { back } = await post<{ back: number }>('/api/settings', {
        college: snapshot.college,
        network: snapshot.network,
        courses: snapshot.courses,
        lastDate: snapshot.lastDate,
        room: snapshot.room,
        feeYear: snapshot.feeYear,
        feesUntil: snapshot.feesUntil,
        cutoffs: snapshot.cutoffs,
        callMinutes: snapshot.callMinutes,
        ownNumbers: snapshot.ownNumbers,
        hours: snapshot.hours,
        closed: snapshot.closed,
        smsTexts: snapshot.smsTexts,
        privacy: snapshot.privacy,
        helpers: snapshot.helpers,
        firstAnswer: snapshot.firstAnswer,
        universities: snapshot.universities,
        ...(sendAnswers
          ? {
              answers: Object.fromEntries(snapshot.answers.map((a) => [a.key, { english: a.english, hindi: a.hindi }])),
            }
          : {}),
      })
      tell(
        back
          ? `Saved. ${some(back, 'message that waited', 'messages that waited')} with the old figures ${back === 1 ? 'is' : 'are'} back with the counsellors`
          : 'Saved',
      )
    })
    if (ok) {
      // Advance baseline to what was submitted, keeping any edits made while saving visibly unsaved.
      baseRef.current = snapshot
      dispatchEvent(new Event('educrm-settings'))
      if (sendAnswers) {
        const latestAnswers = draftRef.current?.answers
        if (JSON.stringify(latestAnswers) === JSON.stringify(snapshot.answers)) setAnswered(false)
      }
    }
    setSaving(false)
  }
  return (
    <div className="page settings">
      <header className="title">
        <h1>Settings</h1>
        <p>Your college, in your own words</p>
      </header>
      <nav className="areas" aria-label="Areas">
        {areas.map(([k, name, icon, keys]) => (
          <a key={k} href={`#/settings/${k}`} aria-current={k === at ? 'page' : undefined}>
            <Icon name={icon} />
            <span>{name}</span>
            {open(keys) ? (
              <i title="Not saved yet" />
            ) : (
              k === 'answers' && !f.answersChecked && <i title="Still using sample answers" />
            )}
          </a>
        ))}
      </nav>
      <section hidden={at !== 'college'}>
        <header>
          <h2>College</h2>
          <p className="hint">The name stands in every message and on the page that students see.</p>
        </header>
        <label>
          Name
          <input value={f.college} onChange={(e) => put({ college: e.target.value })} />
        </label>
        <label>
          Last date for applications
          <input value={f.lastDate} onChange={(e) => put({ lastDate: e.target.value })} />
        </label>
        <label>
          The office’s own numbers, email addresses, website and bank account, one in each line. Only these may be
          written to students
          <textarea
            rows={3}
            value={f.ownNumbers.join('\n')}
            onChange={(e) => put({ ownNumbers: e.target.value.split('\n') })}
          />
        </label>
      </section>
      <section hidden={at !== 'fees'}>
        <header>
          <h2>Courses and fees</h2>
          <p className="hint">
            Counsellors work out the cost of a year from these figures. Without a year and a date, they can’t.
          </p>
        </header>
        <ul className="courses">
          <li className="heads" aria-hidden="true">
            <span>Course</span>
            <span>Fee for a year</span>
            <span>Eligibility</span>
          </li>
          {f.courses.map((c, i) => (
            <li key={i}>
              <input aria-label="Course" value={c.name} onChange={(e) => course(i, { name: e.target.value })} />
              <input aria-label="Fee for a year" value={c.fee} onChange={(e) => course(i, { fee: e.target.value })} />
              <input
                aria-label="Eligibility"
                placeholder="Needs, like 50% in Class 12"
                value={c.needs ?? ''}
                onChange={(e) => course(i, { needs: e.target.value })}
              />
              <button
                className="plain square"
                aria-label={`Remove ${c.name}`}
                onClick={() => put({ courses: f.courses.filter((_, k) => k !== i) })}
              >
                <Icon name="x" size={16} />
              </button>
            </li>
          ))}
        </ul>
        <div>
          <button className="small" onClick={() => put({ courses: [...f.courses, { name: '', fee: '₹' }] })}>
            <Icon name="plus" size={16} />
            Course
          </button>
        </div>
        <div className="feeyear">
          <label>
            These fees are for
            <input placeholder="2027-28" value={f.feeYear} onChange={(e) => put({ feeYear: e.target.value })} />
          </label>
          <label>
            Valid until
            <input
              type="date"
              data-field="until"
              value={f.feesUntil}
              onChange={(e) => put({ feesUntil: e.target.value })}
            />
          </label>
          <label>
            Shared room with meals, a year
            <input placeholder="₹96,000" value={f.room} onChange={(e) => put({ room: e.target.value })} />
          </label>
          <label>
            Minutes for a call or visit
            <input
              type="number"
              min={5}
              max={120}
              value={f.callMinutes}
              onChange={(e) => put({ callMinutes: Number(e.target.value) })}
            />
          </label>
        </div>
        <fieldset className="cutoffs">
          <legend>Deadlines for applications</legend>
          <p className="hint">
            Exact, in Indian time. A day before, the office sees which families still wait for something. Without a
            deadline here, there is no countdown.
          </p>
          {f.cutoffs.map((c, i) => {
            const india = new Date(c.at + 5.5 * 36e5).toISOString(),
              change = (x: Partial<typeof c>) =>
                put({ cutoffs: f.cutoffs.map((o, k) => (k === i ? { ...o, ...x } : o)) }),
              when = (day: string, time: string) => {
                const t = Date.parse(`${day}T${time}:00+05:30`)
                if (!Number.isNaN(t)) change({ at: t })
              }
            return (
              <div key={i} className="cutoff">
                <select aria-label="Course" value={c.course} onChange={(e) => change({ course: e.target.value })}>
                  {f.courses.map((x) => (
                    <option key={x.name}>{x.name}</option>
                  ))}
                </select>
                <input
                  aria-label="Intake"
                  placeholder="2027, first round"
                  value={c.intake}
                  onChange={(e) => change({ intake: e.target.value })}
                />
                <input
                  type="date"
                  aria-label="Day"
                  value={india.slice(0, 10)}
                  onChange={(e) => when(e.target.value, india.slice(11, 16))}
                />
                <input
                  type="time"
                  aria-label="Time"
                  value={india.slice(11, 16)}
                  onChange={(e) => when(india.slice(0, 10), e.target.value)}
                />
                <button
                  className="plain square"
                  aria-label={`Remove the deadline for ${c.course}`}
                  onClick={() => put({ cutoffs: f.cutoffs.filter((_, k) => k !== i) })}
                >
                  <Icon name="x" size={16} />
                </button>
                {c.by && <small>{`Set by ${c.by}`}</small>}
              </div>
            )
          })}
          <button
            className="small"
            disabled={f.cutoffs.length >= f.courses.length}
            onClick={() =>
              put({
                cutoffs: [
                  ...f.cutoffs,
                  {
                    course: f.courses.find((x) => !f.cutoffs.some((c) => c.course === x.name))!.name,
                    intake: '',
                    at: Date.parse(`${today}T18:00:00+05:30`) + 7 * 864e5,
                  },
                ],
              })
            }
          >
            <Icon name="plus" size={16} />
            Deadline
          </button>
        </fieldset>
      </section>
      <section hidden={at !== 'hours'}>
        <header>
          <h2>Hours and holidays</h2>
          <p className="hint">
            No calls are scheduled outside these hours. Students who message after hours can receive an automated reply
            with the next opening time.
          </p>
        </header>
        <div className="week" role="group" aria-label="Working days">
          {week.map(([d, name]) => (
            <button
              key={d}
              type="button"
              aria-pressed={f.hours.days.includes(d)}
              onClick={() =>
                put({
                  hours: {
                    ...f.hours,
                    days: f.hours.days.includes(d) ? f.hours.days.filter((x) => x !== d) : [...f.hours.days, d],
                  },
                })
              }
            >
              {name}
            </button>
          ))}
        </div>
        <div className="times">
          <label>
            Opens
            <input
              type="time"
              value={clock(f.hours.from)}
              onChange={(e) => e.target.value && put({ hours: { ...f.hours, from: minutes(e.target.value) } })}
            />
          </label>
          <label>
            Closes
            <input
              type="time"
              value={clock(f.hours.to % 1440)}
              onChange={(e) => e.target.value && put({ hours: { ...f.hours, to: minutes(e.target.value) || 1440 } })}
            />
          </label>
        </div>
        <h3>New students without an answer</h3>
        <div className="firstanswer">
          <label>
            After so many office minutes
            <input
              type="number"
              min={5}
              max={480}
              value={f.firstAnswer.minutes}
              onChange={(e) => put({ firstAnswer: { ...f.firstAnswer, minutes: Number(e.target.value) } })}
            />
          </label>
          <label>
            the office
            <select
              value={f.firstAnswer.pass ? 'pass' : 'show'}
              onChange={(e) => put({ firstAnswer: { ...f.firstAnswer, pass: e.target.value === 'pass' } })}
            >
              <option value="show">shows them to the team lead, who decides</option>
              <option value="pass">passes them on to a colleague with room</option>
            </select>
          </label>
        </div>
        <p className="hint">
          Only students who never had an answer, and only while the office is open. Three people at most have one
          student, and nobody loses a student whom they are talking to.
        </p>
        <h3>Holidays</h3>
        {off.length > 0 && (
          <ul className="plainlist daysoff">
            {off.map((o) => (
              <li key={o.day} className={o.day < today ? 'past' : ''}>
                <b translate="no">{o.name || 'Closed'}</b>
                <span>{dayText(o.day)}</span>
                <button
                  className="plain square"
                  aria-label={`Remove ${o.name || dayText(o.day)}`}
                  onClick={() => setOff(off.filter((x) => x.day !== o.day))}
                >
                  <Icon name="x" size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="addday">
          <label>
            Date
            <input type="date" min={today} value={day} onChange={(e) => setDay(e.target.value)} />
          </label>
          <label>
            What is it?
            <input placeholder="Diwali" maxLength={40} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <button
            disabled={!day}
            onClick={() => {
              setOff([...off.filter((o) => o.day !== day), { day, name: reason.trim() }])
              setDay('')
              setReason('')
            }}
          >
            <Icon name="plus" size={16} />
            Holiday
          </button>
          {upcoming.some((u) => !off.some((o) => o.day === u.day)) && (
            <button className="link" onClick={() => setOff([...upcoming, ...off])}>
              Add the three national holidays
            </button>
          )}
        </div>
        <h3>After-hours auto-reply</h3>
        <label className="tick">
          <input
            type="checkbox"
            checked={f.closed.on}
            onChange={(e) => put({ closed: { ...f.closed, on: e.target.checked } })}
          />
          Send one automated reply when a student messages while the office is closed
        </label>
        <p className="hint">
          On WhatsApp, email and web chat. The student stays in the list and is answered by a person as well.
        </p>
        {f.closed.on && (
          <>
            <label className="tick">
              <input
                type="checkbox"
                checked={f.closed.answer}
                onChange={(e) => put({ closed: { ...f.closed, answer: e.target.checked } })}
              />
              Add the suggested answer when the question is clear, for example about fees
            </label>
            <ul className="answers">
              <li>
                <b>Reply</b>
                <div>
                  <label>
                    English
                    <textarea
                      rows={4}
                      value={f.closed.english}
                      onChange={(e) => put({ closed: { ...f.closed, english: e.target.value } })}
                    />
                  </label>
                  <label>
                    Hindi
                    <textarea
                      rows={4}
                      lang="hi"
                      value={f.closed.hindi}
                      onChange={(e) => put({ closed: { ...f.closed, hindi: e.target.value } })}
                    />
                  </label>
                </div>
              </li>
            </ul>
            <p className="hint">{'{when} expands to “tomorrow from 9:30 AM” or the next open day.'}</p>
          </>
        )}
      </section>
      <section hidden={at !== 'universities'}>
        <header>
          <h2>Universities</h2>
          <p className="hint">
            For an office that advises students for several universities. Each student can then have several
            applications, and each one has its own state, its own permission and its own next step. A college that only
            takes in its own students leaves this off.
          </p>
        </header>
        <label className="tick">
          <input type="checkbox" checked={f.universities} onChange={(e) => put({ universities: e.target.checked })} />
          This office applies at several universities
        </label>
        {data?.universities && f.universities && <Universities />}
        {f.universities && !data?.universities && <p className="hint">Save, and then enter the offers here.</p>}
      </section>
      <section hidden={at !== 'answers'}>
        <header>
          <h2>Suggested answers</h2>
          <p className="hint">
            {
              '{name}, {course}, {fee}, {needs} and {date} are filled in for each student. An answer with a gap that is empty under Courses and fees is not offered.'
            }
          </p>
        </header>
        {!f.answersChecked && (
          <div className="notice">
            <p>
              <b>These are examples of a college that doesn’t exist.</b> Counsellors see no suggestions until you have
              made them your own and saved.
            </p>
          </div>
        )}
        <ul className="answers folded">
          {f.answers.map((a) => (
            <li key={a.key}>
              <details data-topic={a.key}>
                <summary>
                  <b>{a.name}</b>
                  <span translate="no">{a.english}</span>
                  <Icon name="down" size={16} />
                </summary>
                <div>
                  <label>
                    English
                    <textarea rows={4} value={a.english} onChange={(e) => answer(a.key, { english: e.target.value })} />
                  </label>
                  <label>
                    Hindi
                    <textarea
                      rows={4}
                      lang="hi"
                      value={a.hindi}
                      onChange={(e) => answer(a.key, { hindi: e.target.value })}
                    />
                  </label>
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>
      <section hidden={at !== 'sms'}>
        <header>
          <h2>SMS texts</h2>
          <p className="hint">
            Phone companies in India only deliver an SMS whose words are registered with them (DLT). Write each text
            here exactly as registered, with its number from your SMS provider. {'{name}, {course}, {fee} and {date}'}{' '}
            are filled in, 30 characters each at most.
          </p>
        </header>
        <label className="tick">
          <input
            type="checkbox"
            checked={f.smsTexts !== null}
            onChange={(e) => put({ smsTexts: e.target.checked ? (data?.smsTexts ?? []) : null })}
          />
          Only registered texts may go out
        </label>
        {f.smsTexts && (
          <>
            <ul className="smstexts">
              {f.smsTexts.map((t, i) => {
                const change = (x: object) =>
                  put({ smsTexts: f.smsTexts!.map((o, k) => (k === i ? { ...o, ...x } : o)) })
                return (
                  <li key={i}>
                    <textarea
                      rows={2}
                      aria-label="Registered words"
                      value={t.text}
                      onChange={(e) => change({ text: e.target.value })}
                    />
                    <input
                      aria-label="Number from the provider"
                      placeholder="Number from the provider"
                      value={t.id}
                      onChange={(e) => change({ id: e.target.value })}
                    />
                    <select
                      aria-label="Answers questions about"
                      value={t.topic}
                      onChange={(e) => change({ topic: e.target.value })}
                    >
                      <option value="">For anything</option>
                      {f.answers.map((a) => (
                        <option key={a.key} value={a.key}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                    <button
                      className="plain square"
                      aria-label="Remove this text"
                      onClick={() => put({ smsTexts: f.smsTexts!.filter((_, k) => k !== i) })}
                    >
                      <Icon name="x" size={16} />
                    </button>
                  </li>
                )
              })}
            </ul>
            <div>
              <button
                className="small"
                onClick={() => put({ smsTexts: [...f.smsTexts!, { id: '', text: '', topic: '' }] })}
              >
                <Icon name="plus" size={16} />
                SMS text
              </button>
            </div>
          </>
        )}
      </section>
      <section hidden={at !== 'privacy'}>
        <header>
          <h2>Privacy</h2>
          <p className="hint">
            Students read this before they send their first question, and in every copy of their data.
          </p>
        </header>
        <label>
          Who answers questions about personal data, and how to reach them
          <input
            value={f.privacy}
            placeholder="Neha Kapoor, privacy@college.in"
            onChange={(e) => put({ privacy: e.target.value })}
          />
        </label>
        <label>
          Companies that carry messages for you, one in each line. You need a contract with each
          <textarea
            rows={4}
            value={f.helpers.join('\n')}
            onChange={(e) => put({ helpers: e.target.value.split('\n') })}
          />
        </label>
        <details>
          <summary>What students read</summary>
          <NoticeText about={{ college: f.college, contact: f.privacy }} lang="en" />
        </details>
      </section>
      <section hidden={at !== 'files'}>
        <header>
          <h2>Files for students</h2>
          <p className="hint">Fee sheets, hostel rules, reports. Counsellors can send these, and no other files.</p>
        </header>
        <Files />
      </section>
      <section hidden={at !== 'network'}>
        <header>
          <h2>Office network</h2>
          <p className="hint">
            Only computers with these addresses get in, and only if they are registered. You are at {f.address}.
          </p>
        </header>
        <label>
          Address ranges, one in each line
          <textarea
            rows={3}
            className="code"
            value={f.network.join('\n')}
            onChange={(e) => put({ network: e.target.value.split('\n') })}
          />
        </label>
      </section>
      {dirty && (
        <div className="savebar" role="status" aria-live="polite">
          <button className="main" disabled={saving} onClick={() => void save()}>
            {saving ? 'Saving…' : `Save changes in ${dirtyAreas.join(' + ')}`}
          </button>
          <button
            disabled={saving}
            onClick={() => {
              setAnswered(false)
              set(data)
            }}
          >
            Take them back
          </button>
        </div>
      )}
    </div>
  )
}

function Files() {
  const { data } = useOffice<{ id: number; name: string; size: number }[]>('/api/files'),
    [busy, setBusy] = useState(false)
  const add = async (file?: File) => {
    if (!file) return
    setBusy(true)
    await act(
      async () =>
        post('/api/files', {
          name: file.name.replace(/\.[^.]+$/, ''),
          data: toB64(new Uint8Array(await file.arrayBuffer())),
        }),
      'File added',
    )
    setBusy(false)
  }
  return (
    <>
      <ul className="plainlist">
        {data?.map((f) => (
          <li key={f.id}>
            <b>{f.name}</b>
            <span>{Math.max(1, Math.round(f.size / 1024)).toLocaleString('en-IN')} KB</span>
            <button className="small" onClick={() => void act(() => post(`/api/files/${f.id}/remove`), 'File removed')}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      <label>
        {busy ? 'Adding…' : 'Add a PDF or picture, 5 MB at most'}
        <input
          type="file"
          disabled={busy}
          accept="application/pdf,image/jpeg,image/png"
          onChange={(e) => {
            void add(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </label>
    </>
  )
}
