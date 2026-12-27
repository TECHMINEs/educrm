import { useState, type FormEvent } from 'react'
import { go, type Me } from './app.tsx'
import { post } from './door.ts'
import { Dialog, refresh } from './bits.tsx'

export const languages = [
  'Hindi',
  'English',
  'Punjabi',
  'Bengali',
  'Tamil',
  'Telugu',
  'Kannada',
  'Malayalam',
  'Marathi',
  'Gujarati',
  'Urdu',
]
export function WalkIn({ me, close }: { me: Me; close: () => void }) {
  const [f, set] = useState({
      name: '',
      phone: '',
      course: me.courses[0] ?? '',
      city: '',
      language: 'Hindi',
      note: '',
      // Not asked stays not asked.
      under18: null as boolean | null,
      parentPhone: '',
      allowed: [] as string[],
    }),
    [problem, setProblem] = useState(''),
    [done, setDone] = useState<any>(null)
  const put = (x: Partial<typeof f>) => set((o) => ({ ...o, ...x }))
  const save = async (e: FormEvent) => {
    e.preventDefault()
    try {
      setDone(await post('/api/students', f))
      refresh()
    } catch (x) {
      setProblem((x as Error).message)
    }
  }
  if (done)
    return (
      <Dialog title={`${f.name} is in`} close={close}>
        <p>
          <i>{`${done.created ? 'New file' : 'Already known: added to the file'} ${done.ref}.`}</i>{' '}
          <i>
            {done.owner ? `Please send them to ${done.owner}.` : 'Nobody has room right now. The team lead sees it.'}
          </i>
        </p>
        {done.why && <p className="hint">{`Why: ${done.why}.`}</p>}
        {done.mine && (
          <button
            className="main"
            onClick={() => {
              close()
              go(`today/${done.id}`)
            }}
          >
            Open the file
          </button>
        )}
      </Dialog>
    )
  return (
    <Dialog title="Someone walked in" close={close}>
      <form className="grid" onSubmit={save}>
        <label>
          Name
          <input autoFocus required value={f.name} onChange={(e) => put({ name: e.target.value })} />
        </label>
        <label>
          Phone
          <input
            required
            inputMode="tel"
            value={f.phone}
            onChange={(e) => put({ phone: e.target.value })}
            placeholder="10 digits"
          />
        </label>
        <label>
          Course
          <select value={f.course} onChange={(e) => put({ course: e.target.value })}>
            {me.courses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label>
          City
          <input value={f.city} onChange={(e) => put({ city: e.target.value })} />
        </label>
        <label>
          Likes to speak
          <select value={f.language} onChange={(e) => put({ language: e.target.value })}>
            {languages.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          What do they want?
          <input value={f.note} onChange={(e) => put({ note: e.target.value })} />
        </label>
        <fieldset>
          <legend>May we contact them by</legend>
          {(
            [
              ['whatsapp', 'WhatsApp'],
              ['call', 'Call'],
              ['sms', 'SMS'],
            ] as const
          ).map(([k, t]) => (
            <label key={k} className="tick">
              <input
                type="checkbox"
                checked={f.allowed.includes(k)}
                onChange={(e) =>
                  put({ allowed: e.target.checked ? [...f.allowed, k] : f.allowed.filter((x) => x !== k) })
                }
              />
              {t}
            </label>
          ))}
        </fieldset>
        <label>
          Age
          <select
            value={f.under18 === null ? '' : f.under18 ? 'under' : 'adult'}
            onChange={(e) => put({ under18: e.target.value ? e.target.value === 'under' : null, parentPhone: '' })}
          >
            <option value="">Not asked yet</option>
            <option value="adult">18 or older</option>
            <option value="under">Under 18</option>
          </select>
        </label>
        {f.under18 && (
          <label>
            A parent’s phone
            <input inputMode="tel" value={f.parentPhone} onChange={(e) => put({ parentPhone: e.target.value })} />
          </label>
        )}
        {problem && <p className="problem">{problem}</p>}
        <div className="foot">
          <button className="main">Save and find a counsellor</button>
          <p className="hint">The number is masked as soon as you save.</p>
        </div>
      </form>
    </Dialog>
  )
}
