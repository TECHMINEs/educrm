import { useEffect, useRef, useState, type ReactNode } from 'react'
import { difference, estimate, inText, lineName, rupees, type Estimate, type Prices } from '../../core/estimate.ts'
import { published, seatCost, type Assume } from '../../core/seatcost.ts'
import { Icon } from './bits.tsx'
import { did } from './try.tsx'
import type { Priced } from './drafts.ts'

/** A printed slip: for figures that somebody keeps. Only the line that has just changed is marked, for a moment. */
export function Slip({
  title,
  lines,
  total,
  children,
}: {
  title: string
  lines: { name: string; amount: string }[]
  total: { name: string; amount: string }
  children?: ReactNode
}) {
  const before = useRef(new Map<string, string>()),
    old = before.current,
    now = new Map([...lines, total].map((l) => [l.name, l.amount]))
  useEffect(() => {
    before.current = now
  })
  const mark = (l: { name: string; amount: string }) =>
    old.size && old.get(l.name) !== l.amount ? 'changed' : undefined
  return (
    <div className="slip" translate="no">
      <h3>{title}</h3>
      <dl>
        {lines.map((l) => (
          <div key={`${l.name}.${l.amount}`} className={mark(l)}>
            <dt>{l.name}</dt>
            <dd>{l.amount}</dd>
          </div>
        ))}
        <div key={`total.${total.amount}`} className={`total ${mark(total) ?? ''}`}>
          <dt>{total.name}</dt>
          <dd>{total.amount}</dd>
        </div>
      </dl>
      {children}
    </div>
  )
}

const lastDay = (day: string, hindi: boolean) =>
  new Date(`${day}T12:00:00+05:30`).toLocaleDateString(hindi ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  })
