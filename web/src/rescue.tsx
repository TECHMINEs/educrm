import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Case, Rescue as Found, Group } from '../../core/rescue.ts'
import { Dialog, Icon, channelName, clockTime, dayIn, dayOf, howLong, useOffice } from './bits.tsx'
import { lookAt } from './student.tsx'
import { go } from './app.tsx'
import { say } from './lang/lang.ts'

const headings: Record<Group, string> = {
  office: 'Office action',
  receipt: 'Check delivery',
  family: 'Waiting for the family',
  passed: 'Deadline passed, please review',
}
/** The same in the line of counts. */
const short: Record<Group, string> = {
  office: 'for the office',
  receipt: 'to check',
  family: 'with the family',
  passed: 'past the deadline',
}
/** One sentence for each thing that is open. */
function why(x: Case) {
  return x.reasons.map((r) => {
    switch (r.what) {
      case 'questions':
        return r.asked.length === 1 ? '1 question open' : `${r.asked.length} questions open`
      case 'message':
        return 'A message waits for an answer'
      case 'guardian':
        return 'A parent has to agree first'
      case 'stopped':
        return 'No way to write is open. Look at the permissions'
      case 'unknown':
        return 'Nobody knows whether the last message arrived. Check it before you send again'
      case 'failed':
        return 'The last message did not arrive'
      case 'going':
        return 'An answer is on its way'
      case 'scheduled':
        return r.late
          ? `The answer goes out ${dayIn(r.goesAt)}, ${clockTime(r.goesAt)}. That is after the deadline`
          : `The answer goes out ${dayIn(r.goesAt)}, ${clockTime(r.goesAt)}`
      case 'review':
        return `To look at: ${r.papers.join(', ')}`
      case 'unsent':
        return `Not asked for yet: ${r.papers.join(', ')}`
      case 'asked':
        return `Asked again for: ${r.papers.join(', ')}`
    }
  })
}
function Row({ x, now, next, open }: { x: Case; now: number; next: number; open: (x: Case) => void }) {
  const asked = x.reasons.find((r) => r.what === 'questions')
  return (
    <li>
      <div className="whose">
        <b translate="no">{x.name}</b>
        <small translate="no">{x.owner ?? say('Nobody yet')}</small>
      </div>
      <div className="why">
        {why(x).map((t) => (
          <p key={t}>{t}</p>
        ))}
        {asked && asked.what === 'questions' && (
          <p className="items">
            {asked.asked.map((q) => (
              <span key={`${q.event}.${q.name}`}>
                <b>{q.name}</b> <i>{channelName[q.channel]}</i>, {clockTime(q.at)}
              </span>
            ))}
          </p>
        )}
      </div>
      {/* The nearest deadline stands above the list already. */}
      <span className="left">
        {x.group === 'passed' ? dayOf(x.at) : x.at !== next ? `${howLong(x.at - now)} left` : ''}
      </span>
      <button className={x.group === 'office' ? 'main small' : 'small'} onClick={() => open(x)}>
        {x.action}
      </button>
    </li>
  )
}
/** The files behind the line. Names are only asked for when somebody opens it. */
function Cases({ now, done }: { now: number; done?: () => void }) {
  const [page, setPage] = useState(0),
    { data, problem } = useOffice<Found>(`/api/deadline?open=1&page=${page}`)
  if (!data?.cases) return <p className="hint">{problem || 'Loading'}</p>
  const open = (x: Case) => {
    lookAt.id = x.id
    lookAt.event = x.look.event ?? 0
    lookAt.papers = Boolean(x.look.papers)
    done?.()
    go(`today/${x.id}`)
    dispatchEvent(new Event('educrm-look'))
  }
  return (
    <>
      <p className="pergroup">
        {(['office', 'receipt', 'family', 'passed'] as const).map(
          (g) =>
            data.groups[g] > 0 && (
              <span key={g}>
                <b>{data.groups[g]}</b> <i>{short[g]}</i>
              </span>
            ),
        )}
      </p>
      {(['office', 'receipt', 'family', 'passed'] as const).map((g) => {
        const list = data.cases!.filter((x) => x.group === g)
        return (
          list.length > 0 && (
            <div key={g} className="rescued" data-group={g}>
              <h3>{headings[g]}</h3>
              <ul>
                {list.map((x) => (
                  <Row key={x.id} x={x} now={now} next={data.next?.at ?? 0} open={open} />
                ))}
              </ul>
            </div>
          )
        )
      })}
      {(page > 0 || (data.more ?? 0) > 0) && (
        <p className="turning">
          {page > 0 && (
            <button className="small" onClick={() => setPage(page - 1)}>
              Back
            </button>
          )}
          {(data.more ?? 0) > 0 && (
            <button className="small" onClick={() => setPage(page + 1)}>
              {`${data.more} more`}
            </button>
          )}
        </p>
      )}
    </>
  )
}
/** `place`: a line that opens where it stands, for a team, or a button over the queue that opens a window, for one counsellor. */
export function Rescue({ place }: { place: 'team' | 'today' }) {
  const { data } = useOffice<Found>('/api/deadline'),
    [open, setOpen] = useState(false),
    [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])
  if (!data || (!data.files && !data.passed)) return null
  const n = data.next,
    line = n
      ? `${data.files === 1 ? '1 file needs' : `${data.files} files need`} attention before ${dayIn(n.at) === 'today' ? '' : `${dayIn(n.at)}, `}${clockTime(n.at)}`
      : data.passed === 1
        ? '1 file is still open after its deadline'
        : `${data.passed} files are still open after their deadline`,
    about = n && (
      <>
        <span translate="no">{`${n.course} ${n.intake}`}</span>
        <span>{`${howLong(n.at - now)} left`}</span>
        {n.sessions < 2 && <span>{n.sessions ? 'Last open session' : 'The office doesn’t open again before it'}</span>}
        {n.madeUp && <span>Made-up deadline</span>}
        {data.later > 0 && <span>{`${data.later} more with a later deadline`}</span>}
      </>
    )
  if (place === 'today')
    return (
      <>
        <button className="rescueline" onClick={() => setOpen(true)}>
          <Icon name="clock" size={16} />
          <span>
            <b>{line}</b>
          </span>
        </button>
        {open &&
          createPortal(
            <Dialog title={line} close={() => setOpen(false)} wide>
              <div className="rescue">
                <p className="about">{about}</p>
                <Cases now={now} done={() => setOpen(false)} />
              </div>
            </Dialog>,
            document.body,
          )}
      </>
    )
  return (
    <section className="rescue atteam">
      <header>
        <Icon name="clock" />
        <div>
          <h2>{line}</h2>
          <p className="about">{about}</p>
        </div>
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide' : 'Show the files'}
        </button>
      </header>
      {open && <Cases now={now} />}
    </section>
  )
}
