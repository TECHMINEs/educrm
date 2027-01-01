import { useState } from 'react'
import type { applicationsOf, pipeline } from '../../core/offers.ts'
import { compareOffers, comparisonText, modes, stateName, type Offer, type State } from '../../core/university.ts'
import { papers } from '../../core/types.ts'
import { rupees } from '../../core/estimate.ts'
import type { Me } from './app.tsx'
import { post } from './door.ts'
import { Dialog, Empty, Icon, Loading, act, count, dateOf, some, useOffice } from './bits.tsx'
import { Letters } from './people.tsx'
import type { Took } from './drafts.ts'
import type { File } from './student.tsx'

export type Application = ReturnType<typeof applicationsOf>[number]
type Listed = Offer & { mark: string }
const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10)
const dayName = (d: string) => dateOf(Date.parse(`${d}T12:00:00+05:30`))
/** What a press does, in the words of whoever presses it. */
const moveName: Record<State, string> = {
  wish: 'Considering',
  draft: 'Prepare the application',
  sent: 'It is handed in',
  correct: 'They want a correction',
  offer: 'The offer came',
  enrolled: 'Enrolled',
  refused: 'They refused',
  withdrawn: 'The family withdrew',
}
const look = (state: State) =>
  state === 'enrolled' || state === 'offer'
    ? 'good'
    : state === 'correct'
      ? 'warn'
      : ['refused', 'withdrawn'].includes(state)
        ? 'gone'
        : ''

/** In the file: every application on its own line, each with its own state and its own next step. */
export function Applications({ s, open, choose }: { s: File; open: (id: number) => void; choose: () => void }) {
  const all = s.applications ?? [],
    now = all.filter((a) => !a.over),
    past = all.filter((a) => a.over)
  const line = (a: Application) => (
    <li key={a.id}>
      <button onClick={() => open(a.id)}>
        <b translate="no">{a.offer.course}</b>
        <span className={`appstate ${look(a.state)}`}>{stateName[a.state]}</span>
        <small translate="no">{a.offer.university}</small>
        {a.next && <small className={a.nextDay! < today() ? 'late' : ''}>{`${a.next}, ${dayName(a.nextDay!)}`}</small>}
      </button>
    </li>
  )
  return (
    <section className="applied">
      <h2>
        Applications{' '}
        <button className="link" onClick={choose}>
          {all.length ? 'Compare or add' : 'Find a university'}
        </button>
      </h2>
      {now.length > 0 ? <ul>{now.map(line)}</ul> : <p>None yet.</p>}
      {past.length > 0 && (
        <details>
          <summary>{some(past.length, 'ended application')}</summary>
          <ul>{past.map(line)}</ul>
        </details>
      )}
    </section>
  )
}

