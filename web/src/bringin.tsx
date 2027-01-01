import { useRef, useState } from 'react'
import { cleanEmail, cleanPhone, mask } from '../../core/hide.ts'
import { readList, type ListRow, type Read } from '../../core/list.ts'
import { go } from './app.tsx'
import { post } from './door.ts'
import { Dialog, Icon, count, refresh, some } from './bits.tsx'

const ways = [
  ['whatsapp', 'WhatsApp'],
  ['call', 'Call'],
  ['sms', 'SMS'],
  ['email', 'Email'],
] as const
type Outcome = {
  added: number
  known: number
  unusable: string[]
  nameless: number[]
  noWay: string[]
  noYes: string[]
  family: number
  otherCourse: { id: number; ref: string; name: string; here: string; there: string }[]
}
const nothing = (): Outcome => ({
  added: 0,
  known: 0,
  unusable: [],
  nameless: [],
  noWay: [],
  noYes: [],
  family: 0,
  otherCourse: [],
})
const biggest = 5e6
const columnName: Record<string, string> = {
  name: 'Name',
  phone: 'Phone',
  email: 'Email',
  course: 'Course',
  city: 'City',
  language: 'Language',
  agreed: 'Agreed',
}
/** The manager checks that the right columns were found. For that, nobody needs a whole number. */
const covered = (k: string, x: string) => {
  const real = k === 'phone' ? cleanPhone(x) : k === 'email' ? cleanEmail(x) : null
  if (k !== 'phone' && k !== 'email') return x
  return real ? mask(k, real) : x ? 'can’t be read' : ''
}

