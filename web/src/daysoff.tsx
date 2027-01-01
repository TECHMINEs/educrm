import { useEffect, useState } from 'react'
import { post } from './door.ts'
import { Dialog, Icon, act, clockTime, dateOf, some, type Brief } from './bits.tsx'
import { Desk } from './people.tsx'
import { go } from './app.tsx'

export type Leave = { id: number; person: number; from: string; to: string; part: '' | 'first' | 'second' }
type Seen = { students: (Brief & { appointment: boolean })[]; others: string[] }
const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10)
const inWords = (day: string) => dateOf(Date.parse(`${day}T12:00:00+05:30`))
export const spanOf = (l: Omit<Leave, 'id' | 'person'>) =>
  `${inWords(l.from)}${l.to === l.from ? '' : ` to ${inWords(l.to)}`}${l.part ? (l.part === 'first' ? ', until 1:30 PM' : ', from 1:30 PM') : ''}`

/** Days off of the team. Before they are saved, the team lead sees what was agreed with families on those days. */
export function DaysOff({
  people,
  leave,
  start,
  close,
}: {
  people: { id: number; name: string }[]
  leave: Leave[]
  start: number
  close: () => void
}) {
  const [person, setPerson] = useState(start || (people[0]?.id ?? 0)),
    [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [part, setPart] = useState<Leave['part']>(''),
    [seen, setSeen] = useState<Seen | null>(null),
    [problem, setProblem] = useState('')
  const plan = { person, from, to: to || from, part: to && to !== from ? '' : part },
    name = (id: number) => people.find((p) => p.id === id)?.name ?? ''
  useEffect(() => {
    setSeen(null)
    setProblem('')
    if (!person || !from) return
    let on = true
    void post<Seen>('/api/leave', { ...plan, trial: true }).then(
      (r) => on && setSeen(r),
      (e) => on && setProblem((e as Error).message),
    )
    return () => {
      on = false
    }
  }, [person, from, to, part])
  return (
    <Dialog title="Days off" close={close}>
      {leave.length > 0 && (
        <ul className="plainlist offs">
          {leave.map((l) => (
            <li key={l.id}>
              <Desk name={name(l.person)} id={l.person} size={28} />
              <b translate="no">{name(l.person)}</b>
              <span>{spanOf(l)}</span>
              <button
                className="link"
                onClick={() => void act(() => post(`/api/leave/${l.id}/cancel`, {}), 'Taken back')}
              >
                Take back
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="grid"
        onSubmit={(e) => {
          e.preventDefault()
          void act(() => post('/api/leave', plan), 'Written down').then((ok) => {
            if (!ok) return
            setFrom('')
            setTo('')
            setPart('')
          })
        }}
      >
        <label className="all">
          Who
          <select value={person} onChange={(e) => setPerson(Number(e.target.value))}>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          First day
          <input type="date" required min={today()} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          Last day
          <input type="date" min={from || today()} value={to || from} onChange={(e) => setTo(e.target.value)} />
        </label>
        {from && (!to || to === from) && (
          <label className="all">
            How long
            <select value={part} onChange={(e) => setPart(e.target.value as Leave['part'])}>
              <option value="">The whole day</option>
              <option value="first">Until 1:30 PM</option>
              <option value="second">From 1:30 PM</option>
            </select>
          </label>
        )}
        {seen && (
          <div className="all" role="status">
            {seen.students.length ? (
              <>
                <p>
                  <b>{`${some(seen.students.length, 'student counts', 'students count')} on ${name(person).split(' ')[0]} then.`}</b>{' '}
                  <span>Nothing moves by itself. Ask for another time, or give them to a colleague.</span>
                </p>
                <ul className="plainlist">
                  {seen.students.slice(0, 8).map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        className="link"
                        translate="no"
                        onClick={() => {
                          close()
                          go(`students/${s.id}`)
                        }}
                      >
                        {s.name}
                      </button>
                      <span>{`${s.nextStep}, ${dateOf(s.nextAt!)}, ${clockTime(s.nextAt!)}`}</span>
                      {s.appointment && <small>Agreed</small>}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="hint">Nothing is planned on these days.</p>
            )}
            {seen.others.length > 0 && <p className="hint">{`Also off then: ${seen.others.join(', ')}.`}</p>}
          </div>
        )}
        {problem && <p className="problem all">{problem}</p>}
        <button className="main" disabled={!person || !from || Boolean(problem)}>
          <Icon name="check" size={16} />
          Write it down
        </button>
      </form>
      <p className="hint">
        On a day off, nobody new comes to them and no hour is offered. Afterwards their students are still theirs,
        unless somebody gave them to a colleague.
      </p>
    </Dialog>
  )
}
