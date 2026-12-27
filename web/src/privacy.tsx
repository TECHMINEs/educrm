import { useState } from 'react'
import { post } from './door.ts'
import {
  Empty,
  Icon,
  Loading,
  act,
  clockTime,
  count,
  dateOf,
  dayIn,
  some,
  tell,
  useOffice,
  type Brief,
} from './bits.tsx'

type Data = {
  list: {
    id: number
    kind: 'copy' | 'correct' | 'delete' | 'nominate' | 'complaint'
    askedAt: number
    dueAt: number
    doneAt: number | null
    copy: string | null
    outcome: string
    student: Brief
  }[]
  noParent: number
  under18: number
  saidNo: number
  consents: number
  contact: string
  old: number
  away: number
}
const what = {
  copy: 'wants a copy of their data',
  correct: 'wants something corrected',
  delete: 'wants to be deleted',
  nominate: 'wants somebody else to act for them',
  complaint: 'has a complaint',
}
const rule6 = [
  [
    'a',
    'Protect the data itself: encryption, masking',
    'Names, contacts and messages are encrypted. Contacts are masked on every screen, also inside messages.',
  ],
  ['b', 'Control who gets in', 'Office network, registered computer, person, role, own students. In that order.'],
  ['c', 'Log, watch and review', 'Every opened student, list and refusal is logged. The log shows if it was changed.'],
  [
    'd',
    'Keep working after a failure',
    'One encrypted backup a day, fourteen kept. New messages wait in the letterbox.',
  ],
  [
    'e',
    'Keep logs and data for a year',
    'The log has no delete. A deleted student is gone from every screen and lies in a locked parcel until the year is over.',
  ],
  ['f', 'Bind the companies that help', 'For you to do: contracts with the WhatsApp, SMS and phone providers.'],
  [
    'g',
    'Make sure people follow it',
    'No screen shows a full contact. Limits per hour, alarms to the manager. Training is for you to do.',
  ],
] as const

