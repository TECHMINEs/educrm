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
        say: () => (taken ? `Open ${taken.name}` : 'Checking the queue'),
        why: () => 'You are Asha, a counsellor. The list says who comes next, and why.',
        at: () => (taken ?? take()) && withText('.queue li button', taken!.name),
        done: () => Boolean(taken && withText('.head h1', taken.name)),
      },
      {
        say: () => `Choose “${taken?.topic}”`,
        why: () =>
          (taken?.many ?? 1) > 1
            ? `${first()} asked ${taken!.many} questions across channels. They are all tracked here so you can answer them one by one.`
            : `This is the question ${first()} asked.`,
        at: () => withText('.asks .chip', taken!.topic),
        done: () => withText('.asks .chip', taken!.topic)?.getAttribute('aria-pressed') === 'true',
      },
      {
        say: () => 'Press “Insert reply”',
        why: () => 'An approved reply is ready to insert. You can edit it or write your own before sending.',
        at: () => withText('button', 'Insert reply'),
        done: () => (written = Boolean(box()?.value.trim())),
      },
      {
        say: () =>
          written && !box()?.value.trim() && all('.told:not(.lost)').length ? 'Reply queued' : 'Press “Send”',
        why: () =>
          written && !box()?.value.trim() && all('.told:not(.lost)').length
            ? 'You can take it back while it waits. Status updates as soon as it leaves.'
            : `The reply is sent to ${first()}. Contact numbers stay masked the whole time.`,
        at: () => all('button.main').find((b) => b.textContent?.trim() === 'Send'),
        // Advance only after the server/provider marks the message accepted, sent, delivered, or read.
        done: () => written && !box()?.value.trim() && all('.told[data-accepted]').length > 0,
      },
    ],
    end: () => (taken ? `Reply sent to ${first()}` : 'Queue is clear'),
    endWhy: () =>
      !taken
        ? 'No student is waiting for a quick reply right now. Click “Be the student” above to send a new question.'
        : taken.many > 1
          ? `Watch for a moment — ${first()} will reply shortly. Any unanswered questions stay open so nothing slips through.`
          : `Watch for a moment — ${first()} will reply shortly. That is the core counsellor workflow.`,
    next: 'Next: Team lead view',
  },
  {
    person: 2,
    page: 'team',
    steps: [
      {
        say: () => 'Press “Show the files”',
        why: () => 'You are Rohit, the team lead. Some families still have open items ahead of an upcoming deadline.',
        at: () => document.querySelector('.rescueline') ?? withText('button', 'Show the files'),
        done: () => all('.rescued li').length > 0,
      },
    ],
    end: () => 'Every at-risk file surfaced',
    endWhy: () => 'Each row shows who is waiting, what is missing, and the next recommended action.',
    next: 'Next: Manager view',
  },
  {
    person: 1,
    page: 'breakin',
    steps: [
      {
        say: () => 'Press “Run all twelve”',
        why: () =>
          'You are Meera, the manager. Run twelve simulated attacks against the office gateway to verify every safeguard.',
        at: () => withText('button', 'Run all twelve'),
        done: () => Boolean(withText('h1, h2, h3, p, b', 'none got in')),
      },
    ],
    end: () => 'All twelve attacks blocked',
    endWhy: () =>
      'That covers EduCRM end-to-end: fast replies, zero missed deadlines, and student data kept inside the office.',
  },
]

/** What stands on each page and what it is for. The same button explains whichever page somebody is on. */
type Stop = { say: string; why: string; at: () => Element | null | undefined }
const part = (title: string) => withText('#page h2', title)?.closest('section, .pair > *'),
  one = (s: string) => () => document.querySelector(s)
