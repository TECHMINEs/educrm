import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLang } from './lang/lang.ts'

/** Practice only: the first minute, done by the visitor. One thing at a time is pointed at, and pressing that thing is what goes on. */
type Step = { say: () => string; why: () => string; at: () => Element | null | undefined; done: () => boolean }
type Chapter = {
  person: number
  page: string
  steps: Step[]
  end: () => string
  endWhy: () => string
  next?: string
}

const all = (s: string) => [...document.querySelectorAll<HTMLElement>(s)]
const withText = (s: string, t: string) => all(s).find((e) => e.textContent?.includes(t))
/** Whom the guide takes and what is answered. It looks at who is really waiting: somebody may have been answered already. */
let taken: { name: string; topic: string; many: number } | null = null
/** Those with whom it could not go on. */
const passed = new Set<string>()
const answerable = [
  'Hostel',
  'Last date',
  'Fees',
  'Scholarship',
  'Documents',
  'Jobs after',
  'Visit campus',
  'Campus visit',
]
function take() {
  const rows = all('.queue ul:first-of-type li button').map((b) => {
    const open = [...b.querySelectorAll('small i')].map((i) => (i.textContent ?? '').replace(/^, /, ''))
    return {
      name: b.querySelector('b')?.textContent ?? '',
      topic: answerable.find((t) => open.includes(t)) ?? '',
      many: Number(b.querySelector('small em')?.textContent ?? 1),
    }
  })
  // Several questions show most. Otherwise whoever has waited longest and can be answered at once.
  return (taken = rows.filter((x) => x.topic && !passed.has(x.name)).sort((a, b) => b.many - a.many)[0] ?? null)
}
const first = () => taken?.name.split(' ')[0] ?? 'The student'
const box = () => all('.write textarea')[0] as HTMLTextAreaElement | undefined
let written = false
const chapters: Chapter[] = [
  {
    person: 5,
    page: 'today',
    steps: [
      {
        say: () => (taken ? `Open ${taken.name}` : 'Looking who is waiting'),
        why: () => 'You are Asha, a counsellor. These students wait for an answer, the longest wait first.',
        at: () => (taken ?? take()) && withText('.queue li button', taken!.name),
        done: () => Boolean(taken && withText('.head h1', taken.name)),
      },
      {
        say: () => `Choose “${taken?.topic}”`,
        why: () =>
          (taken?.many ?? 1) > 1
            ? `${first()} asked ${taken!.many} things. They are all here, whichever way they came. Answer one of them.`
            : `This is what ${first()} asked.`,
        at: () => withText('.asks .chip', taken!.topic),
        done: () => withText('.asks .chip', taken!.topic)?.getAttribute('aria-pressed') === 'true',
      },
      {
        say: () => 'Press “Insert reply”',
        why: () => 'An answer that the college has approved is ready. You could also write your own.',
        at: () => withText('button', 'Insert reply'),
        done: () => (written = Boolean(box()?.value.trim())),
      },
      {
        say: () => 'Press “Send”',
        why: () => `It goes to ${first()}. You never see a phone number.`,
        at: () => all('button.main').find((b) => b.textContent?.trim() === 'Send'),
        // Sent is what was written and is gone from the box, with the line that says so.
        done: () => written && !box()?.value.trim() && all('.told').length > 0,
      },
    ],
    end: () => (taken ? `${first()} has an answer` : 'Everybody has an answer'),
    endWhy: () =>
      !taken
        ? 'Nobody is waiting for something that can be answered at once. Press “Be the student” above and write a question yourself.'
        : taken.many > 1
          ? `Watch: ${first()} writes back in a few seconds. What was not answered yet stays open, so nobody forgets it.`
          : `Watch: ${first()} writes back in a few seconds. That is a counsellor’s whole day.`,
    next: 'Next: the team lead',
  },
  {
    person: 2,
    page: 'team',
    steps: [
      {
        say: () => 'Press “Show the files”',
        why: () => 'You are Rohit, who leads the team. Some families may miss a deadline, although they were answered.',
        at: () => document.querySelector('.rescueline') ?? withText('button', 'Show the files'),
        done: () => all('.rescued li').length > 0,
      },
    ],
    end: () => 'Nobody is missed',
    endWhy: () => 'Each line says who is stuck, why, and the one thing to do about it.',
    next: 'Next: the manager',
  },
  {
    person: 1,
    page: 'breakin',
    steps: [
      {
        say: () => 'Press “Run all twelve”',
        why: () => 'You are Meera, the manager. Attack your own office and see whether anybody gets in.',
        at: () => withText('button', 'Run all twelve'),
        done: () => Boolean(withText('h1, h2, h3, p, b', 'none got in')),
      },
    ],
    end: () => 'Nobody got in',
    endWhy: () =>
      'That is all of EduCRM: answer every student, miss nobody, keep the data in the office. Look around now.',
  },
]

/** What stands on each page and what it is for. The same button explains whichever page somebody is on. */
type Stop = { say: string; why: string; at: () => Element | null | undefined }
const part = (title: string) => withText('#page h2', title)?.closest('section, .pair > *'),
  one = (s: string) => () => document.querySelector(s)
