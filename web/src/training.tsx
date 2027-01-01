import { useState, type ReactNode } from 'react'
import { isDemo } from './door.ts'
import { act, Icon } from './bits.tsx'
import type { Early, Me } from './app.tsx'
import { Face } from './people.tsx'
import { TryThese } from './try.tsx'
import { pick } from './today.tsx'
import { go } from './app.tsx'
import type { DemoTools } from '../../demo/office.ts'

/**
 * Everything that only a training office has: made-up people to sit down as, a tour, a student's phone, simulated attacks, a story.
 * The office edition is built with training-off.tsx in the place of this file, so none of it is even in the program that a real office opens.
 */
export const training = true
export { Story } from './story.tsx'
export { Guide, PageTour } from './guide.tsx'
export { Phone } from './phone.tsx'
export { BreakIn } from './breakin.tsx'

const seats = [
  [5, 'Counsellor'],
  [2, 'Team lead'],
  [1, 'Manager'],
] as const
/** Only with made-up students. Who you are, where you are and what is worth trying stand beside each other, each with its own button. */
export function Practice({
  demo,
  me,
  place,
  move,
  signIn,
  phone,
  setPhone,
  story,
  guide,
}: {
  story?: () => void
  guide: () => void
  demo?: DemoTools
  me: Me | null
  place: string
  move: (p: string) => void | Promise<void>
  signIn: (id: number, p: string) => Promise<void>
  phone: '' | 'front' | 'behind'
  setPhone: (to: '' | 'front' | 'behind') => void
}) {
  const sit = (id: number) => void act(() => signIn(id, 'practice'))
  return (
    <div className="tools">
      <span className="youare">You are</span>
      {me && (
        <div className="seats" translate="no" role="group" aria-label="Who are you?">
          {seats.map(([id, name]) => (
            <button
              key={id}
              aria-label={name}
              title={name}
              disabled={place !== 'office'}
              aria-pressed={me?.person.id === id}
              onClick={() => sit(id)}
            >
              <Face id={id} size={24} />
              <span>{name}</span>
            </button>
          ))}
        </div>
      )}
      {demo && (
        <label className="place" title="Where you are">
          <Icon name={place === 'phone' ? 'phone' : place === 'home' ? 'home' : 'computer'} size={16} />
          <select aria-label="Where you are" value={place} onChange={(e) => move(e.target.value)}>
            <option value="office">at an office computer</option>
            <option value="home">at home, same laptop</option>
            <option value="phone">on your own phone</option>
          </select>
        </label>
      )}
      {me && (
        <button
          className={`bestudent ${phone ? 'on' : ''}`}
          aria-pressed={phone === 'front' || (phone === 'behind' && innerWidth > 720)}
          title={phone ? 'Put the phone away' : 'Be the student'}
          onClick={() =>
            setPhone(!phone || (phone === 'behind' && innerWidth <= 720) ? 'front' : innerWidth <= 720 ? 'behind' : '')
          }
        >
          <Icon name="phone" />
          <span>{phone ? 'Put the phone away' : 'Be the student'}</span>
        </button>
      )}
      <TryThese
        ready={Boolean(me)}
        show={{
          story,
          signIn: async (id) => {
            if (place !== 'office') await move('office')
            if (me?.person.id !== id) await signIn(id, 'practice')
          },
          go,
          phone: () => setPhone('front'),
          pick,
          home: demo ? () => move('home') : undefined,
          guide: me ? guide : undefined,
        }}
      />
      {me && (
        <button className="showme" title="Show me how" aria-label="Show me how" onClick={guide}>
          <i aria-hidden="true">?</i>
          <span>Show me how</span>
        </button>
      )}
    </div>
  )
}
/** The strip of the demo, over the CRM. While the office is being filed it already has its place, so that nothing jumps. */
export const Strip = ({ children }: { children?: ReactNode }) => (
  <aside className="practicebar" aria-label="Practice office">
    {children ?? (
      <div className="tools">
        <span className="youare">You are</span>
        <label className="place">
          <Icon name="computer" size={16} />
          <select aria-label="Where you are" disabled>
            <option>at an office computer</option>
          </select>
        </label>
        <div className="trybox">
          <button className="practising" disabled>
            <Icon name="check" size={16} />
            <b>Things to try</b>
            <Icon name="down" size={14} />
          </button>
        </div>
      </div>
    )}
  </aside>
)
/** What stands beside the entrance of the training office. */
export function Front({ story, soon }: { story?: () => void; soon?: boolean }) {
  return (
    <div className="entrywords">
      <p className="trainingtag">Training office</p>
      <h2>Practise the whole admissions desk</h2>
      <p>Seven channels, one timeline for each student. Try everything: nobody here is real, and nothing is sent.</p>
      {story && (
        <button className="storystart" onClick={story} disabled={soon}>
          <Icon name="play" size={20} />
          <span>
            <b>Follow one student</b>
            <small>{soon ? 'Opens in a moment' : 'One minute, by itself'}</small>
          </span>
        </button>
      )}
    </div>
  )
}
/** What somebody pressed before the practice office was ready: the story, or one of the three people. */
export const soonOf = (words = '') => `Opens in a moment${words ? `, ${words}` : ''}`
/** The ways into the practice office. They stand there from the first moment; whoever presses early goes in as soon as everything is filed. */
export function Choices({
  guide,
  pick,
  why,
  problem,
  early,
  filing,
}: {
  guide?: () => void
  pick: (id: number) => void
  why?: string
  problem?: string
  early?: Early
  /** Only while it is being filed: how far it is, from 0 to 1, and the same in words. */
  filing?: { part: number; words: string }
}) {
  const soon = soonOf(filing?.words)
  return (
    <>
      {filing && <progress className="opening" value={filing.part} aria-label="Opening" />}
      <h1>Whose desk is it today?</h1>
      <p>Sit down as one of three people. You can change places at any time.</p>
      {why && <p className="problem">{why}</p>}
      {guide && (
        <>
          <button className={`main startguide ${early === 'guide' ? 'early' : ''}`} onClick={guide}>
            <b>Show me how it works</b>
            <Icon name="next" size={21} />
            <small>{early === 'guide' ? soon : 'Answer your first student in four clicks'}</small>
          </button>
          <p className="orwho">
            <span>Choose a role</span>
            {filing && <span role="status">{filing.words}</span>}
          </p>
        </>
      )}
      <div className="who" data-early={filing ? '' : undefined}>
        {(
          [
            [5, 'Asha Verma', 'Counsellor', 'Answer questions and plan calls'],
            [2, 'Rohit Bansal', 'Team lead', 'Assign students and track deadlines'],
            [1, 'Meera Kulkarni', 'Manager', 'Review results, access and privacy'],
          ] as const
        ).map(([id, , role, what]) => (
          <button key={id} className={early === id ? 'early' : ''} onClick={() => pick(id)}>
            <Face id={id} size={44} />
            <b>{role}</b>
            <small>{early === id ? soon : what}</small>
            <Icon name="next" size={17} />
          </button>
        ))}
      </div>

      {problem && <p className="problem">{problem}</p>}
    </>
  )
}
