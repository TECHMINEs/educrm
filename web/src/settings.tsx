import { useEffect, useState } from 'react'
import { toB64 } from '../../core/crypto.ts'
import { post } from './door.ts'
import { Icon, Loading, act, some, tell, useOffice } from './bits.tsx'
import { NoticeText } from './notice.tsx'

type Answer = { key: string; name: string; english: string; hindi: string; changed: boolean }
type Data = {
  college: string
  network: string[]
  courses: { name: string; fee: string; needs?: string }[]
  lastDate: string
  room: string
  feeYear: string
  feesUntil: string
  callMinutes: number
  ownNumbers: string[]
  answers: Answer[]
  answersChecked: boolean
  smsTexts: { id: string; text: string; topic: string }[] | null
  privacy: string
  helpers: string[]
  hours: { days: number[]; from: number; to: number }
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

/** What a college changes without a programmer: its courses, its answers, its network. */
export function SettingsPage() {
  const { data, problem } = useOffice<Data>('/api/settings'),
    [f, set] = useState<Data | null>(null),
    [touched, setTouched] = useState(false),
    [answered, setAnswered] = useState(false)
  useEffect(() => {
    if (data && !touched) set(data)
  }, [data, touched])
  if (!f) return <Loading problem={problem} />
  const put = (x: Partial<Data>) => {
      setTouched(true)
      set({ ...f, ...x })
    },
    course = (i: number, x: object) => put({ courses: f.courses.map((c, k) => (k === i ? { ...c, ...x } : c)) }),
    answer = (key: string, x: object) => {
      setAnswered(true)
      put({ answers: f.answers.map((a) => (a.key === key ? { ...a, ...x } : a)) })
    }
  const save = async () => {
    if (
      await act(async () => {
        const { back } = await post<{ back: number }>('/api/settings', {
          college: f.college,
          network: f.network,
          courses: f.courses,
          lastDate: f.lastDate,
          room: f.room,
          feeYear: f.feeYear,
          feesUntil: f.feesUntil,
          callMinutes: f.callMinutes,
          ownNumbers: f.ownNumbers,
          hours: f.hours,
          closed: f.closed,
          smsTexts: f.smsTexts,
          privacy: f.privacy,
          helpers: f.helpers,
          ...(answered || f.answersChecked
            ? { answers: Object.fromEntries(f.answers.map((a) => [a.key, { english: a.english, hindi: a.hindi }])) }
            : {}),
        })
        tell(
          back
            ? `Saved. ${some(back, 'message that waited', 'messages that waited')} with the old figures ${back === 1 ? 'is' : 'are'} back with the counsellors`
            : 'Saved',
        )
      })
    )
      setTouched(false)
  }
  return (
    <div className="page settings">
      <header className="title">
        <h1>Settings</h1>
        <p>Your college, in your own words</p>
      </header>
      <section>
        <header>
          <h2>College</h2>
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
          The office’s own numbers and addresses, one in each line. Only these may be written to students
          <textarea
            rows={3}
            value={f.ownNumbers.join('\n')}
            onChange={(e) => put({ ownNumbers: e.target.value.split('\n') })}
          />
        </label>
      </section>
      <section>
        <header>
          <h2>Courses and fees</h2>
        </header>
        <ul className="courses">
          {f.courses.map((c, i) => (
            <li key={i}>
              <input aria-label="Course" value={c.name} onChange={(e) => course(i, { name: e.target.value })} />
              <input aria-label="Fee for a year" value={c.fee} onChange={(e) => course(i, { fee: e.target.value })} />
              <input
                aria-label="What somebody needs to apply"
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
            <input type="date" value={f.feesUntil} onChange={(e) => put({ feesUntil: e.target.value })} />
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
        <p className="hint">
          Counsellors work out the cost of a year from these figures. Without a year and a date, they can’t.
        </p>
      </section>
      <section>
        <header>
          <h2>When the office is closed</h2>
        </header>
        <div className="week" role="group" aria-label="Days on which somebody is here">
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
        <label className="tick">
          <input
            type="checkbox"
            checked={f.closed.on}
            onChange={(e) => put({ closed: { ...f.closed, on: e.target.checked } })}
          />
          Answer once by itself when a student writes and nobody is here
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
            <p className="hint">
              {'{when} becomes “tomorrow from 9:30 AM”, or the next day on which somebody is here.'}
            </p>
          </>
        )}
      </section>
      <section>
        <header>
          <h2>Suggested answers</h2>
        </header>
        {!f.answersChecked && (
          <div className="notice">
            <p>
              <b>These are examples of a college that doesn’t exist.</b> Counsellors see no suggestions until you have
              made them your own and saved.
            </p>
          </div>
        )}
        <p className="hint">
          {
            '{name}, {course}, {fee}, {needs} and {date} are filled in for each student. An answer with a gap that is empty above is not offered.'
          }
        </p>
        <ul className="answers">
          {f.answers.map((a) => (
            <li key={a.key}>
              <b>{a.name}</b>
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
            </li>
          ))}
        </ul>
      </section>
      <section>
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
      <section>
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
      <section>
        <header>
          <h2>Files for students</h2>
          <p className="hint">Fee sheets, hostel rules, reports. Counsellors can send these, and no other files.</p>
        </header>
        <Files />
      </section>
      <section>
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
      {touched && (
        <div className="savebar">
          <button className="main" onClick={() => void save()}>
            Save the changes
          </button>
          <button
            onClick={() => {
              setTouched(false)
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
