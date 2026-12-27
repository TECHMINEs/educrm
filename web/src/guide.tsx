import { useEffect, useRef, useState } from 'react'
import { useLang } from './lang/lang.ts'

/** Practice only: the first minute, done by the visitor. One thing at a time is pointed at, and pressing that thing is what goes on. */
type Step = { say: string; why: string; at: () => Element | null | undefined; done: () => boolean }
type Chapter = { person: number; page: string; steps: Step[]; end: string; endWhy: string; next?: string }

const all = (s: string) => [...document.querySelectorAll<HTMLElement>(s)]
const withText = (s: string, t: string) => all(s).find((e) => e.textContent?.includes(t))
const ira = () => Boolean(withText('h1, h2', 'Ira Kapoor'))
const chapters: Chapter[] = [
  {
    person: 5,
    page: 'today',
    steps: [
      {
        say: 'Open Ira Kapoor',
        why: 'You are Asha, a counsellor. These students wait for an answer, the longest wait first.',
        at: () => withText('.queue li button', 'Ira Kapoor'),
        done: ira,
      },
      {
        say: 'Choose “Hostel”',
        why: 'Ira asked three things on three channels. They are all here. Answer one of them.',
        at: () => withText('.asks .chip', 'Hostel'),
        done: () => withText('.asks .chip', 'Hostel')?.getAttribute('aria-pressed') === 'true',
      },
      {
        say: 'Press “Insert reply”',
        why: 'An answer that the college has approved is ready. You could also write your own.',
        at: () => withText('button', 'Insert reply'),
        done: () => all('.composer textarea, textarea').some((t) => (t as HTMLTextAreaElement).value.trim() !== ''),
      },
      {
        say: 'Press “Send”',
        why: 'It goes to Ira on WhatsApp. You never see her number.',
        at: () => all('button.main').find((b) => b.textContent?.trim() === 'Send'),
        done: () => all('.told').length > 0,
      },
    ],
    end: 'Ira has her answer',
    endWhy: 'Her two other questions stay open, so nobody forgets them. That is a counsellor’s whole day.',
    next: 'Next: the team lead',
  },
  {
    person: 2,
    page: 'team',
    steps: [
      {
        say: 'Press “Show the files”',
        why: 'You are Rohit, who leads the team. Some families may miss a deadline, although they were answered.',
        at: () => document.querySelector('.rescueline') ?? withText('button', 'Show the files'),
        done: () => all('.rescued li').length > 0,
      },
    ],
    end: 'Nobody is missed',
    endWhy: 'Each line says who is stuck, why, and the one thing to do about it.',
    next: 'Next: the manager',
  },
  {
    person: 1,
    page: 'breakin',
    steps: [
      {
        say: 'Press “Run all twelve”',
        why: 'You are Meera, the manager. Attack your own office and see whether anybody gets in.',
        at: () => withText('button', 'Run all twelve'),
        done: () => Boolean(withText('h1, h2, h3, p, b', 'none got in')),
      },
    ],
    end: 'Nobody got in',
    endWhy: 'That is all of EduCRM: answer every student, miss nobody, keep the data in the office. Look around now.',
  },
]

export function Guide({
  person,
  sit,
  close,
}: {
  /** Sits down as this person and opens this page. */
  sit: (person: number, page: string) => Promise<void>
  close: () => void
  /** Who sits here now. */
  person: number
}) {
  const [chapter, setChapter] = useState(0),
    [step, setStep] = useState(0),
    [box, setBox] = useState<DOMRect | null>(null)
  const shown = useRef<Element | null>(null),
    lang = useLang()
  useEffect(() => {
    if (lang === 'hi') close()
  }, [lang])
  // Whoever sits down as somebody else in the middle of it looks around by themselves.
  useEffect(() => {
    if (person === chapters[chapter]!.person) return
    const t = setTimeout(close, 1200)
    return () => clearTimeout(t)
  }, [person, chapter])
  const c = chapters[chapter]!,
    s = c.steps[step]
  useEffect(() => {
    if (!s) return setBox(null)
    shown.current = null
    const look = () => {
      // Whoever is ahead of the guide isn't sent back.
      if (s.done()) return setStep((n) => n + 1)
      const to = s.at()
      if (!to) return setBox(null)
      if (shown.current !== to) {
        shown.current = to
        to.scrollIntoView({ block: 'nearest' })
      }
      const r = to.getBoundingClientRect()
      setBox((o) => (o && o.x === r.x && o.y === r.y && o.width === r.width && o.height === r.height ? o : r))
    }
    look()
    const t = setInterval(look, 120)
    return () => clearInterval(t)
  }, [chapter, step])
  const total = c.steps.length,
    wide = innerWidth > 720,
    // Beside the thing, under it, or over it: wherever there is room.
    w = 300,
    place =
      !box || !wide
        ? undefined
        : box.right + w + 24 < innerWidth && box.width < innerWidth / 2
          ? { left: box.right + 16, top: Math.max(12, Math.min(box.top - 8, innerHeight - 210)) }
          : {
              left: Math.max(12, Math.min(box.right - w, innerWidth - w - 12)),
              ...(box.top > 230 ? { bottom: innerHeight - box.top + 14 } : { top: box.bottom + 14 }),
            }
  return (
    <>
      {s && box && (
        <i
          className="guidering"
          style={{ left: box.left - 5, top: box.top - 5, width: box.width + 10, height: box.height + 10 }}
        />
      )}
      <aside
        className={`guide ${place ? '' : 'low'} ${!wide && box && box.top > innerHeight * 0.55 ? 'high' : ''}`}
        style={place}
        aria-label="Guide"
        aria-live="polite"
      >
        <small>{s ? `${['Counsellor', 'Team lead', 'Manager'][chapter]}, step ${step + 1} of ${total}` : 'Done'}</small>
        <b>{s ? s.say : c.end}</b>
        <p>{s ? s.why : c.endWhy}</p>
        <span className="row">
          {!s && c.next && (
            <button
              className="main"
              onClick={() => {
                const n = chapters[chapter + 1]!
                void sit(n.person, n.page).then(() => {
                  setChapter(chapter + 1)
                  setStep(0)
                })
              }}
            >
              {c.next}
            </button>
          )}
          <button className={s || c.next ? 'light' : 'main'} onClick={close}>
            {s || c.next ? 'Look around by myself' : 'Look around'}
          </button>
        </span>
      </aside>
    </>
  )
}
