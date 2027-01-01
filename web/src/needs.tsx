import { Fragment } from 'react'
import { go, type Me } from './app.tsx'
import { Icon, count, howLong, some, topicName } from './bits.tsx'

export type Need = { key: string; count: number; since: number | null }
export type Asked = {
  topic: string
  students: number
  questions: number
  actionableStudents: number
  pendingStudents: number
  since: number
  held: boolean
}
/** Everything that this number stands for, so that it can be checked against the list behind it. */
export const askedInWords = (a: Asked) =>
  [
    `${some(a.students, 'student')}${a.questions > a.students ? `, ${count(a.questions)} questions` : ''}`,
    a.pendingStudents > 0 && `${count(a.pendingStudents)} with an answer on its way`,
    `oldest ${howLong(Date.now() - a.since)}`,
  ].filter(Boolean) as string[]

/** The words for each kind of open work: for one student, for several, and how much it presses. */
export const needWords: Record<string, [string, string, string]> = {
  overdue: ['planned step is late', 'planned steps are late', 'alarm'],
  stuck: ['new student went round in vain', 'new students went round in vain', 'alarm'],
  lost: ['answer did not arrive', 'answers did not arrive', 'alarm'],
  waiting: ['student waits for an answer', 'students wait for an answer', 'warn'],
  first: ['new student has no first answer', 'new students have no first answer', 'warn'],
  nobody: ['student has no counsellor', 'students have no counsellor', 'alarm'],
  papers: ['student still owes documents', 'students still owe documents', ''],
  quiet: ['student has gone quiet', 'students have gone quiet', ''],
}
/** What needs somebody. Every line opens the list that it was counted from. */
export function Needs({ list }: { list: Need[] }) {
  if (!list.length) return null
  return (
    <section className="needs">
      <h2>Needs attention</h2>
      <ul>
        {list.map((n) => {
          const [one, many, look] = needWords[n.key]!
          return (
            <li key={n.key}>
              <a href={`#/students?only=${n.key}`}>
                <b className={look}>{count(n.count)}</b>
                <span>{n.count === 1 ? one : many}</span>
                {n.since !== null && <small>{`oldest ${howLong(Date.now() - n.since)}`}</small>}
                <Icon name="next" size={16} />
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
/** One question of many students is one thing to decide. */
export function AskedByMany({ list, me }: { list: Asked[]; me: Me }) {
  if (!list.length) return null
  const most = Math.max(...list.map((x) => x.students))
  return (
    <section className="needs askedby">
      <h2>Asked by many</h2>
      <ul>
        {list.map((a) => (
          <li key={a.topic}>
            <p>
              <b>{topicName[a.topic] ?? a.topic}</b>
              <small>
                {askedInWords(a).map((x, i) => (
                  <Fragment key={x}>
                    {i > 0 && ' · '}
                    <span>{x}</span>
                  </Fragment>
                ))}
              </small>
              <i style={{ width: `${(100 * a.students) / most}%` }} aria-hidden="true" />
              {a.held && <em>The approved answer names a fee that is not valid, so it can’t go out.</em>}
            </p>
            <button className="small" onClick={() => go(`students?only=asks:${a.topic}`)}>
              See them
            </button>
            {me.person.role === 'manager' && (
              <button
                className="small"
                onClick={() => go(a.held ? 'settings/fees?field=until' : `settings/answers?topic=${a.topic}`)}
              >
                {a.held ? 'Check the fee' : 'Check the answer'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