/** Up to three offers beside each other, for the same things and the same year. */
export function Choose({
  s,
  close,
  write,
}: {
  s: File
  close: () => void
  write: (text: string, took: Took[]) => void
}) {
  const { data, problem } = useOffice<Listed[]>('/api/offers'),
    [text, setText] = useState(''),
    [ids, setIds] = useState<number[]>([]),
    [room, setRoom] = useState(false),
    [hindi, setHindi] = useState(s.language === 'Hindi')
  if (!data)
    return (
      <Dialog title="Universities" close={close} wide>
        <Loading problem={problem} />
      </Dialog>
    )
  const words = text.toLowerCase().split(/\s+/).filter(Boolean),
    // The course of the student comes first, and then whatever was typed.
    list = data
      .filter((x) => words.every((w) => `${x.course} ${x.university} ${modes[x.mode]}`.toLowerCase().includes(w)))
      .sort((a, b) => Number(b.course === s.course) - Number(a.course === s.course)),
    chosen = data.filter((x) => ids.includes(x.id)),
    side = compareOffers(chosen, room, Date.now()),
    first = s.name.split(' ')[0]!,
    has = (x: Offer) =>
      s.applications?.some((a) => !a.over && a.offer.university === x.university && a.offer.course === x.course)
  const sum = (n: number | null) => (n === null ? 'not known' : rupees(n))
  return (
    <Dialog title={`Universities for ${first}`} close={close} wide>
      {!data.length ? (
        <Empty>No university is entered yet. A manager does that under Settings, Universities.</Empty>
      ) : (
        <>
          <label className="find">
            <Icon name="search" />
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Course, university, or online"
              aria-label="Find an offer"
            />
          </label>
          <ul className="offerlist">
            {list.slice(0, 12).map((x) => (
              <li key={x.id}>
                <label className="tick">
                  <input
                    type="checkbox"
                    checked={ids.includes(x.id)}
                    disabled={!ids.includes(x.id) && ids.length > 2}
                    onChange={(e) => setIds(e.target.checked ? [...ids, x.id] : ids.filter((i) => i !== x.id))}
                  />
                  <span translate="no">
                    <b>{x.course}</b> {x.university}
                    <small>{`${modes[x.mode]}${x.intake ? `, ${x.intake}` : ''}`}</small>
                  </span>
                </label>
                {has(x) ? (
                  <small>In the file</small>
                ) : (
                  <button
                    className="small"
                    onClick={() =>
                      void act(() => post(`/api/students/${s.id}/wish`, { offer: x.id }), 'It stands in the file')
                    }
                  >
                    Add
                  </button>
                )}
              </li>
            ))}
          </ul>
          {list.length > 12 && <p className="hint">{`${list.length - 12} more. Type a few letters.`}</p>}
          {!list.length && <Empty>Nothing fits.</Empty>}
          {side.length > 0 ? (
            <>
              <div className="tablebox" role="region" aria-label="Side by side" tabIndex={0}>
                <table className="sidebyside">
                  <thead>
                    <tr>
                      <td />
                      {side.map((x) => (
                        <th key={x.id} translate="no">
                          {x.course}
                          <small>{x.university}</small>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        ['Fee, first year', (x) => sum(x.fee)],
                        ['Other charges', (x) => sum(x.other)],
                        ...(room
                          ? [['Room', (x: Offer) => (x.mode === 'campus' ? sum(x.room) : 'no room needed')] as const]
                          : []),
                        [
                          'Together',
                          (x) =>
                            x.stale
                              ? 'ask again'
                              : x.total === null
                                ? 'not known'
                                : `${x.complete ? '' : 'at least '}${rupees(x.total)}`,
                        ],
                        ['Deposit, comes back', (x) => (x.deposit ? rupees(x.deposit) : '–')],
                        ['Last day', (x) => (x.lastDay ? dayName(x.lastDay) : 'not known')],
                        ['Known from', (x) => `${x.source}, holds until ${dayName(x.validUntil)}`],
                      ] as [string, (x: (typeof side)[number]) => string][]
                    ).map(([name, of]) => (
                      <tr key={name} className={name === 'Together' ? 'sum' : ''}>
                        <th scope="row">{name}</th>
                        {side.map((x) => (
                          <td key={x.id} className={x.stale ? 'stale' : ''}>
                            {of(x)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="row">
                <label className="tick">
                  <input type="checkbox" checked={room} onChange={(e) => setRoom(e.target.checked)} />
                  With a room
                </label>
                <label className="tick">
                  <input type="checkbox" checked={hindi} onChange={(e) => setHindi(e.target.checked)} />
                  Message in Hindi
                </label>
              </div>
              <div className="foot">
                <button
                  className="main"
                  disabled={side.every((x) => x.stale)}
                  onClick={() => {
                    write(
                      comparisonText(side, first.startsWith('New') ? '' : first, room, hindi),
                      chosen.filter((x) => x.mark).map((x) => ({ topic: `offer:${x.id}`, mark: x.mark })),
                    )
                    close()
                  }}
                >
                  Put it into the message
                </button>
              </div>
            </>
          ) : (
            <p className="hint">Tick up to three to see them side by side.</p>
          )}
        </>
      )}
    </Dialog>
  )
}

const shareable = ['name', 'phone', 'email', 'date of birth', ...papers]
/** One application: where it stands, what the university may get, what is done, and what comes next. */
export function ApplicationView({ s, a, close }: { s: File; a: Application; close: () => void }) {
  const [ending, setEnding] = useState<State | ''>(''),
    [reason, setReason] = useState(''),
    [step, setStep] = useState(a.next ?? ''),
    [day, setDay] = useState(a.nextDay ?? today()),
    [what, setWhat] = useState<string[]>(['name']),
    [how, setHow] = useState('desk'),
    [until, setUntil] = useState(a.offer.lastDay || a.offer.validUntil)
  const first = s.name.split(' ')[0]!,
    send = (b: object, done: string) => act(() => post(`/api/students/${s.id}/application`, { id: a.id, ...b }), done),
    move = (to: State) =>
      ['refused', 'withdrawn'].includes(to) ? setEnding(to) : void send({ do: 'move', to }, `${stateName[to]}`),
    main = a.may.find((x) => !['refused', 'withdrawn', 'correct'].includes(x)),
    seen = a.steps.find((x) => x.key === 'confirmed')?.state === 'seen',
    /** Said before somebody presses in vain. */
    lacks =
      main === 'sent' && !a.share?.stands
        ? `First write down that ${a.offer.university} may get the data.`
        : main === 'enrolled' && !seen
          ? 'First somebody has to have seen the confirmation of the university.'
          : ''
  return (
    <Dialog title={`${a.offer.course}, ${a.offer.university}`} close={close} wide still>
      <p className="appfacts">
        <span className={`appstate ${look(a.state)}`}>{stateName[a.state]}</span>
        <span>{`since ${dateOf(a.stateAt)}`}</span>
        <span>
          {[modes[a.offer.mode], a.offer.intake, a.offer.lastDay && `last day ${dayName(a.offer.lastDay)}`]
            .filter(Boolean)
            .join(', ')}
        </span>
      </p>
      {a.reason && <p>{a.reason}</p>}
      {a.newer && (
        <p className="notice quietly">
          The university has new figures since. This application keeps the ones that it was made with.
        </p>
      )}
      {!a.over && (
        <>
          <div className="row moves2">
            {a.may.map((to) => (
              <button
                key={to}
                className={to === main ? 'main' : ''}
                disabled={to === main && Boolean(lacks)}
                onClick={() => move(to)}
              >
                {moveName[to]}
              </button>
            ))}
          </div>
          {lacks && <p className="hint">{lacks}</p>}
          {ending && (
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault()
                void send({ do: 'move', to: ending, reason }, stateName[ending]).then((ok) => ok && setEnding(''))
              }}
            >
              <input
                autoFocus
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                aria-label="Why it ends"
                placeholder="Why, in a few words"
              />
              <button className="main">Write it down</button>
              <button type="button" onClick={() => setEnding('')}>
                Cancel
              </button>
            </form>
          )}
        </>
      )}
      <section>
        <h3>What the university may get</h3>
        {a.share?.stands ? (
          <div className="notice quietly">
            <Icon name="check" />
            <p>
              <b>{a.share.what.join(', ')}</b>{' '}
              <span>{`until ${dayName(a.share.until)}${a.share.used ? `. Handed over ${dateOf(a.share.used)}` : ''}`}</span>
            </p>
            <button onClick={() => void send({ do: 'stop' }, 'Nothing more goes there')}>They took it back</button>
          </div>
        ) : a.over ? (
          <p className="hint">{a.share?.used ? `Handed over ${dateOf(a.share.used)}.` : 'Nothing was handed over.'}</p>
        ) : (
          <form
            className="sharing"
            onSubmit={(e) => {
              e.preventDefault()
              void send({ do: 'share', what, how, until }, 'The yes is written down')
            }}
          >
            <p>
              {a.share?.ended
                ? 'They took their yes back. A new one is needed before anything more goes there.'
                : `Ask ${s.under18 ? 'the parent' : first}: what may ${a.offer.university} get? A yes for one university is no yes for another.`}
            </p>
            <div className="ticks">
              {shareable.map((x) => (
                <label key={x} className="tick">
                  <input
                    type="checkbox"
                    checked={what.includes(x)}
                    onChange={(e) => setWhat(e.target.checked ? [...what, x] : what.filter((y) => y !== x))}
                  />
                  {x[0]!.toUpperCase() + x.slice(1)}
                </label>
              ))}
            </div>
            <div className="row">
              <label>
                How they agreed
                <select value={how} onChange={(e) => setHow(e.target.value)}>
                  <option value="desk">At the desk</option>
                  <option value="phone">On the phone</option>
                  <option value="message">In a message</option>
                  <option value="form">On a signed form</option>
                </select>
              </label>
              <label>
                Until
                <input type="date" required min={today()} value={until} onChange={(e) => setUntil(e.target.value)} />
              </label>
              <button disabled={!what.length}>Write down the yes</button>
            </div>
          </form>
        )}
      </section>
      <section>
        <h3>Steps</h3>
        <ul className="appsteps">
          {a.steps.map((x) => (
            <li key={x.key} data-state={x.state}>
              <span>
                {x.name}
                {x.at && x.state !== 'open' && <small>{`${x.by ?? ''}, ${dateOf(x.at)}`}</small>}
              </span>
              <select
                aria-label={x.name}
                value={x.state}
                disabled={a.over}
                onChange={(e) => void send({ do: 'step', step: x.key, state: e.target.value }, 'Noted')}
              >
                <option value="open">Not yet</option>
                <option value="said">The family says so</option>
                <option value="seen">I have seen it</option>
              </select>
            </li>
          ))}
        </ul>
        {a.steps.some((x) => x.key === 'deb') && (
          <p className="hint">
            The student makes the ABC ID and the DEB ID on the government’s own pages. Never ask for a password or a
            code.
          </p>
        )}
      </section>
      {!a.over && (
        <section>
          <h3>Next step</h3>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              void send({ do: 'plan', step, day }, 'It comes up on that day')
            }}
          >
            <input
              value={step}
              onChange={(e) => setStep(e.target.value)}
              aria-label="Next step of this application"
              placeholder="Send the corrected marksheet"
            />
            <input
              type="date"
              required
              value={day}
              onChange={(e) => setDay(e.target.value)}
              aria-label="By which day"
            />
            <button disabled={!step.trim()}>Save</button>
            {a.next && (
              <button
                type="button"
                onClick={() => {
                  setStep('')
                  void send({ do: 'plan', step: '', day: '' }, 'Done')
                }}
              >
                Done
              </button>
            )}
          </form>
        </section>
      )}
      <details>
        <summary>How it went</summary>
        <ol className="appstory">
          {a.story.map((x, i) => (
            <li key={i}>
              {`${stateName[x.state]}, ${dateOf(x.at)}`}
              {x.by && <small>{x.by}</small>}
            </li>
          ))}
        </ol>
      </details>
    </Dialog>
  )
}

/** All applications of the office: how many stand where, and which ones wait for somebody. */
export function ApplicationsPage({ me }: { me: Me }) {
  const [university, setUniversity] = useState(''),
    { data: d, problem } = useOffice<ReturnType<typeof pipeline>>(
      `/api/applications${university ? `?university=${encodeURIComponent(university)}` : ''}`,
    )
  if (!d) return <Loading problem={problem} />
  return (
    <div className="page">
      <header className="title">
        <h1>Applications</h1>
        <p>{`${some(d.applications, 'application')} of ${some(d.students, 'student')}`}</p>
        {d.universities.length > 1 && (
          <select value={university} aria-label="University" onChange={(e) => setUniversity(e.target.value)}>
            <option value="">Every university</option>
            {d.universities.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        )}
      </header>
      <ul className="appline" aria-label="How they stand">
        {d.states.map((x) => (
          <li key={x.state} className={x.count ? '' : 'none'}>
            <span>{x.name}</span>
            <b>{count(x.count)}</b>
          </li>
        ))}
      </ul>
      {d.rows.length ? (
        <ul className="approws">
          {d.rows.map((r) => (
            <li key={r.id}>
              <a href={`#/${me.person.role === 'counsellor' ? 'today' : 'students'}/${r.student.id}`}>
                <Letters name={r.student.name} id={r.student.id} size={32} />
                <span className="whom">
                  <b translate="no">{r.student.name}</b>
                  <small translate="no">{r.about}</small>
                </span>
                <span className={`appstate ${look(r.state)}`}>{stateName[r.state]}</span>
                <span className="waitsfor">
                  {r.next ? (
                    <span className={r.late ? 'due late' : ''}>{`${r.next}, ${dayName(r.nextDay!)}`}</span>
                  ) : (
                    (r.blocked ?? 'Nothing is in the way')
                  )}
                  <small>
                    {[`${stateName[r.state]} since ${dateOf(r.stateAt)}`, r.lastDay && `last day ${dayName(r.lastDay)}`]
                      .filter(Boolean)
                      .join(', ')}
                  </small>
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No application is under way.</Empty>
      )}
      <p className="hint">Somebody can have several applications, so students and applications are counted apart.</p>
    </div>
  )
}
