import { useEffect, useState } from 'react'
import { Icon } from './bits.tsx'

/** Practice only: the things worth trying, ticked off as they really happen. */
const things = [
  ['story', 'Follow one student for a minute'],
  ['answer', 'Answer Riya as her counsellor'],
  ['promise', 'Plan the call that Riya asks for in Hindi'],
  ['hour', 'Give Ananya another time: Riya has that hour'],
  ['several', 'Answer one of Ira’s three questions'],
  ['cost', 'Work out a first year, and switch it to Hindi'],
  ['student', 'Be a student and write your phone number'],
  ['poach', 'As a counsellor, send a student your own number'],
  ['home', 'Take the laptop home'],
  ['breakin', 'Break in as the manager'],
  ['share', 'Share out the work of someone who is away'],
  ['office', 'Watch the whole office at work'],
  ['seat', 'Change what a seat costs'],
] as const
type Thing = (typeof things)[number][0] | 'paper'
export const did = (what: Thing) => dispatchEvent(new CustomEvent('educrm-did', { detail: what }))
export type Show = {
  signIn: (id: number) => Promise<void>
  go: (path: string) => void
  phone: () => void
  home?: () => void | Promise<void>
  story?: () => void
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
    }
    if (k === 'office') {
      await show.signIn(1)
      show.go('office')
    }
  }
  return (
    <div
      className="trybox"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
      }}
    >
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="check" size={16} />
        Things to try{ready || done.size ? `: ${list.filter(([k]) => done.has(k)).length} of ${list.length}` : ''}
      </button>
      {open && (
        <div className="trylist">
          <h2>Two minutes, {list.length} things</h2>
          <p className="hint">Each gets a tick when it has really happened.</p>
          <ol>
            {list.map(([k, text]) => (
              <li key={k} className={done.has(k) ? 'done' : ''}>
                {done.has(k) ? <Icon name="check" /> : <i />}
                <p>{text}</p>
                <button onClick={() => void take(k)}>Take me there</button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}
