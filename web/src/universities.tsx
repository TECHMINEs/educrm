import { useState } from 'react'
import { rupees } from '../../core/estimate.ts'
import { modes, type Offer } from '../../core/university.ts'
import { post } from './door.ts'
import { Dialog, Empty, Icon, act, dateOf, useOffice } from './bits.tsx'

type Draft = Partial<Omit<Offer, 'fee' | 'other' | 'room' | 'deposit'>> &
  Record<'fee' | 'other' | 'room' | 'deposit', string>
const dayName = (d: string) => dateOf(Date.parse(`${d}T12:00:00+05:30`))
const empty: Draft = { mode: 'online', fee: '', other: '', room: '', deposit: '' }
const typed = (n: number | null) => (n === null ? '' : String(n))
/** "72,000" and "₹72000" are a sum, and an empty field is something that nobody has said. */
const sum = (x: string) => (x.trim() ? Number(x.replace(/[₹,\s]/g, '')) : null)

/** The offers of the universities, each with where its figures come from and until when they hold. */
export function Universities() {
  const { data } = useOffice<Offer[]>('/api/offers'),
    [f, set] = useState<Draft | null>(null),
    put = (x: Partial<Draft>) => set((o) => ({ ...o!, ...x })),
    now = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10)
  return (
    <>
      {data?.length ? (
        <ul className="plainlist offers">
          {data.map((x) => (
            <li key={x.id}>
              <span translate="no">
                <b>{x.course}</b> {x.university}
                <small>{`${modes[x.mode]}${x.intake ? `, ${x.intake}` : ''}. ${x.source}`}</small>
              </span>
              <span>{x.fee === null ? 'fee not known' : rupees(x.fee)}</span>
              <span className={x.validUntil < now ? 'due late' : ''}>
                {x.validUntil < now ? `ended ${dayName(x.validUntil)}` : `until ${dayName(x.validUntil)}`}
              </span>
              <button
                className="small"
                onClick={() =>
                  set({
                    ...x,
                    fee: typed(x.fee),
                    other: typed(x.other),
                    room: typed(x.room),
                    deposit: typed(x.deposit),
                  })
                }
              >
                Change
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No offer is entered yet.</Empty>
      )}
      <div>
        <button className="small" onClick={() => set(empty)}>
          <Icon name="plus" size={16} />
          Offer
        </button>
      </div>
      {f && (
        <Dialog title={f.id ? 'Change this offer' : 'A new offer'} close={() => set(null)}>
          <form
            className="grid"
            onSubmit={(e) => {
              e.preventDefault()
              const body = { ...f, fee: sum(f.fee), other: sum(f.other), room: sum(f.room), deposit: sum(f.deposit) }
              void act(() => post('/api/offers', body), 'Saved').then((ok) => ok && set(null))
            }}
          >
            {f.id && (
              <p className="all hint">
                Applications that were made with the old figures keep them. Messages that wait with them come back.
              </p>
            )}
            <label>
              University
              <input required value={f.university ?? ''} onChange={(e) => put({ university: e.target.value })} />
            </label>
            <label>
              Course
              <input required value={f.course ?? ''} onChange={(e) => put({ course: e.target.value })} />
            </label>
            <label>
              How it is taught
              <select value={f.mode} onChange={(e) => put({ mode: e.target.value as Offer['mode'] })}>
                {Object.entries(modes).map(([k, name]) => (
                  <option key={k} value={k}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Intake
              <input placeholder="July 2027" value={f.intake ?? ''} onChange={(e) => put({ intake: e.target.value })} />
            </label>
            {(
              [
                ['fee', 'Fee, first year'],
                ['other', 'Other charges'],
                ...(f.mode === 'campus' ? [['room', 'Room, first year'] as const] : []),
                ['deposit', 'Deposit that comes back'],
              ] as const
            ).map(([k, name]) => (
              <label key={k}>
                {name}
                <input
                  inputMode="numeric"
                  pattern="[₹\d, ]*"
                  placeholder="leave empty if nobody has said"
                  value={f[k]}
                  onChange={(e) => put({ [k]: e.target.value })}
                />
              </label>
            ))}
            <label>
              Last day to apply
              <input type="date" value={f.lastDay ?? ''} onChange={(e) => put({ lastDay: e.target.value })} />
            </label>
            <label>
              Figures hold until
              <input
                type="date"
                required
                value={f.validUntil ?? ''}
                onChange={(e) => put({ validUntil: e.target.value })}
              />
            </label>
            <label className="all">
              Where the figures come from
              <input
                required
                placeholder="Fee letter of 1 December, or the page on the university’s site"
                value={f.source ?? ''}
                onChange={(e) => put({ source: e.target.value })}
              />
            </label>
            <div className="row all">
              <button className="main">Save</button>
              {f.id && (
                <button
                  type="button"
                  onClick={() =>
                    void act(() => post(`/api/offers/${f.id}/remove`, {}), 'Taken off the list').then(
                      (ok) => ok && set(null),
                    )
                  }
                >
                  Take it off the list
                </button>
              )}
            </div>
          </form>
        </Dialog>
      )}
    </>
  )
}
