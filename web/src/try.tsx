import { useEffect, useState } from 'react'
import { Icon, useOutside } from './bits.tsx'

/** Practice only: the things worth trying, ticked off as they really happen. */
const things = [
  ['story', 'Run the one-minute walkthrough'],
  ['answer', 'Reply to Riya as her counsellor'],
  ['promise', 'Schedule the call Riya asks for in Hindi'],
  ['hour', 'Offer Ananya another slot (Riya holds 11 AM)'],
  ['several', 'Answer one of Ira’s three open questions'],
  ['cost', 'Estimate annual fees and switch to Hindi'],
  ['student', 'Message as a student with a phone number'],
  ['poach', 'Try sending a personal number as a counsellor'],
  ['home', 'Simulate logging in from home'],
  ['breakin', 'Run the simulated attacks as manager'],
  ['share', 'Reassign work from an absent counsellor'],
  ['office', 'View the live office floor'],
  ['seat', 'Adjust the cost-per-seat calculator'],
] as const
type Thing = (typeof things)[number][0] | 'paper'
export const did = (what: Thing) => dispatchEvent(new CustomEvent('educrm-did', { detail: what }))
export type Show = {
  signIn: (id: number) => Promise<void>
  go: (path: string) => void
  phone: () => void
  /** Opens the student with this name in the list of today. */
  pick: (name: string) => void
  home?: () => void | Promise<void>
  story?: () => void
  /** Explains the page that is open. */
  guide?: () => void
}

export function TryThese({ ready, show }: { ready: boolean; show: Show }) {
  const [done, setDone] = useState<Set<string>>(new Set()),
    [open, setOpen] = useState(false)
  useEffect(() => {
    const f = (e: any) => setDone((d) => (d.has(e.detail) ? d : new Set(d).add(e.detail)))
    const look = () => {
      if (location.hash.startsWith('#/office')) did('office')
    }
    addEventListener('educrm-did', f)
    addEventListener('hashchange', look)
    return () => {
      removeEventListener('educrm-did', f)
      removeEventListener('hashchange', look)
    }
  }, [])
  const list = things.filter(([k]) => (k !== 'home' || show.home) && (k !== 'story' || show.story))
  const take = async (k: Thing) => {
    setOpen(false)
    if (k === 'story') show.story!()
    if (['answer', 'poach', 'promise', 'hour', 'several', 'cost'].includes(k)) {
      await show.signIn(5)
      show.go('today')
      show.pick({ hour: 'Ananya Agarwal', several: 'Ira Kapoor', cost: 'Ira Kapoor' }[k as string] ?? 'Riya Sharma')
    }
    if (k === 'student') {
      await show.signIn(5)
      show.phone()
    }
    if (k === 'home') await show.home!()
    if (k === 'breakin') {
      await show.signIn(1)
      show.go('breakin')
    }
    if (k === 'share') {
      await show.signIn(2)
      show.go('team')
    }
    if (k === 'seat') {
      await show.signIn(1)
      show.go('channels')
      // It stands below the seven channels, and the page has to be there first.
      for (let i = 0; i < 20 && !document.querySelector('.costs.seat'); i++)
        await new Promise((r) => setTimeout(r, 100))
      document.querySelector('.costs.seat')?.scrollIntoView({ block: 'center' })
    }
    if (k === 'office') {
      await show.signIn(1)
      show.go('office')
    }
  }
  const box = useOutside(open, () => setOpen(false)),
    n = list.filter(([k]) => done.has(k)).length
  return (
    <div className="trybox" ref={box}>
      <button
        className="practising"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Things to try: ${n} of ${list.length}`}
        title="Things to try"
        onClick={() => setOpen(!open)}
      >
        <Icon name="check" size={16} />
        <b>Things to try</b>
        {(ready || done.size > 0) && <i>{`${n}/${list.length}`}</i>}
        <Icon name="down" size={14} />
      </button>
      {open && (
        <div className="panel trylist">
          <h2>{`Things to try: ${n} of ${list.length}`}</h2>
          {show.guide && (
            <button
              className="main helphere"
              onClick={() => {
                setOpen(false)
                show.guide!()
              }}
            >
              Show me how this page works
            </button>
          )}
          <p className="hint">Click any task to jump straight there. Each one checks off automatically once completed.</p>
          <ol>
            {list.map(([k, text]) => (
              <li key={k} className={done.has(k) ? 'done' : ''}>
                <button onClick={() => void take(k)}>
                  {done.has(k) ? <Icon name="check" /> : <i />}
                  <span>{text}</span>
                  <Icon name="next" size={14} />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}
