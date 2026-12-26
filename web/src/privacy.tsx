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
  dayOf,
  some,
  tell,
  useOffice,
  type Brief,
} from './bits.tsx'

type Data = {
  list: {
    id: number
    kind: 'copy' | 'correct' | 'delete'
    askedAt: number
    dueAt: number
    doneAt: number | null
    student: Brief
  }[]
  noParent: number
  under18: number
  saidNo: number
  consents: number
}
const what = { copy: 'wants a copy of their data', correct: 'wants something corrected', delete: 'wants to be deleted' }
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
  ['e', 'Keep logs for a year', 'The log has no delete. Deleting a student removes their data and keeps the log.'],
  ['f', 'Bind the companies that help', 'For you to do: contracts with the WhatsApp, SMS and phone providers.'],
  [
    'g',
    'Make sure people follow it',
    'A second person for full numbers, limits per hour, alarms to the manager. Training is for you to do.',
  ],
] as const

export function Privacy() {
  const { data: d, problem } = useOffice<Data>('/api/privacy'),
    { data: s } = useOffice<{ devices: { id: number; name: string }[] }>('/api/security')
  const [device, setDevice] = useState(0),
    [hours, setHours] = useState(24),
    [report, setReport] = useState<any>(null)
  if (!d) return <Loading problem={problem} />
  const prepare = async () => {
    try {
      setReport(
        await post('/api/breach', { device: device || undefined, from: Date.now() - hours * 36e5, to: Date.now() }),
      )
    } catch (e) {
      tell((e as Error).message, 'bad')
    }
  }
  return (
    <div className="page">
      <header className="title">
        <h1>Privacy desk</h1>
        <p>What the Digital Personal Data Protection Act asks of the office from 13 May 2027.</p>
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
                  {what[r.kind]}, asked {dayOf(r.askedAt).toLowerCase()}
                </span>
                {r.doneAt ? (
                  <span>Done {dayOf(r.doneAt).toLowerCase()}</span>
                ) : (
                  <>
                    <span className="due">Answer by {dateOf(r.dueAt)}</span>
                    <button
                      className="small"
                      onClick={() => {
                        if (
                          r.kind !== 'delete' ||
                          confirm(`Delete the contacts and messages of ${r.student.name}? This can't be undone.`)
                        )
                          void act(
                            () => post(`/api/privacy/${r.id}/done`),
                            r.kind === 'delete' ? 'Deleted' : 'Marked as done',
                          )
                      }}
                    >
                      {r.kind === 'delete' ? 'Delete now' : 'Done'}
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No requests.</Empty>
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
                  <b>{some(report.students, 'student')}</b> could be affected, {count(report.under18)} of them under 18.
                </li>
                <li>
                  <b>{some(report.numbers, 'full number')}</b> {report.numbers === 1 ? 'was' : 'were'} seen. All others
                  stayed masked.
                </li>
                <li>
                  {some(report.stopped, 'request')} {report.stopped === 1 ? 'was' : 'were'} refused in this time.
                </li>
                <li>
                  {report.log.ok
                    ? 'The log is whole, so these figures can be relied on.'
                    : `The log was changed at entry ${report.log.brokenAt}.`}
                </li>
                <li>
                  Send the full report before{' '}
                  <b>
                    {dateOf(report.reportBy)}, {clockTime(report.reportBy)}
                  </b>
                  . Tell the Board and the students now, without delay.
                </li>
              </ul>
              <p className="hint">You add: what happened, why, what you did, and who students can ask.</p>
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
