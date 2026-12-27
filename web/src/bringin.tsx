import { useState } from 'react'
import { post } from './door.ts'
import { Dialog, refresh, some } from './bits.tsx'

/** Reads what a spreadsheet gives when it is copied or saved as CSV: commas, semicolons or tabs, with quotes. */
export function readTable(text: string): string[][] {
  const first = text.split('\n')[0] ?? '',
    mark = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0]!
  const rows: string[][] = [[]]
  let cell = '',
    quoted = false
  const end = () => {
    rows.at(-1)!.push(cell.trim())
    cell = ''
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === mark) end()
    else if (c === '\n') {
      end()
      rows.push([])
    } else if (c !== '\r') cell += c
  }
  end()
  return rows.filter((r) => r.some(Boolean))
}
const columns: Record<string, RegExp> = {
  name: /name|नाम/i,
  phone: /phone|mobile|contact|number|फ़ोन|फोन/i,
  email: /mail/i,
  course: /course|program|stream/i,
  city: /city|town|district|location/i,
  language: /lang/i,
}
/** The father's number isn't the student's, and his name isn't theirs. */
const family = /father|mother|parent|guardian|sibling|emergency|पिता|माता|अभिभावक/i
const ways = [
  ['whatsapp', 'WhatsApp'],
  ['call', 'Call'],
  ['sms', 'SMS'],
  ['email', 'Email'],
] as const

export function BringIn({ close }: { close: () => void }) {
  const [text, setText] = useState(''),
    [list, setList] = useState(''),
    [allowed, setAllowed] = useState<string[]>([]),
    [sure, setSure] = useState(false),
    [done, setDone] = useState<{ added: number; known: number; unusable: string[] } | null>(null),
    [busy, setBusy] = useState(0),
    [problem, setProblem] = useState('')
  const table = readTable(text),
    head = table[0] ?? [],
    where = Object.fromEntries(
      Object.entries(columns).map(([k, r]) => [k, head.findIndex((h) => r.test(h) && !family.test(h))]),
    ) as Record<string, number>
  // "Parent's name" must not win over "Name".
  const exact = head.findIndex((h) => /^(?:student(?:'s)? |full )?name$/i.test(h))
  if (exact >= 0) where.name = exact
  const last = head.findIndex((h) => /^(?:last ?name|surname)$/i.test(h))
  const good = where.name! >= 0 && (where.phone! >= 0 || where.email! >= 0),
    rows = good
      ? table.slice(1).map((r) =>
          Object.fromEntries(
            Object.entries(where)
              .filter(([, i]) => i >= 0)
              .map(([k, i]) => [
                k,
                k === 'name' && last >= 0 && last !== i ? `${r[i] ?? ''} ${r[last] ?? ''}`.trim() : (r[i] ?? ''),
              ]),
          ),
        )
      : []
  const bring = async () => {
    const sum = { added: 0, known: 0, unusable: [] as string[] }
    try {
      for (let i = 0; i < rows.length; i += 100) {
        setBusy(i + 1)
        const r = await post('/api/list', { list, allowed, rows: rows.slice(i, i + 100) })
        sum.added += r.added
        sum.known += r.known
        sum.unusable.push(...r.unusable)
      }
      setDone(sum)
      refresh()
    } catch (e) {
      setProblem((e as Error).message)
    }
    setBusy(0)
  }
  if (done)
    return (
      <Dialog title={`${some(done.added, 'student')} came in`} close={close}>
        <p>
          {done.known ? `${some(done.known, 'person was', 'people were')} known already and stayed as they are. ` : ''}
          Each new one has a counsellor now, if there was room.
        </p>
        {done.unusable.length > 0 && (
          <p className="hint">
            Without a usable phone number or email: {done.unusable.slice(0, 8).join(', ')}
            {done.unusable.length > 8 ? ` and ${done.unusable.length - 8} more` : ''}.
          </p>
        )}
        <button className="main" onClick={close}>
          Good
        </button>
      </Dialog>
    )
  return (
    <Dialog title="Bring in a list" close={close} wide>
      <p>
        From a school fair, a portal or a spreadsheet. The first line names the columns: name, phone, email, course,
        city, language.
      </p>
      <textarea
        rows={6}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="The list"
        placeholder={'Name, Phone, Course, City\nTara Menon, 98003 11111, BBA, Kochi'}
      />
      <label>
        Or choose a CSV file
        <input
          type="file"
          accept=".csv,.tsv,.txt,text/csv"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (f && f.size < 5e6) setText(await f.text())
          }}
        />
      </label>
      {text && (
        <p className={good ? 'hint' : 'problem'}>
          {good
            ? `${some(rows.length, 'student')} found, with ${Object.entries(where)
                .filter(([, i]) => i >= 0)
                .map(([k]) => k)
                .join(', ')}.`
            : 'The first line needs “name”, and “phone” or “email”.'}
        </p>
      )}
      {rows.length > 0 && (
        <table className="peek" translate="no">
          <thead>
            <tr>
              {Object.keys(rows[0]!).map((k) => (
                <th key={k}>{k[0]!.toUpperCase() + k.slice(1)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 3).map((r, i) => (
              <tr key={i}>
                {Object.entries(r).map(([k, x]) => (
                  <td key={k}>{x || '–'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <label>
        Where does it come from?
        <input value={list} onChange={(e) => setList(e.target.value)} placeholder="School fair, Rewari, 20 December" />
      </label>
      <fieldset>
        <legend>These students agreed to be contacted by</legend>
        {ways.map(([k, t]) => (
          <label key={k} className="tick">
            <input
              type="checkbox"
              checked={allowed.includes(k)}
              onChange={(e) => setAllowed(e.target.checked ? [...allowed, k] : allowed.filter((x) => x !== k))}
            />
            {t}
          </label>
        ))}
      </fieldset>
      <label className="tick">
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />I can show that they agreed.
        This is written in the log.
      </label>
      {problem && <p className="problem">{problem}</p>}
      <div className="foot">
        <button
          className="main"
          disabled={!rows.length || !list.trim() || !allowed.length || !sure || busy > 0}
          onClick={() => void bring()}
        >
          {busy ? `At ${busy} of ${rows.length}` : 'Bring them in'}
        </button>
      </div>
    </Dialog>
  )
}