const tours: Record<string, Stop[]> = {
  today: [
    {
      say: 'Who waits',
      why: 'Students who need an answer, the longest wait first. Press one to open the file.',
      at: one('.queue'),
    },
    {
      say: 'The conversation',
      why: 'WhatsApp, calls, SMS, email, web chat, video and visits, all in one place.',
      at: one('.timeline'),
    },
    {
      say: 'Your answer',
      why: 'An approved answer is suggested. Press “Insert reply”, or write your own, then “Send”.',
      at: one('.write'),
    },
    {
      say: 'Move the student on',
      why: 'Choose the stage here. Call or video starts beside it.',
      at: one('.head .acts'),
    },
  ],
  week: [
    {
      say: 'Calls and visits',
      why: 'What is promised this week. “Everything” also shows the follow-ups.',
      at: one('.weeksum'),
    },
    { say: 'Open a student', why: 'Press a name to open the file.', at: one('.sevendays') },
  ],
  stages: [
    {
      say: 'From new to enrolled',
      why: 'Each column is one stage. Drag a student to the next one, or press the arrow on the card.',
      at: one('.board'),
    },
  ],
  students: [
    { say: 'Pick a stage', why: 'Press a number to see only those students.', at: one('.pipeline') },
    { say: 'Search', why: 'By name, city, course or number.', at: one('.filters') },
    { say: 'Open a file', why: 'Press a name. There is no download, for anyone.', at: one('.students') },
  ],
  office: [
    { say: 'Today in three numbers', why: 'Press a number to see what is behind it.', at: one('.kpis') },
    { say: 'Start here', why: 'What only you can decide. Each line has one button.', at: one('.decide') },
    {
      say: 'The whole office',
      why: 'Each sheet of paper on a desk is a student who waits. Press a desk to see whose it is.',
      at: one('.live'),
    },
  ],
  team: [
    {
      say: 'Somebody is away',
      why: '“Share them out” gives the waiting students to colleagues who are here.',
      at: one('#page .notice'),
    },
    {
      say: 'Before a deadline',
      why: 'Families who still wait for something, with one thing to do for each.',
      at: one('.rescue'),
    },
    {
      say: 'The team',
      why: 'How full each desk is and who waits longest. Untick “Here” when somebody goes home.',
      at: () => part('Counsellors'),
    },
  ],
  results: [
    {
      say: 'Choose the time',
      why: 'A week, a month, three months or a year.',
      at: one('.title .choices:last-of-type'),
    },
    { say: 'The day in words', why: 'The most important things in a few sentences.', at: one('.dayinwords') },
    {
      say: 'How far students get',
      why: 'Where students stop on the way to enrolling.',
      at: () => part('How far students get'),
    },
  ],
  'results/wins': [
    {
      say: 'The main pattern',
      why: 'Do quick answers go together with applications? Counted in your own office.',
      at: one('.winshead'),
    },
    { say: 'Four habits compared', why: 'Each bar shows how many applied, with and without it.', at: one('.factors') },
  ],
  security: [
    { say: 'Worth a look', why: 'What somebody did that they usually don’t.', at: one('.unusual') },
    {
      say: 'The log',
      why: 'Every view and every refusal. If anybody changes an old line, this says so.',
      at: one('.chain'),
    },
    {
      say: 'Registered computers',
      why: 'Only these open a file. “Block” shuts one out at once.',
      at: () => part('Registered computers'),
    },
    {
      say: 'A photo of a screen?',
      why: 'Type in the small code from the photo. It says who sat there, and when.',
      at: () => part('Someone photographed'),
    },
  ],
  breakin: [
    {
      say: 'Attack your own office',
      why: 'Twelve real tries. See at which door each one ends.',
      at: () => withText('button', 'Run all twelve'),
    },
    { say: 'Or one at a time', why: '“Try it”, then “Show what happened”.', at: one('.breakin > ul li') },
  ],
  privacy: [
    {
      say: 'Requests from students',
      why: 'To correct, copy or delete their data, with the last day to answer.',
      at: () => part('Requests from students'),
    },
    {
      say: 'If something goes wrong',
      why: 'Choose the computer and the time. The report is written from the log.',
      at: () => part('If something goes wrong'),
    },
  ],
  settings: [
    {
      say: 'Eight areas',
      why: 'Fees, office hours, suggested answers and more. Change words here and they change everywhere.',
      at: one('.areas'),
    },
  ],
  channels: [
    { say: 'Seven ways in and out', why: 'What came, what went, and what it cost.', at: one('.gateway') },
    { say: 'What a seat costs', why: 'Move the slider to your number of counsellors.', at: one('.costs.seat') },
  ],
  staff: [
    {
      say: 'Who works here',
      why: 'New students go to somebody who speaks their language and handles their course.',
      at: () => document.querySelectorAll('.teamcard')[1],
    },
    {
      say: 'Somebody new',
      why: 'Add a person here and give them a team.',
      at: () => withText('.title button', 'Person'),
    },
  ],
}
const pageNow = () => {
  const [a = '', b = ''] = location.hash.replace(/^#\/?/, '').split(/[/?]/)
  return tours[`${a}/${b}`] ? `${a}/${b}` : a
}

/** Follows one thing on the page, however the page moves. */
function useBox(find: (() => Element | null | undefined) | undefined, key: unknown, before?: () => boolean) {
  const [box, setBox] = useState<DOMRect | null>(null)
  const shown = useRef<Element | null>(null)
  useEffect(() => {
    if (!find) return setBox(null)
    shown.current = null
    const look = () => {
      if (before?.()) return
      const to = find()
      if (!to) return setBox(null)
      if (shown.current !== to) {
        shown.current = to
        const high = to.getBoundingClientRect().height
        to.scrollIntoView({ block: before ? 'nearest' : high < innerHeight * 0.6 ? 'center' : 'start' })
      }
      const r = to.getBoundingClientRect()
      setBox((o) => (o && o.x === r.x && o.y === r.y && o.width === r.width && o.height === r.height ? o : r))
    }
    look()
    const t = setInterval(look, 120)
    return () => clearInterval(t)
  }, [key])
  return box
}
/** The card beside the thing, under it or over it: wherever there is room. */
function Tip({ box, children }: { box: DOMRect | null; children: ReactNode }) {
  const wide = innerWidth > 720,
    w = 300,
    beside = box && box.right + w + 24 < innerWidth && box.width < innerWidth / 2,
    over = box && box.top > 230,
    under = box && box.bottom + 200 < innerHeight,
    place =
      !box || !wide || !(beside || over || under)
        ? undefined
        : beside
          ? { left: box.right + 16, top: Math.max(12, Math.min(box.top - 8, innerHeight - 210)) }
          : {
              left: Math.max(12, Math.min(box.right - w, innerWidth - w - 12)),
              ...(over ? { bottom: innerHeight - box.top + 14 } : { top: box.bottom + 14 }),
            }
  // A large part of the page is framed as far as it can be seen.
  const top = box ? Math.max(box.top - 5, 4) : 0,
    left = box ? Math.max(box.left - 5, 4) : 0
  return (
    <>
      {box && (
        <i
          className="guidering"
          style={{
            left,
            top,
            width: Math.min(box.right + 5, innerWidth - 4) - left,
            height: Math.max(0, Math.min(box.bottom + 5, innerHeight - 4) - top),
          }}
        />
      )}
      <aside
        className={`guide ${place ? '' : 'low'} ${!wide && box && box.top > innerHeight * 0.55 ? 'high' : ''}`}
        style={place}
        aria-label="Guide"
        aria-live="polite"
      >
        {children}
      </aside>
    </>
  )
}

/** One page, explained on the spot. */
export function PageTour({ close, minute }: { close: () => void; minute: () => void }) {
  const [page] = useState(pageNow),
    [stops] = useState(() => (tours[page] ?? []).filter((t) => t.at())),
    [n, setN] = useState(0)
  const stop = stops[n],
    box = useBox(stop?.at, n)
  useEffect(() => {
    const gone = () => pageNow() !== page && close()
    addEventListener('hashchange', gone)
    return () => removeEventListener('hashchange', gone)
  }, [])
  const last = n >= stops.length - 1
  return (
    <Tip box={box}>
      <small>{stops.length > 1 ? `This page, ${n + 1} of ${stops.length}` : 'This page'}</small>
      <b>{stop?.say ?? 'Nothing to point at here'}</b>
      <p>{stop?.why ?? 'Open Today, or take the first minute.'}</p>
      <span className="row">
        <button className="main" onClick={() => (last ? close() : setN(n + 1))}>
          {last ? 'Done' : 'Next'}
        </button>
        <button className="light" onClick={last ? minute : close}>
          {last ? 'Show me the first minute' : 'Close'}
        </button>
      </span>
    </Tip>
  )
}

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
    [step, setStep] = useState(0)
  const lang = useLang()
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
  // Each time it begins with whoever is waiting now.
  useState(() => {
    taken = null
    written = false
    passed.clear()
  })
  // Whoever is ahead of the guide isn't sent back.
  const [round, again] = useState(0)
  const box = useBox(s?.at, `${chapter}.${step}.${round}`, () => {
    if (!s!.done()) return false
    setStep((n) => n + 1)
    return true
  })
  // What it wants to show may not be there: everybody is answered, or nothing is due. Then it says so instead of standing still.
  useEffect(() => {
    if (!s || box) return
    const t = setTimeout(
      () => {
        if (chapter || !taken) return setStep(c.steps.length)
        // This student has nothing left that can be shown. Somebody else has.
        passed.add(taken.name)
        taken = null
        written = false
        setStep(0)
        again((n) => n + 1)
      },
      chapter ? 4000 : 1800,
    )
    return () => clearTimeout(t)
  }, [chapter, step, !box, round])
  const total = c.steps.length
  return (
    <Tip box={s ? box : null}>
      <small>{s ? `${['Counsellor', 'Team lead', 'Manager'][chapter]}, step ${step + 1} of ${total}` : 'Done'}</small>
      <b>{s ? s.say() : c.end()}</b>
      <p>{s ? s.why() : c.endWhy()}</p>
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
    </Tip>
  )
}
