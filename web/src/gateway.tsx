import { Icon, Loading, Tile, clockTime, count, dayIn, dayOf, useOffice } from './bits.tsx'
import { SeatCost } from './slip.tsx'
import type { gateway } from '../../core/gateway.ts'

const rupees = (n: number) => `₹${count(Math.round(n))}`
const when = (at: number | null) => (at ? `${dayOf(at)}, ${clockTime(at)}` : 'Nothing yet')

/** Seven ways in and out, one gateway: is it connected, does it work, what does it cost? */
export function Gateway() {
  const { data: d, problem } = useOffice<ReturnType<typeof gateway>>('/api/gateway')
  if (!d) return <Loading problem={problem} />
  const most = Math.max(1, ...d.list.map((w) => w.came + w.went)),
    practice = d.list.some((w) => w.state === 'practice')
  return (
    <div className="page">
      <header className="title">
        <h1>Channels</h1>
        <p>Seven ways in and out, one gateway. The last 30 days.</p>
        <button onClick={() => document.querySelector('.costs.seat')?.scrollIntoView({ block: 'center' })}>
          What a seat costs
        </button>
      </header>
      {practice && (
        <p className="notice quietly">
          <span>
            <b>In this practice office nothing is connected.</b> The messages are made up. The connections are written
            from the providers’ documents and wait for the college’s own accounts.
          </span>
        </p>
      )}
      {d.letterbox && (
        <div className={`chain ${d.letterbox.on && !d.letterbox.problem ? '' : 'broken'}`}>
          <Icon name={d.letterbox.on && !d.letterbox.problem ? 'check' : 'x'} />
          <p>
            <b>
              {!d.letterbox.on
                ? 'The letterbox is not connected yet'
                : d.letterbox.problem
                  ? 'The letterbox doesn’t answer'
                  : `The letterbox was emptied ${d.letterbox.at ? `${dayIn(d.letterbox.at)}, ${clockTime(d.letterbox.at)}` : 'never so far'}`}
            </b>
            <span>
              {d.letterbox.problem ||
                (d.letterbox.on
                  ? 'The office asks for new messages by itself, every few seconds.'
                  : 'Without it, nothing arrives from outside. docs/SETTINGS.md says how, in four steps.')}
            </span>
          </p>
        </div>
      )}
      <div className="tablebox cards gateway">
        <table>
          <thead>
            <tr>
              <th>Channel</th>
              <th>Connection</th>
              <th>Came in and went out</th>
              <th>Last one</th>
              <th>Cost</th>
            </tr>
          </thead>
          <tbody>
            {d.list.map((w) => (
              <tr key={w.channel}>
                <td>
                  <span className="way">
                    <Tile channel={w.channel} />
                    <span>
                      <b>{w.name}</b>
                      <small>{w.carrier}</small>
                    </span>
                  </span>
                </td>
                <td>
                  <span className={`state is-${w.trouble ? 'bad' : w.state}`}>
                    {w.trouble
                      ? 'Trouble'
                      : {
                          on: w.lastIn || w.lastOut ? 'Verified' : 'Configured, not verified',
                          off: 'Not connected',
                          own: 'Built in',
                          practice: 'Simulated',
                        }[w.state]}
                  </span>
                  {w.trouble && <small>{w.trouble}</small>}
                </td>
                <td>
                  <span className="flow" aria-hidden="true">
                    <i style={{ width: `${(w.came / most) * 100}%` }} />
                    <i style={{ width: `${(w.went / most) * 100}%` }} />
                  </span>
                  <small>
                    {`${count(w.came)} in, ${count(w.went)} out`}
                    {w.pending > 0 && `, ${count(w.pending)} on the way`}
                    {w.failed > 0 && <em>{`, ${count(w.failed)} not delivered`}</em>}
                  </small>
                </td>
                <td>
                  <small>{when(Math.max(w.lastIn ?? 0, w.lastOut ?? 0) || null)}</small>
                </td>
                <td>{rupees(w.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">
        {d.waits.n
          ? `${count(d.waits.n)} on the way that no provider has taken yet, the oldest since ${when(d.waits.oldest)}.`
          : 'Nothing is waiting to go out.'}
        {d.waits.stuck > 0 && ` ${count(d.waits.stuck)} came in and could not be saved. They are kept, locked.`}
        {
          ' Video goes straight between two browsers, walk-ins are written down here. A closed company network can block video.'
        }
      </p>
      <section>
        <h2>{`Messages and calls cost about ${rupees(d.cost)} in 30 days, ${rupees(d.perSeat)} for each counsellor`}</h2>
        <p className="hint">
          {`Counted from what really went out: WhatsApp ${d.prices.whatsapp} rupees, SMS ${d.prices.sms}, a call minute ${d.prices.call} with both legs, the counsellor’s and the student’s. All before tax. This goes to Meta and the phone companies, with any CRM. EduCRM itself takes nothing for each person.`}
        </p>
      </section>
      <SeatCost />
    </div>
  )
}