/** A list belongs to one choice of a file. As soon as another one is chosen, nothing of the one before can still be brought in: no row, no permission, no tick. */
export function BringIn({ close }: { close: () => void }) {
  const [source, setSource] = useState<{ name: string; read: Read } | null>(null),
    [typed, setTyped] = useState(''),
    [reading, setReading] = useState(''),
    [list, setList] = useState(''),
    [allowed, setAllowed] = useState<string[]>([]),
    /** What would happen, worked out by the office. It holds for exactly these rows, this source and these permissions. */
    [seen, setSeen] = useState<Outcome | null>(null),
    [sure, setSure] = useState(false),
    [at, setAt] = useState(0),
    [sum, setSum] = useState<Outcome>(nothing),
    [done, setDone] = useState(false),
    [busy, setBusy] = useState(false),
    [problem, setProblem] = useState('')
  const turn = useRef(0),
    rows: ListRow[] = source?.read.rows ?? [],
    /** Part of it is in. From here on the same list goes on, or somebody closes the window. */
    begun = at > 0
  const startAgain = () => {
    turn.current++
    setSource(null)
    setTyped('')
    setReading('')
    setList('')
    setAllowed([])
    setSeen(null)
    setSure(false)
    setAt(0)
    setSum(nothing())
    setProblem('')
    return turn.current
  }
  const take = (name: string, text: string) => {
    const read = readList(text)
    if (!read.good) return setProblem('The first line needs “name”, and “phone” or “email”.')
    if (!read.rows.length) return setProblem('There is no student in this list.')
    setProblem('')
    setSource({ name, read })
  }
  const choose = async (f: File | undefined) => {
    if (!f) return
    const mine = startAgain()
    if (f.size > biggest)
      return setProblem(`${f.name} is larger than 5 MB, so it was not read. The list before it is gone too.`)
    setReading(f.name)
    try {
      const text = await f.text()
      // A slow file that was chosen before another one comes too late.
      if (turn.current !== mine) return
      setReading('')
      take(f.name, text)
    } catch {
      if (turn.current !== mine) return
      setReading('')
      setProblem(`${f.name} could not be read. Nothing was taken from it.`)
    }
  }
  const changed = (f: () => void) => {
    f()
    setSeen(null)
    setSure(false)
  }
  const look = async () => {
    const mine = turn.current
    setBusy(true)
    setProblem('')
    try {
      const r = await post<Outcome>('/api/list', { list, allowed, rows, trial: true })
      if (turn.current === mine) setSeen(r)
    } catch (e) {
      setProblem((e as Error).message)
    }
    setBusy(false)
  }
  const bring = async () => {
    setBusy(true)
    setProblem('')
    let all = sum,
      i = at
    try {
      for (; i < rows.length; i += 100) {
        const r = await post<Outcome>('/api/list', { list, allowed, rows: rows.slice(i, i + 100) })
        all = {
          added: all.added + r.added,
          known: all.known + r.known,
          unusable: [...all.unusable, ...r.unusable],
          nameless: [...all.nameless, ...r.nameless.map((n) => n + i)],
          noWay: [...all.noWay, ...r.noWay],
          noYes: [...all.noYes, ...r.noYes],
          family: all.family + r.family,
          otherCourse: [...all.otherCourse, ...r.otherCourse],
        }
        setSum(all)
        setAt(i + 100)
      }
      setDone(true)
    } catch (e) {
      setProblem(
        `${(e as Error).message} ${i ? `The first ${count(i)} rows are in.` : 'Nothing is in yet.'} You can go on from there: nobody comes in twice.`,
      )
    }
    refresh()
    setBusy(false)
  }
  if (done)
    return (
      <Dialog title={`${some(sum.added, 'student')} came in`} close={close}>
        <Outcomes r={sum} of={rows.length} past close={close} />
        <p className="hint">Each new one has a counsellor now, if there was room.</p>
        <button className="main" onClick={close}>
          Good
        </button>
      </Dialog>
    )
  return (
    <Dialog title="Bring in a list" close={close} wide>
      {!source ? (
        <>
          <p>
            From a school fair, a portal or a spreadsheet. The first line names the columns: name, phone, email, course,
            city, language. A column “agreed” counts for each student.
          </p>
          <label>
            Choose a CSV file
            <input
              type="file"
              accept=".csv,.tsv,.txt,text/csv"
              onChange={(e) => {
                const f = e.target.files?.[0]
                // The same file can be chosen again after it was corrected.
                e.target.value = ''
                void choose(f)
              }}
            />
          </label>
          {reading && <p role="status">{`Reading ${reading}…`}</p>}
          <label>
            Or paste it here
            <textarea
              rows={5}
              value={typed}
              onChange={(e) => {
                turn.current++
                setReading('')
                setProblem('')
                setTyped(e.target.value)
              }}
              aria-label="The list"
              placeholder={'Name, Phone, Course, City\nTara Menon, 98003 11111, BBA, Kochi'}
            />
          </label>
          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
          <div className="foot">
            <button className="main" disabled={!typed.trim()} onClick={() => take('Pasted list', typed)}>
              Read this list
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="taken">
            <Icon name="note" size={18} />
            <b translate="no">{source.name}</b>
            <span>{`${some(rows.length, 'student')}, with ${source.read.has.map((k) => columnName[k]!.toLowerCase()).join(', ')}`}</span>
            {!begun && (
              <button className="link" disabled={busy} onClick={startAgain}>
                Take another list
              </button>
            )}
          </p>
          <table className="peek" translate="no">
            <thead>
              <tr>
                {source.read.has.map((k) => (
                  <th key={k}>{columnName[k]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 3).map((r, i) => (
                <tr key={i}>
                  {source.read.has.map((k) => (
                    <td key={k}>{covered(k, r[k] ?? '') || '–'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 3 && (
            <p className="hint">{`The first three of ${count(rows.length)}. Numbers and addresses are covered here too.`}</p>
          )}
          <fieldset className="plainset" disabled={busy || begun}>
            <label>
              Where does it come from?
              <input
                value={list}
                onChange={(e) => changed(() => setList(e.target.value))}
                placeholder="School fair, Rewari, 20 December"
              />
            </label>
            <fieldset>
              <legend>
                {source.read.has.includes('agreed')
                  ? 'A “yes” in this list means'
                  : 'These students agreed to be contacted by'}
              </legend>
              {ways.map(([k, t]) => (
                <label key={k} className="tick">
                  <input
                    type="checkbox"
                    checked={allowed.includes(k)}
                    onChange={(e) =>
                      changed(() => setAllowed(e.target.checked ? [...allowed, k] : allowed.filter((x) => x !== k)))
                    }
                  />
                  {t}
                </label>
              ))}
            </fieldset>
          </fieldset>
          {seen && !begun && <Outcomes r={seen} of={rows.length} close={close} />}
          {begun && !busy && (
            <p role="status">{`${count(Math.min(at, rows.length))} of ${count(rows.length)} rows are done.`}</p>
          )}
          {seen && seen.added > 0 && !begun && (
            <label className="tick">
              <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
              {`I can show that ${seen.added === 1 ? 'this student' : `these ${count(seen.added)} students`} agreed. This is written in the log.`}
            </label>
          )}
          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
          <div className="foot">
            {begun || seen ? (
              <button
                className="main"
                disabled={busy || (!begun && (!sure || !seen?.added))}
                onClick={() => void bring()}
              >
                {busy
                  ? `At ${count(Math.min(at + 1, rows.length))} of ${count(rows.length)}`
                  : begun
                    ? 'Go on'
                    : seen!.added
                      ? `Bring in ${some(seen!.added, 'student')}`
                      : 'Nobody new to bring in'}
              </button>
            ) : (
              <button className="main" disabled={busy || !list.trim() || !allowed.length} onClick={() => void look()}>
                {busy ? 'Looking…' : 'See what would happen'}
              </button>
            )}
          </div>
        </>
      )}
    </Dialog>
  )
}

const few = (names: (string | number)[]) =>
  `${names.slice(0, 6).join(', ')}${names.length > 6 ? ` and ${count(names.length - 6)} more` : ''}`
/** Every row has one line here, and the lines together are the list. */
function Outcomes({ r, of, past, close }: { r: Outcome; of: number; past?: boolean; close: () => void }) {
  const lines: [number, string, string][] = [
    [
      r.added,
      past ? 'came in as new' : 'are new',
      r.family
        ? `${some(r.family, 'shares', 'share')} a phone or address with somebody else, and ${r.family === 1 ? 'has an own file' : 'each has an own file'}`
        : '',
    ],
    [r.known, 'known already', 'They stay as they are'],
    [r.nameless.length, 'without a name', `Left out. Row ${few(r.nameless)}`],
    [r.unusable.length, 'without a phone number or address that can be read', `Left out. ${few(r.unusable)}`],
    [r.noWay.length, 'without a contact for what they agreed to', `Left out. ${few(r.noWay)}`],
    [r.noYes.length, 'without a clear yes in the list', `Left out. ${few(r.noYes)}`],
  ]
  return (
    <section className="rowsof" aria-label="What happens with this list" role="status">
      <ul>
        {lines
          .filter(([n], i) => n || !i)
          .map(([n, what, more]) => (
            <li key={what}>
              <b>{count(n)}</b>
              <span>
                {what}
                {more && <small translate="no">{more}</small>}
              </span>
            </li>
          ))}
        <li className="sum">
          <b>{count(of)}</b>
          <span>rows in the list</span>
        </li>
      </ul>
      {r.otherCourse.length > 0 && (
        <div className="notice quietly">
          <p>
            <b>{`${some(r.otherCourse.length, 'known student is', 'known students are')} on this list for another course.`}</b>{' '}
            <span>Nothing changes by itself. It is written in the file, for the counsellor to ask.</span>
          </p>
          <ul>
            {r.otherCourse.slice(0, 6).map((s) => (
              <li key={s.id}>
                <button
                  className="link"
                  translate="no"
                  onClick={() => {
                    close()
                    go(`students/${s.id}`)
                  }}
                >
                  {s.name}
                </button>{' '}
                <small>{`${s.here} here, ${s.there} on the list`}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