/** What a year costs, in the family's language, while they are asking. Nothing here changes the student's file. */
export function CostOfAYear({
  fees,
  course,
  against,
  room: wanted,
  hindi: speaks,
  first,
  put,
  close,
}: {
  fees: Prices
  course: string
  /** The second course, when they asked about two. */
  against?: string
  room: boolean
  hindi: boolean
  first: string
  put: (text: string, priced: Priced) => void
  close: () => void
}) {
  const known = fees.courses.some((c) => c.name === course)
  const [chosen, setChosen] = useState(known ? course : (fees.courses[0]?.name ?? '')),
    [room, setRoom] = useState(wanted),
    [hindi, setHindi] = useState(speaks),
    [other, setOther] = useState(
      against && against !== course && fees.courses.some((c) => c.name === against) ? against : '',
    )
  const e = estimate(fees, chosen, room, Date.now()),
    o = other ? estimate(fees, other, room, Date.now()) : null,
    fine = 'why' in e ? null : e,
    compared: Estimate | undefined = o && !('why' in o) ? o : undefined
  return (
    <section className="costs" aria-label="Cost of a year">
      <div className="knobs">
        <header>
          <h2>Cost of a year</h2>
          <button className="plain square" aria-label="Close" onClick={close}>
            <Icon name="x" size={16} />
          </button>
        </header>
        <label>
          <span>Course</span>
          <select
            value={chosen}
            onChange={(x) => {
              // Whoever chooses the course that it was compared with turns the comparison round. A course is never compared with itself.
              if (x.target.value === other) setOther(chosen)
              setChosen(x.target.value)
            }}
            translate="no"
          >
            {fees.courses.map((c) => (
              <option key={c.name}>{c.name}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Compare with</span>
          <select value={other} onChange={(x) => setOther(x.target.value)}>
            <option value="">No other</option>
            {fees.courses
              .filter((c) => c.name !== chosen)
              .map((c) => (
                <option key={c.name} translate="no">
                  {c.name}
                </option>
              ))}
          </select>
        </label>
        <label className="tick">
          <input type="checkbox" checked={room} onChange={(x) => setRoom(x.target.checked)} />
          Shared room and meals
        </label>
        <div className="choices" role="group" aria-label="Language of the reply" translate="no">
          <button aria-pressed={!hindi} onClick={() => setHindi(false)}>
            English
          </button>
          <button aria-pressed={hindi} onClick={() => setHindi(true)}>
            हिंदी
          </button>
        </div>
      </div>
      {fine ? (
        <Slip
          title={hindi ? `${fine.course}, ${fine.year}, एक साल` : `${fine.course}, ${fine.year}, one year`}
          lines={fine.lines.map((l) => ({ name: lineName(l.key, hindi), amount: rupees(l.amount) }))}
          total={{ name: hindi ? 'कुल' : 'Together', amount: rupees(fine.total) }}
        >
          {compared && <p className="versus">{difference(fine, compared, hindi)}</p>}
          {o && 'why' in o && <p className="versus">{o.why}</p>}
          <small>
            {hindi
              ? `${lastDay(fees.until, true)} तक मान्य। आवेदन का कोर्स नहीं बदलता।`
              : `Valid until ${lastDay(fees.until, false)}. The course in the application doesn’t change.`}
          </small>
          <small>
            {hindi ? 'अन्य शुल्क और छात्रवृत्ति इसमें शामिल नहीं हैं।' : 'Other charges and scholarships are not included.'}
          </small>
          <button
            className="main"
            translate="yes"
            onClick={() => {
              put(inText(fine, first, hindi, compared), {
                course: fine.course,
                room,
                total: fine.total,
                ...(compared ? { other: compared.course } : {}),
              })
              did('cost')
            }}
          >
            Put it into the reply
          </button>
        </Slip>
      ) : (
        <p className="nofigure">{'why' in e && e.why}</p>
      )}
      <p className="unseen" role="status">
        {fine && `${rupees(fine.total)}`}
      </p>
    </section>
  )
}

const two = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
/** The published cost of a seat, with every assumption open to change. Not what this office spends: that stands in the table above. */
export function SeatCost() {
  const [a, set] = useState<Assume>(published),
    c = seatCost(a),
    put = (x: Partial<Assume>) => {
      set((o) => ({ ...o, ...x }))
      did('seat')
    },
    same = JSON.stringify(a) === JSON.stringify(published)
  return (
    <section className="costs seat" aria-label="What a seat costs">
      <div className="knobs">
        <header>
          <h2>What a seat costs</h2>
          {!same && (
            <button className="link" onClick={() => set(published)}>
              Back to ₹3.16
            </button>
          )}
        </header>
        <label>
          <span>Counsellors</span>
          <input
            type="number"
            min={1}
            max={1000}
            value={a.seats || ''}
            onChange={(e) => put({ seats: Number(e.target.value) })}
          />
        </label>
        <input
          type="range"
          min={5}
          max={200}
          step={5}
          value={Math.min(200, a.seats)}
          aria-label="Counsellors"
          onChange={(e) => put({ seats: Number(e.target.value) })}
        />
        <label>
          <span>Computer</span>
          <select value={a.pc} onChange={(e) => put({ pc: e.target.value as 'there' })}>
            <option value="there">One the office has</option>
            <option value="new">A new small one</option>
          </select>
        </label>
        <label>
          <span>Letterbox</span>
          <select value={a.relay} onChange={(e) => put({ relay: Number(e.target.value) })}>
            <option value={0}>Free plan</option>
            <option value={500}>Paid, ₹500 assumed</option>
          </select>
        </label>
        <label>
          <span>Messages and calls</span>
          <select value={a.usage} onChange={(e) => put({ usage: e.target.value as 'none' })}>
            <option value="none">Left out</option>
            <option value="free">WhatsApp answers free</option>
            <option value="charged">All answers charged</option>
          </select>
        </label>
      </div>
      <Slip
        title={`One month, ${c.seats} ${c.seats === 1 ? 'seat' : 'seats'}`}
        lines={[
          ...c.lines.map((l) => ({ name: l.name, amount: two(l.amount) })),
          { name: 'Whole office', amount: two(c.office) },
          { name: `Shared by ${c.seats}`, amount: two(c.shared) },
          ...(c.usage ? [{ name: 'Messages and calls, each', amount: two(c.usage) }] : []),
        ]}
        total={{ name: 'One seat', amount: two(c.total) }}
      >
        <small>
          Before tax. Prices of hardware, power and call minutes are assumptions. Staff time, setup, support and the
          phone number are not in it.
        </small>
      </Slip>
      <p className="unseen" role="status">{`${two(c.total)}`}</p>
    </section>
  )
}
