import { go } from './app.tsx'
import { Icon, Loading, clockTime, count, dayIn, useOffice } from './bits.tsx'

type Data = { since: number; rules: { key: string; count: number; last: number | null; failed?: number }[] }
/** Each rule in plain words: what sets it off, what it does, and where its traces can be read. */
const rules: Record<string, { icon: string; name: string; when: string; does: string; to: string; look: string }> = {
  give: {
    icon: 'team',
    name: 'Gives new students to a counsellor',
    when: 'A student writes or calls for the first time',
    does: 'Chooses by language, then course, then the shortest list. The reason stands in the file. What a person moved is not counted here.',
    to: 'students',
    look: 'See the students',
  },
  pass: {
    icon: 'clock',
    name: 'Passes on new students without an answer',
    when: 'A new student has waited for the minutes that stand in Settings, while the office was open',
    does: 'Gives them to a colleague with room, three people at most. Switched off, it only shows them to the team lead.',
    to: 'settings/hours',
    look: 'Change it',
  },
  read: {
    icon: 'today',
    name: 'Finds the questions in a message',
    when: 'A message arrives, in English, Hindi or Hinglish',
    does: 'Keeps every question open until it has its own answer.',
    to: 'students?only=waiting',
    look: 'See who waits',
  },
  closed: {
    icon: 'clock',
    name: 'Answers while the office is closed',
    when: 'Somebody writes outside office hours',
    does: 'Says when a person will answer. A clear question also gets the approved answer.',
    to: 'settings/hours',
    look: 'Change it',
  },
  hide: {
    icon: 'eye',
    name: 'Hides numbers and addresses',
    when: 'A message holds a phone number or an email address',
    does: 'Covers it on the server, so it never reaches a screen.',
    to: 'security',
    look: 'Open Security',
  },
  private: {
    icon: 'shield',
    name: 'Stops private numbers on the way out',
    when: 'Somebody types their own number, a foreign link or a bank account',
    does: 'Keeps the message back and tells the manager.',
    to: 'security',
    look: 'See the alarms',
  },
  stop: {
    icon: 'privacy',
    name: 'Ends a permission at once',
    when: 'A student writes STOP or asks not to be called',
    does: 'Closes that channel, also for a message that is already waiting.',
    to: 'privacy',
    look: 'Open the Privacy desk',
  },
  outside: {
    icon: 'lock',
    name: 'Turns strangers away',
    when: 'Somebody tries from another network or an unknown computer',
    does: 'Opens nothing and writes it into the log.',
    to: 'security',
    look: 'See the log',
  },
  unusual: {
    icon: 'results',
    name: 'Compares with a usual day',
    when: 'Somebody opens far more files than usual, or works at unusual hours',
    does: 'Shows it to the manager, who decides.',
    to: 'security',
    look: 'Look into it',
  },
}
export function ByItself() {
  const { data, problem } = useOffice<Data>('/api/byitself')
  if (!data) return <Loading problem={problem} />
  return (
    <div className="page">
      <header className="title">
        <h1>Automation</h1>
        <p>What EduCRM did without being told, in the last 7 days</p>
      </header>
      <ul className="rules">
        {data.rules.map((r) => {
          const x = rules[r.key]!
          return (
            <li key={r.key} className={r.count ? '' : 'calm'}>
              <Icon name={x.icon} size={20} />
              <h2>{x.name}</h2>
              <dl>
                <div>
                  <dt>When</dt>
                  <dd>{x.when}</dd>
                </div>
                <div>
                  <dt>Then</dt>
                  <dd>{x.does}</dd>
                </div>
              </dl>
              <p>
                <b>{count(r.count)}</b>{' '}
                <small>
                  {r.last
                    ? `${r.count === 1 ? 'time' : 'times'}, last ${dayIn(r.last)} at ${clockTime(r.last)}`
                    : 'times in 7 days'}
                </small>
                {Boolean(r.failed) && <small className="problem">{`${count(r.failed!)} did not arrive`}</small>}
              </p>
              <button className="small" onClick={() => go(x.to)}>
                {x.look}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="hint">Fixed rules, counted from the office’s own records. No outside AI service takes part.</p>
    </div>
  )
}
