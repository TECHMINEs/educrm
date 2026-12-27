import { useState } from 'react'
import { roleName, type Me } from './app.tsx'
import { post } from './door.ts'
import { Dialog, Icon, Loading, act, some, useOffice } from './bits.tsx'
import { Face } from './people.tsx'
import { languages } from './walkin.tsx'

type Person = {
  id: number
  name: string
  role: keyof typeof roleName
  team_id: number | null
  team: string | null
  languages: string[]
  courses: string[]
  capacity: number
  present: number
  open: number
}
type Data = { teams: { id: number; name: string; people: number }[]; people: Person[] }
type Form = {
  id?: number
  name: string
  role: Person['role']
  team: number | null
  languages: string[]
  courses: string[]
  capacity: number
  password: string
}

export function Staff({ me }: { me: Me }) {
  const { data: d, problem } = useOffice<Data>('/api/staff'),
    [form, setForm] = useState<Form | null>(null),
    [leaving, setLeaving] = useState<Person | null>(null),
    [team, setTeam] = useState<string | null>(null)
  if (!d) return <Loading problem={problem} />
  const groups = [{ id: null as number | null, name: 'Managers' }, ...d.teams]
  const edit = (p: Person) =>
    setForm({
      id: p.id,
      name: p.name,
      role: p.role,
      team: p.team_id,
      languages: p.languages,
      courses: p.courses,
      capacity: p.capacity,
      password: '',
    })
  return (
    <div className="page">
      <header className="title">
        <h1>Staff</h1>
        <p>New students go by what stands here: language, course and room for more</p>
        <button onClick={() => setTeam('')}>
          <Icon name="plus" />
          Team
        </button>
        <button
          className="main"
          onClick={() =>
            setForm({
              name: '',
              role: 'counsellor',
              team: d.teams[0]?.id ?? null,
              languages: ['English', 'Hindi'],
              courses: [],
              capacity: 40,
              password: '',
            })
          }
        >
          <Icon name="plus" />
          Person
        </button>
      </header>
      {groups.map((g) => {
        const people = d.people
          .filter((p) => p.team_id === g.id)
          .sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'lead' ? -1 : 1))
        return (
          <section key={g.id ?? 0}>
            <h2>{g.name}</h2>
            {people.length ? (
              <div className="tablebox cards">
                <table className="even">
                  <thead>
                    <tr>
                      <th style={{ width: '24%' }}>Name</th>
                      <th style={{ width: '13%' }}>Role</th>
                      <th>Speaks</th>
                      <th>Courses</th>
                      <th style={{ width: '12%' }}>Students</th>
                      <th style={{ width: 118 }}>Leaves</th>
                    </tr>
                  </thead>
                  <tbody>
                    {people.map((p) => (
                      <tr key={p.id}>
                        <td className="person">
                          <Face id={p.id} size={32} />
                          <button className="link" onClick={() => edit(p)}>
                            {p.name}
                          </button>
                        </td>
                        <td>{roleName[p.role]}</td>
                        <td>{p.role === 'counsellor' ? p.languages.join(', ') : ''}</td>
                        <td>{p.role === 'counsellor' ? p.courses.join(', ') || 'All' : ''}</td>
                        <td>{p.role === 'counsellor' ? `${p.open} of ${p.capacity}` : ''}</td>
                        <td>
                          {p.id !== me.person.id && (
                            <button className="small" onClick={() => setLeaving(p)}>
                              Remove
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="hint">Nobody yet.</p>
            )}
          </section>
        )
      })}
      {team !== null && (
        <Dialog title="Make a team" close={() => setTeam(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (await act(() => post('/api/teams', { name: team }), 'Team made')) setTeam(null)
            }}
          >
            <label>
              What is it called?
              <input autoFocus value={team} onChange={(e) => setTeam(e.target.value)} placeholder="Commerce" />
            </label>
            <button className="main" disabled={!team.trim()}>
              Make it
            </button>
          </form>
        </Dialog>
      )}
      {form && <PersonForm me={me} teams={d.teams} start={form} close={() => setForm(null)} />}
      {leaving && (
        <Dialog title={`Remove ${leaving.name}?`} close={() => setLeaving(null)}>
          <p>
            {leaving.name.split(' ')[0]} is signed out at once and can’t come back in.{' '}
            {leaving.open
              ? `${some(leaving.open, 'student goes', 'students go')} to colleagues, in the same team where there is room.`
              : ''}{' '}
            What they did stays in the log.
          </p>
          <button
            className="main danger"
            onClick={async () => {
              if (await act(() => post(`/api/staff/${leaving.id}/remove`), `${leaving.name} is removed`))
                setLeaving(null)
            }}
          >
            Remove
          </button>
        </Dialog>
      )}
    </div>
  )
}
function PersonForm({ me, teams, start, close }: { me: Me; teams: Data['teams']; start: Form; close: () => void }) {
  const [f, set] = useState(start),
    put = (x: Partial<Form>) => set((o) => ({ ...o, ...x }))
  const pick = (key: 'languages' | 'courses', x: string) =>
    put({ [key]: f[key].includes(x) ? f[key].filter((y) => y !== x) : [...f[key], x] })
  return (
    <Dialog title={f.id ? `Change ${start.name}` : 'Add a person'} close={close}>
      <form
        className="grid"
        onSubmit={async (e) => {
          e.preventDefault()
          const { password, ...rest } = f
          if (await act(() => post('/api/staff', { ...rest, ...(password ? { password } : {}) }), 'Saved')) close()
        }}
      >
        <label>
          Name
          <input required autoFocus={!f.id} value={f.name} onChange={(e) => put({ name: e.target.value })} />
        </label>
        <label>
          Role
          <select
            value={f.role}
            onChange={(e) =>
              put({
                role: e.target.value as Form['role'],
                team: e.target.value === 'manager' ? null : (f.team ?? teams[0]?.id ?? null),
              })
            }
          >
            {Object.entries(roleName).map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {f.role !== 'manager' && (
          <label>
            Team
            <select required value={f.team ?? ''} onChange={(e) => put({ team: Number(e.target.value) })}>
              {!teams.length && <option value="">Make a team first</option>}
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {f.role === 'counsellor' && (
          <>
            <label>
              Room for how many students?
              <input
                type="number"
                min={1}
                max={500}
                value={f.capacity}
                onChange={(e) => put({ capacity: Number(e.target.value) })}
              />
            </label>
            <fieldset>
              <legend>Speaks</legend>
              <div className="pills">
                {languages.map((l) => (
                  <button
                    type="button"
                    key={l}
                    aria-pressed={f.languages.includes(l)}
                    onClick={() => pick('languages', l)}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>Handles these courses</legend>
              <div className="pills">
                {me.courses.map((c) => (
                  <button type="button" key={c} aria-pressed={f.courses.includes(c)} onClick={() => pick('courses', c)}>
                    {c}
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}
        <label>
          {f.id ? 'New password, only if forgotten' : 'First password, ten characters or more'}
          <input
            type="password"
            autoComplete="new-password"
            required={!f.id}
            minLength={10}
            value={f.password}
            onChange={(e) => put({ password: e.target.value })}
          />
        </label>
        <button className="main">Save</button>
      </form>
    </Dialog>
  )
}
