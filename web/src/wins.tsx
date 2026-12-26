import { go } from './app.tsx'
import { Icon, Loading, count, some, useOffice } from './bits.tsx'
import type { Factor, Verdict, wins } from '../../core/wins.ts'

const said: Record<Verdict, string> = {
  clear: 'Clear difference',
  chance: 'May be chance',
  few: 'Too few students yet',
}
const why: Record<Verdict, string> = {
  clear: 'Chance alone would rarely show such a difference. It still doesn’t say why.',
  chance: 'Such a difference comes up by itself often enough. Don’t change anything because of it.',
  few: 'At least 20 students are needed in each group.',
}
const percent = (won: number, n: number) => (n ? Math.round((won / n) * 100) : 0)
/** The sentence for each, and what to do about it. */
const words: Record<string, { who: [string, string]; todo: string; button?: [string, string] }> = {
  reply: {
    who: ['with an answer within 30 minutes', 'who waited longer or had none'],
    todo: 'Because of this, new students carry a clock for their first 30 minutes on the page Today.',
    button: ['See Today', 'today'],
  },
  talked: {
    who: ['who talked with a counsellor in the first week', 'who only wrote'],
    todo: 'Offer a call in the first answer.',
  },
  visited: {
    who: ['who came to the college in the first two weeks', 'who did not come'],
    todo: 'Invite to the campus early, not at the end.',
    button: ['Write to many', 'students/many'],
  },
  ways: {
    who: ['who used two channels or more', 'with one channel'],
    todo: 'Ask for a second way to reach them.',
  },
}

/** What went together with an application, counted in this office. The numbers stand beside every sentence. */
export function Wins() {
  const { data: d, problem } = useOffice<ReturnType<typeof wins>>('/api/wins')
  if (!d) return <Loading problem={problem} />
  const best = d.factors.find((f) => f.key === d.best)
  return (
    <>
      {d.practice && (
        <p className="notice quietly">
          <span>
            <b>These students are made up.</b> The figures show how this page works. They say nothing about real
            students.
          </span>
        </p>
      )}
      <p className="winshead">
        {best ? (
          <>
            <b>{`${count(best.groups[0].won)} of ${count(best.groups[0].n)}`}</b>
            {` students ${words[best.key]!.who[0]} applied, and `}
            <b>{`${count(best.groups[1].won)} of ${count(best.groups[1].n)}`}</b>
            {` ${words[best.key]!.who[1]}.`}
          </>
        ) : d.students < 40 ? (
          'This page needs about 40 students who arrived at least two weeks ago. Until then there is nothing to say.'
        ) : (
          'No clear difference so far. That is an answer too: nothing here is worth a new rule.'
        )}
      </p>
      <p className="hint">
        {`${some(d.students, 'student')} who arrived two weeks to six months ago. ${count(d.won)} of them applied. Only those known to be 18 or older are counted. Two things that go together: this doesn’t show that one causes the other.`}
      </p>
      <ul className="factors">
        {d.factors.map((f) => (
          <FactorRow key={f.key} f={f} />
        ))}
      </ul>
      <section>
        <h2>Which approved answers bring a reply</h2>
        <p className="hint">
          Did the student write again within two days? Fewer replies can be a good sign, when the answer said
          everything. Read the ones that stand out.
        </p>
        {d.answers.length ? (
          <div className="tablebox">
            <table className="answersused">
              <thead>
                <tr>
                  <th>Answer</th>
                  <th>Sent</th>
                  <th>Wrote again</th>
                  <th>Against the others</th>
                </tr>
              </thead>
              <tbody>
                {d.answers.map((a) => (
                  <tr key={a.topic}>
                    <td>{a.name}</td>
                    <td>{count(a.n)}</td>
                    <td>{`${percent(a.back, a.n)}%`}</td>
                    <td>
                      <span className={`verdict ${a.verdict}`}>
                        {a.verdict === 'clear'
                          ? a.less
                            ? 'Clearly fewer replies'
                            : 'Clearly more replies'
                          : said[a.verdict]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No approved answer has been sent yet.</p>
        )}
      </section>
    </>
  )
}
function FactorRow({ f }: { f: Factor }) {
  const next =
    f.verdict === 'clear' && percent(f.groups[0].won, f.groups[0].n) > percent(f.groups[1].won, f.groups[1].n)
      ? words[f.key]
      : undefined
  return (
    <li>
      <header>
        <h2>{f.title}</h2>
        <span className={`verdict ${f.verdict}`} title={why[f.verdict]}>
          {f.verdict === 'clear' && <Icon name="check" size={16} />}
          {said[f.verdict]}
        </span>
      </header>
      <ul className="bars">
        {f.groups.map((g, i) => (
          <li key={g.name}>
            <span>{g.name}</span>
            <i>
              <b className={i ? 'second' : ''} style={{ width: `${percent(g.won, g.n)}%` }} />
            </i>
            <em>{`${percent(g.won, g.n)}%`}</em>
            <small>{`${count(g.won)} of ${count(g.n)} applied`}</small>
          </li>
        ))}
      </ul>
      <div className="says">
        <p className="hint">
          {why[f.verdict]} {f.careful}
        </p>
        {next && (
          <p className="todo">
            <span>{next.todo}</span>
            {next.button && (
              <button className="small" onClick={() => go(next.button![1])}>
                {next.button[0]}
              </button>
            )}
          </p>
        )}
      </div>
    </li>
  )
}