const tours: Record<string, Stop[]> = {
  today: [
    {
      say: 'Waiting queue',
      why: 'First whoever stands at the desk, then missed appointments and lost answers, then the longest wait. Each student has one reason. Select one to open their file.',
      at: one('.queue'),
    },
    {
      say: 'Unified timeline',
      why: 'WhatsApp, calls, SMS, email, web chat, video, and walk-ins all appear in one chronological timeline.',
      at: one('.timeline'),
    },
    {
      say: 'Reply composer',
      why: 'Approved replies are suggested automatically. Click “Insert reply” or type your own, then press “Send”.',
      at: one('.write'),
    },
    {
      say: 'Stage & actions',
      why: 'Update the student’s stage or start an office call or video meeting from here.',
      at: one('.head .acts'),
    },
  ],
  week: [
    {
      say: 'Calls and visits',
      why: 'Scheduled appointments for the week. Switch to “Everything” to include follow-up tasks.',
      at: one('.weeksum'),
    },
    { say: 'Open a student', why: 'Click any name to open their full file.', at: one('.sevendays') },
  ],
  stages: [
    {
      say: 'Admissions pipeline',
      why: 'Each column represents a stage. Drag a card forward or click the arrow to move a student to the next stage.',
      at: one('.board'),
    },
  ],
  students: [
    { say: 'Filter by stage', why: 'Click any stage count to narrow the list.', at: one('.pipeline') },
    { say: 'Search', why: 'Search by name, city, course, or student reference.', at: one('.filters') },
    {
      say: 'Student directory',
      why: 'Click a name to open their file. Bulk export is disabled for all roles.',
      at: one('.students'),
    },
  ],
  office: [
    {
      say: 'Live overview',
      why: 'The three figures of the day. Click “Students waiting” to see who they are.',
      at: one('.band'),
    },
    {
      say: 'Action items',
      why: 'Decisions that need your attention, each with a direct action button.',
      at: one('.decide'),
    },
    {
      say: 'Live office floor',
      why: 'Each sheet on a desk represents a waiting student. Click any desk to view its workload.',
      at: one('.floorpage .title .choices'),
    },
  ],
  team: [
    {
      say: 'Absent team member',
      why: 'Use “Review handover” to reassign waiting students and due calls to available colleagues.',
      at: one('.leadtop'),
    },
    {
      say: 'Upcoming deadline',
      why: 'Families with open items before the deadline, paired with the next step for each.',
      at: one('.rescue'),
    },
    {
      say: 'Team workload',
      why: 'Check desk capacity and longest wait times. Uncheck “Here” when someone goes on leave.',
      at: () => part('Counsellors'),
    },
  ],
  results: [
    {
      say: 'Date range',
      why: 'Switch between 7 days, 30 days, 90 days, or a full year.',
      at: one('.title .choices'),
    },
    { say: 'Daily summary', why: 'Key highlights for the day summarized in plain sentences.', at: one('.dayinwords') },
    {
      say: 'Conversion funnel',
      why: 'See how students progress through each stage to enrolment.',
      at: () => part('How far students get'),
    },
  ],
  'results/wins': [
    {
      say: 'Key correlation',
      why: 'Compare application rates for fast vs. slower responses using your office’s own data.',
      at: one('.winshead'),
    },
    {
      say: 'Habit comparison',
      why: 'Each bar shows application rates with and without each practice.',
      at: one('.factors'),
    },
  ],
  security: [
    {
      say: 'Unusual activity',
      why: 'Patterns that differ from a user’s baseline activity. Review context before acting.',
      at: one('.unusual'),
    },
    {
      say: 'Audit log',
      why: 'Every file view and blocked request, hash-chained so any tampering is immediately flagged.',
      at: one('.chain'),
    },
  ],
  'security/computers': [
    {
      say: 'Registered computers',
      why: 'Only approved office devices can access student records. Click “Block” to revoke one immediately.',
      at: () => part('Registered computers'),
    },
  ],
  'security/log': [
    {
      say: 'Screen code lookup',
      why: 'Enter the code shown in a screen photo to trace which user and device viewed it and when.',
      at: () => part('Someone photographed'),
    },
  ],
  breakin: [
    {
      say: 'Test your defences',
      why: 'Run twelve simulated attacks and see which security gate blocks each one.',
      at: () => withText('button', 'Run all twelve'),
    },
    {
      say: 'Run individually',
      why: 'Click “Try it”, then inspect what happened in the log.',
      at: one('.breakin > ul li'),
    },
  ],
  privacy: [
    {
      say: 'Data rights requests',
      why: 'Manage copy, correction, and deletion requests with their legal deadlines.',
      at: () => part('Requests from students'),
    },
    {
      say: 'Incident reporting',
      why: 'Select a device and time window to generate a breach report directly from the audit log.',
      at: () => part('If something goes wrong'),
    },
  ],
  settings: [
    {
      say: 'Configuration sections',
      why: 'Manage fees, office hours, approved replies, SMS templates, and network rules in one place.',
      at: one('.areas'),
    },
  ],
  channels: [
    {
      say: 'Seven-channel gateway',
      why: 'Inspect connection health, message volume, and costs across all channels.',
      at: one('.gateway'),
    },
    {
      say: 'Cost per seat',
      why: 'Adjust team size and assumptions to estimate monthly operating cost per counsellor.',
      at: one('.costs.seat'),
    },
  ],
  staff: [
    {
      say: 'Team roster',
      why: 'Incoming leads are routed automatically by language, course, and open capacity.',
      at: () => document.querySelectorAll('.teamcard')[1],
    },
    {
      say: 'Add staff',
      why: 'Create a new account and assign it to a team.',
      at: () => withText('.title button', 'Person'),
    },
  ],
}
const pageNow = () => {
  const [a = '', b = ''] = location.hash.replace(/^#\/?/, '').split(/[/?]/)
  return tours[`${a}/${b}`] ? `${a}/${b}` : a
}

/** Follows one thing on the page, however the page moves. */
function useBox(
  find: (() => Element | null | undefined) | undefined,
  key: unknown,
  before?: () => boolean,
  watch?: () => string,
) {
  const [box, setBox] = useState<DOMRect | null>(null)
  const [, setSeen] = useState('')
  const shown = useRef<Element | null>(null)
  useEffect(() => {
    if (!find) return setBox(null)
    shown.current = null
    const look = () => {
      if (watch) {
        const now = watch()
        setSeen((prev) => (prev === now ? prev : now))
      }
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
  const box = useBox(
    s?.at,
    `${chapter}.${step}.${round}`,
    () => {
      if (!s!.done()) return false
      setStep((n) => n + 1)
      return true
    },
    s ? () => `${s.say()}|${s.why()}` : undefined,
  )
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
          {s || c.next ? 'Explore on my own' : 'Explore'}
        </button>
      </span>
    </Tip>
  )
}