export function Privacy() {
  const { data: d, problem } = useOffice<Data>('/api/privacy'),
    { data: s } = useOffice<{ devices: { id: number; name: string }[] }>('/api/security')
  const [device, setDevice] = useState(0),
    [hours, setHours] = useState(24),
    [report, setReport] = useState<any>(null),
    [closing, setClosing] = useState(0),
    [outcome, setOutcome] = useState('')
  if (!d) return <Loading problem={problem} />
  const prepare = async (other = false) => {
    try {
      setReport(
        await post('/api/breach', {
          device: device || undefined,
          from: Date.now() - hours * 36e5,
          to: Date.now(),
          other,
        }),
      )
    } catch (e) {
      tell((e as Error).message, 'bad')
    }
  }
  return (
    <div className="page">
      <header className="title">
        <h1>Privacy desk</h1>
        <p>What the Digital Personal Data Protection Act asks of the office from 13 May 2027</p>
      </header>
      <dl className="figures">
        <div>
          <dt>Permissions kept</dt>
          <dd>{count(d.consents)}</dd>
        </div>
        <div>
          <dt>Wrote STOP</dt>
          <dd>{count(d.saidNo)}</dd>
        </div>
        <div>
          <dt>Under 18</dt>
          <dd>{count(d.under18)}</dd>
        </div>
        <div className={d.noParent ? 'due' : ''}>
          <dt>Waiting for a parent</dt>
          <dd>{count(d.noParent)}</dd>
        </div>
      </dl>
      <section>
        <h2>Requests from students</h2>
        {d.list.length ? (
          <ul className="plainlist">
            {d.list.map((r) => (
              <li key={r.id} className={r.doneAt ? 'off' : ''}>
                <b>{r.student.name}</b>
                <span>
                  {what[r.kind]}, asked {dayIn(r.askedAt)}
                </span>
                {r.doneAt ? (
                  <span>
                    Done {dayIn(r.doneAt)}
                    {r.outcome && `: ${r.outcome}`}
                  </span>
                ) : r.copy && ['queued', 'retry', 'held', ''].includes(r.copy) ? (
                  <span>On its way. Done when it has been sent</span>
                ) : closing === r.id ? (
                  <form
                    className="outcome"
                    onSubmit={(e) => {
                      e.preventDefault()
                      void act(() => post(`/api/privacy/${r.id}/done`, { outcome }), 'Marked as done').then((ok) => {
                        if (ok) setClosing(0)
                      })
                    }}
                  >
                    <input
                      autoFocus
                      required
                      minLength={5}
                      maxLength={300}
                      aria-label="What was done, and how the student was told"
                      placeholder="What was done, and how were they told?"
                      value={outcome}
                      onChange={(e) => setOutcome(e.target.value)}
                    />
                    <button className="small">Save as done</button>
                  </form>
                ) : (
                  <>
                    <span className="due">
                      {r.copy ? 'It could not be sent. ' : ''}Answer by {dateOf(r.dueAt)}
                    </span>
                    <button
                      className={`small ${r.kind === 'delete' ? 'risky' : ''}`}
                      onClick={() => {
                        if (!['delete', 'copy'].includes(r.kind)) {
                          setOutcome('')
                          setClosing(r.id)
                          return
                        }
                        if (
                          r.kind !== 'delete' ||
                          confirm(`Delete ${r.student.name}? Nobody can open this file again. This can't be undone.`)
                        )
                          void act(
                            () => post(`/api/privacy/${r.id}/done`),
                            r.kind === 'delete' ? 'Deleted' : 'On its way to the student',
                          )
                      }}
                    >
                      {r.kind === 'delete' ? 'Delete now' : r.kind === 'copy' ? 'Send it to them' : 'Done'}
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No requests.</Empty>
        )}
        <p className="hint">
          A copy goes straight to the student. Nobody in the office sees it, and there is still no export.
          {d.away > 0 && ` ${some(d.away, 'deleted file')} wait locked until a year is over, as rule 8 asks.`}
        </p>
        {d.old > 0 && (
          <div className="notice quietly">
            <p>
              <b>{`${some(d.old, 'file')} without any contact for a year.`}</b> The law wants data to go when it is no
              longer needed.
            </p>
            <button
              onClick={() => {
                if (confirm(`Erase ${some(d.old, 'file')} for good? This can't be undone.`))
                  void act(() => post('/api/privacy/old'), 'Erased')
              }}
            >
              Erase them
            </button>
          </div>
        )}
      </section>
      <div className="pair">
        <section>
          <h2>If something goes wrong</h2>
          <p className="hint">
            A laptop is stolen, a photo turns up. The Board wants a full report within 72 hours. The log answers the
            hard part.
          </p>
          <div className="inline">
            <select value={device} aria-label="Computer" onChange={(e) => setDevice(Number(e.target.value))}>
              <option value={0}>Any computer</option>
              {s?.devices.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            <select value={hours} aria-label="Time" onChange={(e) => setHours(Number(e.target.value))}>
              <option value={24}>Last 24 hours</option>
              <option value={168}>Last 7 days</option>
              <option value={720}>Last 30 days</option>
            </select>
            <button className="main" onClick={() => void prepare()}>
              Prepare the report
            </button>
          </div>
          {report && (
            <div className="report">
              <h3>Facts for the Data Protection Board</h3>
              <ul>
                <li>
                  <b>{some(report.students, 'student')}</b> could be affected, {count(report.under18)} of them under 18:{' '}
                  {`${count(report.opened)} with the file open, ${count(report.listed)} only in a list with name, course and city.`}
                </li>
                <li>EduCRM showed no full phone number or email. Photos and voice messages are not masked.</li>
                <li>
                  {some(report.stopped, 'request')} {report.stopped === 1 ? 'was' : 'were'} refused in this time.
                </li>
                <li>
                  {!report.log.ok ? (
                    <b className="stopword">{`The log was changed at entry ${report.log.brokenAt}. These figures are incomplete.`}</b>
                  ) : report.damaged ? (
                    <b className="stopword">{`${some(report.damaged, 'list')} can’t be read any more. More students may be affected than counted here.`}</b>
                  ) : (
                    'The log and every list in it are whole, so these figures can be relied on.'
                  )}
                </li>
              </ul>
              <ol>
                <li className="now">
                  <i>1</i>
                  <p>
                    <b>Now, without delay:</b> tell the Board what happened, where, when and what it can mean. Tell the
                    students, below.
                  </p>
                </li>
                <li>
                  <i>2</i>
                  <p>
                    <b>{`By ${dateOf(report.reportBy)}, ${clockTime(report.reportBy)}:`}</b>{' '}
                    {`the full report, 72 hours after the office learned of it on ${dateOf(report.knownAt)}, ${clockTime(report.knownAt)}.`}
                    {report.again && (
                      <>
                        {' '}
                        <button className="link" onClick={() => void prepare(true)}>
                          This is another incident
                        </button>
                      </>
                    )}
                  </p>
                </li>
              </ol>
              <p className="hint">You add for the Board: why it happened, and what you did against it.</p>
              <TellThem
                q={{ device: device || undefined, from: report.from, to: report.to, incident: report.incident }}
                n={report.students}
                contact={d.contact}
              />
            </div>
          )}
        </section>
        <section>
          <h2>Rule 6, point by point</h2>
          <ul className="rule">
            {rule6.map(([letter, ask, answer]) => (
              <li key={letter}>
                <Icon name={letter === 'f' ? 'clock' : 'check'} size={16} />
                <div>
                  <b>{ask}</b>
                  <p>{answer}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="hint">Read from the Rules of 13 November 2025. This is not legal advice.</p>
        </section>
      </div>
    </div>
  )
}

/** Rule 7: everybody affected is told without delay, in plain words. The office fills in three parts, the rest is always the same. */
function TellThem({
  q,
  n,
  contact,
}: {
  q: { device?: number; from: number; to: number; incident: number }
  n: number
  contact: string
}) {
  const [f, set] = useState({
      what: '',
      means: 'Your name, course and messages with us may have been read. Your phone number and email were hidden.',
      done: '',
    }),
    [trial, setTrial] = useState<{ to: number; nobody: number; letter: string } | null>(null)
  if (!n) return null
  const put = (x: Partial<typeof f>) => {
    setTrial(null)
    set((o) => ({ ...o, ...x }))
  }
  const look = async () => {
    try {
      setTrial(await post('/api/breach/tell', { ...q, ...f }))
    } catch (e) {
      tell((e as Error).message, 'bad')
    }
  }
  return (
    <form
      className="tellthem"
      onSubmit={(e) => {
        e.preventDefault()
        void look()
      }}
    >
      <h3>Tell the students</h3>
      <label>
        What happened
        <textarea
          required
          rows={2}
          maxLength={180}
          placeholder="A laptop of our office was stolen on Friday evening."
          value={f.what}
          onChange={(e) => put({ what: e.target.value })}
        />
      </label>
      <label>
        What it can mean for them
        <textarea required rows={2} maxLength={220} value={f.means} onChange={(e) => put({ means: e.target.value })} />
      </label>
      <label>
        What you did
        <textarea
          required
          rows={2}
          maxLength={180}
          placeholder="We blocked the laptop within the hour."
          value={f.done}
          onChange={(e) => put({ done: e.target.value })}
        />
      </label>
      {!contact && <p className="problem">Write in Settings first whom students can ask about their data.</p>}
      {!trial ? (
        <button disabled={!contact}>Read the letter</button>
      ) : (
        <>
          <blockquote>{trial.letter}</blockquote>
          <button
            type="button"
            className="main"
            disabled={!trial.to}
            onClick={async () => {
              if (await act(() => post('/api/breach/tell', { ...q, ...f, trial: false }), 'On its way')) setTrial(null)
            }}
          >
            {`Send it to ${some(trial.to, 'student')}`}
          </button>
          <p className="hint">
            {`By email, WhatsApp or web chat, in Hindi for those who like Hindi. For a child it goes to the parent. STOP doesn’t hold it back, because the law asks for it.${trial.nobody ? ` ${some(trial.nobody, 'student')} can’t be reached.` : ''}`}
          </p>
        </>
      )}
    </form>
  )
}
