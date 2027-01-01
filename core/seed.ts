import { hidePassword } from './crypto.ts'
import { fits, taken } from './slots.ts'
import { madeUpCutoff } from './rescue.ts'
import { practiceTexts } from './sms.ts'
import { day, hour, minute, parentChecks, startOfToday, unknownDelivery, type Office, type Visitor } from './office.ts'
import { topics } from './words.ts'
import { dateIn, opensNext } from './hours.ts'
import { fromB64 } from './crypto.ts'
import { specimen } from './specimen.ts'
import { papers } from './types.ts'
import { mayShare, moveApplication, planApplication, saveOffer, setStep, wish } from './offers.ts'
import type { Channel, Stage } from './types.ts'

/** A made-up college with made-up students. Every record goes through the same gateway as a real one. No real person is in it. */
export const practicePassword = 'practice'
const staff: [string, 'manager' | 'lead' | 'counsellor', number, string[], string[]][] = [
  ['Meera Kulkarni', 'manager', 0, [], []],
  ['Rohit Bansal', 'lead', 1, [], []],
  ['Farah Siddiqui', 'lead', 2, [], []],
  ['Joseph Mathew', 'lead', 3, [], []],
  ['Asha Verma', 'counsellor', 1, ['English', 'Hindi'], ['BBA', 'B.Com']],
  ['Karan Malhotra', 'counsellor', 1, ['English', 'Hindi', 'Punjabi'], ['BBA', 'MBA']],
  ['Neha Joshi', 'counsellor', 1, ['English', 'Hindi', 'Marathi'], ['B.Com', 'BA Design']],
  ['Imran Khan', 'counsellor', 1, ['English', 'Hindi', 'Urdu'], ['BBA', 'B.Com']],
  ['Divya Nair', 'counsellor', 2, ['English', 'Malayalam', 'Tamil'], ['BCA', 'B.Tech CSE']],
  ['Suresh Yadav', 'counsellor', 2, ['Hindi', 'English'], ['B.Tech CSE', 'BCA']],
  ['Pooja Reddy', 'counsellor', 2, ['English', 'Telugu', 'Kannada'], ['B.Tech CSE']],
  ['Aman Gill', 'counsellor', 2, ['English', 'Punjabi', 'Hindi'], ['BCA']],
  ['Ritika Sen', 'counsellor', 3, ['English', 'Bengali', 'Hindi'], ['BA Design', 'MBA']],
  ['Harsh Patel', 'counsellor', 3, ['English', 'Gujarati', 'Hindi'], ['MBA', 'BBA']],
  ['Lakshmi Iyer', 'counsellor', 3, ['English', 'Tamil', 'Kannada'], ['MBA', 'BA Design']],
  ['Vikas Chauhan', 'counsellor', 3, ['Hindi', 'English'], ['BA Design', 'BBA']],
]
const first =
  'Aarav Ishita Kabir Riya Arjun Ananya Vihaan Sneha Aditya Kavya Rohan Priya Dev Nisha Yash Tanvi Manav Simran Harshit Pallavi Nikhil Aisha Zoya Faisal Gurpreet Jasleen Ayesha Rahul Komal Tushar Megha Varun Shruti Ankit Bhavna Siddharth Muskan Parth Sakshi Raghav Aditi Kunal Swati Mohit Deepika Sahil Ira Naman Trisha Omkar'.split(
    ' ',
  )
const last =
  'Sharma Gupta Singh Mehta Rao Das Chopra Agarwal Mishra Thakur Saxena Bose Pillai Shaikh Arora Kapoor Jain Tiwari Naidu Dutta Bhatt Rawat Sethi Goswami Menon Ahuja Tyagi Kaur Dubey Hegde'.split(
    ' ',
  )
const cities: [string, string[]][] = [
  ['Gurgaon', ['Hindi', 'English']],
  ['Delhi', ['Hindi', 'English']],
  ['Faridabad', ['Hindi']],
  ['Rewari', ['Hindi']],
  ['Jaipur', ['Hindi', 'English']],
  ['Lucknow', ['Hindi']],
  ['Patna', ['Hindi']],
  ['Chandigarh', ['Punjabi', 'English']],
  ['Ludhiana', ['Punjabi']],
  ['Kolkata', ['Bengali', 'English']],
  ['Ahmedabad', ['Gujarati', 'Hindi']],
  ['Hyderabad', ['Telugu', 'English']],
  ['Bengaluru', ['Kannada', 'English']],
  ['Chennai', ['Tamil', 'English']],
  ['Kochi', ['Malayalam', 'English']],
  ['Pune', ['Marathi', 'English']],
]
const sources: [string, Channel, number][] = [
  ['Website form', 'webchat', 24],
  ['WhatsApp', 'whatsapp', 26],
  ['Instagram ad', 'whatsapp', 16],
  ['Google ad', 'webchat', 9],
  ['Call', 'call', 9],
  ['Email', 'email', 5],
  ['Walk-in', 'walkin', 6],
  ['School fair', 'walkin', 5],
]
const notes = [
  'Father wants to see the campus before paying.',
  'Comparing with a college in Noida. Fees matter most.',
  'Good marks, waiting for the result of the scholarship test.',
  'Prefers a call after 6 PM, she is at coaching till then.',
  'Asked twice about hostel safety. Sent photos.',
  'Wants BCA but maths is weak. Explained the bridge course.',
  'Mother speaks Marathi, call her if needed.',
  'Will decide after board practicals.',
]
const steps = [
  'Send fee sheet',
  'Call after coaching',
  'Check scholarship',
  'Fix campus visit',
  'Ask for marksheet',
  'Follow up on form',
  'Talk to parents',
]

function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function seed(o: Office, clock: { at: number }, count = 420) {
  for (const _ of seeding(o, clock, count));
}
/** The same in small pieces, so that a browser can show how far it is. */
export function* seeding(o: Office, clock: { at: number }, count = 420): Generator<number> {
  const end = clock.at,
    r = dice(2026)
  const pick = <T>(list: readonly T[]): T => list[Math.floor(r() * list.length)]!
  const chance = (p: number) => r() < p
  o.db.run('SAVEPOINT seed')
  o.tracks = false
  try {
    for (const [i, name] of ['Commerce', 'Technology', 'Design and MBA'].entries())
      o.db.run('INSERT INTO teams (id, name) VALUES (?,?)', i + 1, name)
    const hashed = hidePassword(practicePassword)
    const people = staff.map(([name, role, team, languages, courses], i) => ({
      id: o.addPerson({
        name,
        role,
        team_id: team || null,
        languages,
        courses,
        capacity: 45 + (i % 3) * 5,
        password: '',
        hashed,
      }),
      role,
    }))
    // The keys of these computers were thrown away: they fill the list, and nobody can use them.
    for (let i = 1; i <= people.length; i++)
      o.db.run(
        'INSERT INTO devices (name, public_key, added_by, added_at, seen_at) VALUES (?,?,1,?,?)',
        i === 1 ? 'Manager’s room' : i <= 4 ? `Team lead ${i - 1}` : `Counter ${i - 4}`,
        `made-up-${i}`,
        end - 90 * day,
        end - Math.floor(r() * 3 * hour),
      )
    o.db.run(
      'INSERT INTO devices (name, public_key, added_by, added_at, seen_at, blocked_at) VALUES (?,?,1,?,?,?)',
      'Old reception PC',
      'made-up-old',
      end - 200 * day,
      end - 21 * day,
      end - 20 * day,
    )
    const at = (personId: number): Visitor => ({
      person: o.person(personId)!,
      deviceId: personId,
      address: `192.168.1.${20 + personId}`,
      sessionPrint: '',
    })
    o.settings.smsTexts = practiceTexts
    // The next Republic Day, so that the list of holidays is not empty.
    const year = Number(dateIn(end).slice(0, 4)),
      holiday = `${dateIn(end) <= `${year}-01-26` ? year : year + 1}-01-26`
    o.settings.hours = { ...o.settings.hours, off: [{ day: holiday, name: 'Republic Day' }] }
    // Two families want the same hour. They mean the same next working day, also when one writes before midnight and the other after it, or when tomorrow is a Sunday.
    const eleven = (ago: number) => {
      const then = opensNext(o.settings.hours, startOfToday(end - 44 * minute) + day - 1)!,
        days = Math.round((startOfToday(then) - startOfToday(end - ago * minute)) / day),
        weekday = new Date(then + 5.5 * hour).getUTCDay()
      return {
        english:
          ['today', 'tomorrow'][days] ??
          `on ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][weekday]}`,
        hinglish:
          ['Aaj', 'Kal'][days] ??
          `${['Ravivar', 'Somvar', 'Mangalvar', 'Budhvar', 'Guruvar', 'Shukravar', 'Shanivar'][weekday]} ko`,
      }
    }
    /** An SMS is always one of the registered texts. */
    const write = (v: Visitor, id: number, channel: Channel, text: string) => {
      const texts = channel === 'sms' ? o.smsFor(o.db.get('SELECT * FROM students WHERE id = ?', id)) : null
      return o.send(v, id, channel, texts ? texts[0]!.text : text)
    }
    const deliver = o.deliver
    o.deliver = (_out, eventId) => o.sent(eventId, `made-up-${eventId}`)

    for (const [name, line] of [
      ['Fee sheet 2027', 'BBA 1,85,000 a year. BCA 1,60,000 a year. Two parts, July and December.'],
      ['Hostel and meals', 'Shared room with meals: 96,000 a year. Separate houses for girls and boys.'],
      ['Placement report 2026', 'Made-up figures for practice.'],
    ] as const)
      o.addSheet(null, name, tinyPdf(`${name} (made up)`, line))

    // Each step waits in a list by time, so that the log is written in the order in which things happened.
    const plan: { at: number; do: () => void }[] = []
    const inHours = (t: number) => {
      const d = startOfToday(t)
      const h = (t - d) / hour
      return h < 9.5 ? d + 9.5 * hour + r() * hour : h > 18.5 ? d + day + 9.5 * hour + r() * 2 * hour : t
    }
    const weights = sources.reduce((a, s) => a + s[2], 0)
    for (let i = 0; i < count; i++) {
      let w = r() * weights
      const source = sources.find((s) => (w -= s[2]) < 0) ?? sources[0]!
      const age = Math.pow(r(), 1.2) * 62 * day
      const born = Math.min(
        end - minute * (3 + r() * 40),
        source[1] === 'walkin' || source[1] === 'call' || chance(0.7)
          ? Math.min(inHours(end - age), end - minute * 20)
          : end - age,
      )
      const [city, spoken] = pick(cities),
        language = pick(spoken),
        name = `${pick(first)} ${pick(last)}`.replace(/^(Riya Sharma|Ira Kapoor|Ananya Agarwal)$/, (x) =>
          // These three have a part of their own to play, so chance makes no second one.
          x.replace(/ .*/, ' Banerjee'),
        )
      const course = pick(['BBA', 'BBA', 'BCA', 'BCA', 'B.Com', 'B.Tech CSE', 'B.Tech CSE', 'MBA', 'BA Design'])
      const under18 = course !== 'MBA' && chance(0.16)
      const hasParent = under18 && chance(0.85)
      // 98000 0xxxx: one block, so that made-up numbers are easy to recognise.
      const phone = `+9198000${String(10000 + i * 7).padStart(5, '0')}`,
        parentPhone = `+9198001${String(10000 + i * 7).padStart(5, '0')}`,
        email = `${name.toLowerCase().replace(' ', '.')}${i}@example.com`
      const channel = source[1]
      const topic = pick(topics.filter((t) => !['no', 'payment', 'parent'].includes(t.key)))
      const say = () => {
        const t = pick(topics.filter((x) => !['no', 'parent', 'payment'].includes(x.key)))
        return pick(t.examples)
      }
      const from =
        channel === 'email' ? { email, phone } : channel === 'webchat' ? { phone, email, chat: `chat-${i}` } : { phone }
      const form = source[0] === 'Website form' || source[0] === 'Google ad'
      let id = 0
      const age0 = end - born
      const goes = r() + Math.min(0.35, age0 / (60 * day))
      // Made-up students behave a little like real ones: a quick answer and a talk go together with an application.
      const wait = 3 + Math.pow(r(), 3) * 150,
        talks = chance(0.55)
      let target: Stage =
        age0 < 2 * hour
          ? 'New'
          : goes < 0.2
            ? 'New'
            : goes < 0.48
              ? 'Contacted'
              : goes < 0.68
                ? 'Counselled'
                : goes < 0.8
                  ? 'Applied'
                  : goes < 0.9
                    ? 'Documents'
                    : goes < 0.98
                      ? 'Offer'
                      : goes < 1.13
                        ? 'Enrolled'
                        : 'Closed'
      if (age0 > 2 * day) {
        const early = ['New', 'Contacted', 'Counselled'].includes(target),
          quick = wait < 25
        if (early && quick && chance(talks ? 0.6 : 0.3))
          target = pick<Stage>(['Applied', 'Documents', 'Offer', 'Enrolled'])
        else if (!early && target !== 'Closed' && !quick && chance(talks ? 0.45 : 0.7)) target = 'Contacted'
      }
      plan.push({
        at: Math.floor(born),
        do: () => {
          // Whoever wrote at night has the reply that the office gives by itself.
          o.settings.closed = { ...o.settings.closed, on: true, answer: true }
          id = o.receive({
            channel,
            kind: form ? 'form' : channel === 'call' ? 'call' : channel === 'walkin' ? 'visit' : 'message',
            from,
            at: clock.at,
            text: channel === 'call' ? '' : channel === 'walkin' ? pick(notes) : pick(topic.examples),
            about: {
              name,
              course,
              city,
              language,
              ...(form || channel === 'walkin' || under18 ? { under18 } : {}),
              parentPhone: hasParent ? parentPhone : undefined,
              source: source[0],
              ...(channel === 'call' ? { seconds: 40 + Math.floor(r() * 300) } : {}),
              ...(form || channel === 'walkin'
                ? {
                    allowed: (['whatsapp', 'call', 'email', 'sms', 'webchat', 'video'] as Channel[]).filter(
                      (c) => c === 'whatsapp' || c === 'webchat' || chance(0.75),
                    ),
                  }
                : {}),
            },
          }).studentId
          o.settings.closed = { ...o.settings.closed, on: false }
        },
      })
      if (target === 'New' && age0 < 20 * hour && chance(0.8)) continue
      let t = born + minute * wait
      const step = (gap: number, work: () => void) => {
        t = inHours(t + gap)
        if (t < end - 2 * minute)
          plan.push({
            at: Math.floor(t),
            do: () => {
              try {
                work()
              } catch {
                /* consent or a parent stood in the way, as it would in the office */
              }
            },
          })
      }
      const skip = (): never => {
        throw new Error('skip')
      }
      const owner = () => at(o.db.get('SELECT owner_id FROM students WHERE id = ?', id)!.owner_id ?? 5)
      const good = (want: Channel): Channel => {
        const c = o.facts(id).ways.filter((x) => x.ok && ['whatsapp', 'email', 'sms', 'webchat'].includes(x.channel))
        return (c.find((x) => x.channel === want) ?? c[0])?.channel ?? skip()
      }
      if (under18) {
        step(0, () => {
          if (o.facts(id).hasParent) o.askParent(owner(), id)
        })
        if (hasParent && chance(0.8))
          step(hour * r() * 5, () => {
            o.receive({
              channel: 'whatsapp',
              kind: 'message',
              from: { phone: parentPhone },
              text: pick(['Yes', 'haan ji', 'YES']),
            })
            // Two answers are left, so that the check itself can be seen.
            if (chance(0.9)) o.checkParent(owner(), id, pick(parentChecks))
          })
      }
      step(0, () => {
        const v = owner(),
          answer = o.firstAnswer(v, id)
        write(
          v,
          id,
          good(channel),
          answer ?? `Hello, I am ${v.person.name.split(' ')[0]} from ${o.settings.college}. How can I help you?`,
        )
      })
      if (!under18 && chance(0.85))
        step(minute, () => {
          if (!o.facts(id).ageKnown) o.edit(owner(), id, { under18: false })
        })
      const rounds = 1 + Math.floor(r() * 3)
      for (let k = 0; k < rounds; k++) {
        const c = pick<Channel>(['whatsapp', 'whatsapp', 'whatsapp', 'webchat', 'email', 'sms'])
        step(hour * (0.3 + r() * 20), () => {
          const hasMail = 'email' in from,
            use = (c === 'webchat' && !('chat' in from)) || (c === 'email' && !hasMail) ? 'whatsapp' : c
          o.receive({
            channel: use,
            kind: 'message',
            from: use === 'email' ? { email } : use === 'webchat' ? { chat: `chat-${i}` } : { phone },
            text: chance(0.07) ? `my other number is 98002 ${String(10000 + i * 7)}` : say(),
          })
        })
        if (chance(age0 > 1.5 * day ? 0.98 : 0.6))
          step(minute * (3 + r() * 90), () => {
            const v = owner(),
              answer = o.firstAnswer(v, id)
            write(v, id, good(c), answer ?? 'Yes, of course. I will find out and write back today.')
          })
      }
      if (talks)
        step(hour * r() * 26, () => {
          const v = owner()
          if (o.facts(id).needsParent) skip()
          const call = o.call(v, id)
          const talked = chance(0.75)
          o.endCall(
            v,
            id,
            call.eventId,
            talked ? 'Talked' : 'No answer',
            talked && chance(0.6) ? pick(notes) : '',
            talked ? 60 + r() * 500 : 0,
          )
        })
      if (chance(0.12))
        step(day * r(), () => {
          const v = owner()
          if (!o.facts(id).ways.find((w) => w.channel === 'video')?.ok) skip()
          const call = o.call(v, id, true)
          o.endCall(v, id, call.eventId, 'Talked', 'Showed the campus and the hostel on video.', 300 + r() * 900)
        })
      if (target === 'Closed' && chance(0.4))
        step(hour, () => {
          o.receive({ channel: 'whatsapp', kind: 'message', from: { phone }, text: pick(['STOP', 'stop', 'बंद करो']) })
        })
      if (chance(0.1))
        step(day * r() * 3, () => {
          o.receive({
            channel: 'walkin',
            kind: 'visit',
            from: { phone },
            text: 'Came with a parent and saw the campus.',
          })
        })
      const path: Stage[] = ['Contacted', 'Counselled', 'Applied', 'Documents', 'Offer', 'Enrolled']
      if (target === 'Closed')
        step(day * r() * 2, () =>
          o.move(
            owner(),
            id,
            'Closed',
            pick(['Joined another college', 'Fees too high', 'Not interested', 'Can’t be reached', 'Not eligible']),
          ),
        )
      else
        for (const s of path.slice(1, path.indexOf(target) + 1))
          step(day * (0.2 + r() * 1.6), () => {
            const v = owner()
            if (under18 && !o.db.get('SELECT parent_ok_at FROM students WHERE id = ?', id)!.parent_ok_at) skip()
            if (s === 'Offer') for (const p of papers) o.paper(v, id, p, null, true)
            else if (s === 'Documents' && chance(0.6)) o.paper(v, id, pick(papers), null, true)
            o.move(v, id, s)
          })
      if (target !== 'Enrolled' && target !== 'Closed' && chance(0.6))
        plan.push({
          at: Math.min(end - 3 * minute, t + minute),
          do: () => {
            if (o.db.get('SELECT owner_id FROM students WHERE id = ?', id)!.owner_id)
              o.next(
                owner(),
                id,
                pick(steps),
                startOfToday(end) + day * (Math.floor(r() * 5) - 1) + (10 + Math.floor(r() * 7)) * hour,
              )
          },
        })
    }
    // One student from beginning to end, on all seven channels. She is the first that a new counsellor meets.
    {
      const phone = '+919800299001',
        email = 'riya.sharma@example.com',
        chat = 'chat-riya',
        asha = 5
      let id = 0
      const add = (ago: number, work: () => void) => plan.push({ at: Math.floor(end - ago), do: work }),
        me = () => at(asha)
      const comes =
        (channel: Channel, text: string, kind: 'message' | 'form' | 'visit' = 'message') =>
        () => {
          id = o.receive({
            channel,
            kind,
            from: kind === 'form' ? { phone, email, chat } : channel === 'email' ? { email } : { phone },
            text,
            about: {
              name: 'Riya Sharma',
              course: 'BBA',
              city: 'Gurgaon',
              language: 'Hindi',
              source: 'Website form',
              under18: false,
              ...(kind === 'form' ? { allowed: ['whatsapp', 'call', 'sms', 'email', 'webchat', 'video'] } : {}),
            },
          }).studentId
        }
      add(51 * hour, () => {
        comes('webchat', 'What is the total fee for BBA? Is there a scholarship?', 'form')()
        if (o.db.get('SELECT owner_id FROM students WHERE id = ?', id)!.owner_id !== asha)
          o.assign(id, asha, 'speaks Hindi, handles BBA', clock.at, null)
      })
      add(50.8 * hour, () =>
        write(
          me(),
          id,
          'webchat',
          'Hi Riya, the BBA fee is ₹1,85,000 a year. There is a scholarship of up to 40% on Class 12 marks. What did you get?',
        ),
      )
      add(47 * hour, comes('whatsapp', '12वीं में 92% हैं, छात्रवृत्ति मिलेगी?'))
      add(46.7 * hour, () =>
        write(me(), id, 'whatsapp', 'बहुत बढ़िया, रिया! 92% पर 30% छात्रवृत्ति मिलती है। क्या मैं आज आपको फ़ोन करूँ?'),
      )
      add(45 * hour, () => {
        const c = o.call(me(), id)
        o.endCall(
          me(),
          id,
          c.eventId,
          'Talked',
          'Father is worried about hostel safety. Wants to see the campus first.',
          380,
        )
      })
      add(44.9 * hour, () => o.move(me(), id, 'Counselled'))
      add(27 * hour, comes('email', 'Documents for BBA\nWhich papers should I bring when I visit?'))
      add(26.6 * hour, () =>
        write(
          me(),
          id,
          'email',
          'Hi Riya, please bring your Class 10 and 12 marksheets, one photo and an ID. See you soon.',
        ),
      )
      add(25 * hour, () => {
        const c = o.call(me(), id, true)
        o.endCall(me(), id, c.eventId, 'Talked', 'Showed her and her mother the girls’ hostel on video.', 720)
      })
      add(4.2 * hour, comes('walkin', 'Came with her father and saw the campus. Both liked the library.', 'visit'))
      add(4 * hour, () => o.move(me(), id, 'Applied'))
      add(3.4 * hour, () => {
        const r = o.receive({
          channel: 'whatsapp',
          kind: 'message',
          from: { phone },
          text: 'Class 12 marksheet',
          photos: [{ type: 'image/jpeg', data: fromB64(specimen) }],
        })
        o.paper(
          me(),
          id,
          'Class 12 marksheet',
          o.db.get('SELECT id FROM files WHERE event_id = ?', r.eventId)!.id,
          true,
        )
      })
      add(3 * hour, comes('sms', 'Reached home. Thank you for the tour!'))
      add(2.9 * hour, () =>
        write(
          me(),
          id,
          'whatsapp',
          'You are welcome, Riya. Your application form is open. Write any time if you get stuck.',
        ),
      )
      add(
        44 * minute,
        comes(
          'whatsapp',
          `Papa bhi baat karna chahte hain, unka number nau aath shunya shunya do nau nau shunya shunya do hai. Hostel ki fees kitni hai? ${eleven(44).hinglish} 11 baje call kijiye.`,
        ),
      )
    }
    // One student with three questions on two channels. A reply about one of them leaves the others open.
    {
      const phone = '+919800299002',
        email = 'ira.kapoor@example.com'
      const asks = (ago: number, channel: Channel, text: string, first = false) =>
        plan.push({
          at: Math.floor(end - ago),
          do: () => {
            const id = o.receive({
              channel,
              kind: first ? 'form' : 'message',
              from: first ? { phone, email } : channel === 'email' ? { email } : { phone },
              text,
              about: first
                ? {
                    name: 'Ira Kapoor',
                    course: 'BBA',
                    city: 'Gurgaon',
                    language: 'English',
                    source: 'Website form',
                    under18: false,
                    allowed: ['whatsapp', 'call', 'email'],
                  }
                : {},
            }).studentId
            if (first && o.db.get('SELECT owner_id FROM students WHERE id = ?', id)!.owner_id !== 5)
              o.assign(id, 5, 'speaks English, handles BBA', clock.at, null)
          },
        })
      asks(43 * minute, 'webchat', 'What is the BBA fee for a year?', true)
      asks(42 * minute, 'email', 'What is the last date for applications?')
      asks(36 * minute, 'whatsapp', 'Is there a hostel for girls?')
    }
    // One student who wants the hour that Riya wants. She has the same name on every day.
    let ananya = 0
    for (const [ago, does] of [
      [
        27 * hour,
        () => {
          ananya = o.receive({
            channel: 'webchat',
            kind: 'form',
            from: { phone: '+919800299003', email: 'ananya.agarwal@example.com', chat: 'chat-ananya' },
            text: 'Can I apply for B.Com with 62 percent?',
            about: {
              name: 'Ananya Agarwal',
              course: 'B.Com',
              city: 'Faridabad',
              language: 'Hindi',
              source: 'Website form',
              under18: false,
              allowed: ['whatsapp', 'call', 'sms', 'email', 'webchat', 'video'],
            },
          }).studentId
          if (o.db.get('SELECT owner_id FROM students WHERE id = ?', ananya)!.owner_id !== 5)
            o.assign(ananya, 5, 'speaks Hindi, handles B.Com', clock.at, null)
        },
      ],
      [
        26.8 * hour,
        () =>
          write(at(5), ananya, 'whatsapp', 'नमस्ते Ananya, जी हाँ। B.Com के लिए 12वीं में 50% चाहिए। क्या हम फ़ॉर्म साथ में भरें?'),
      ],
      [26.7 * hour, () => o.move(at(5), ananya, 'Contacted')],
    ] as [number, () => void][])
      plan.push({ at: Math.floor(end - ago), do: does })
    // Before Riya writes, Asha has answered everybody. After that, new questions come in for the whole office.
    const waiting = (more: string, ...values: unknown[]) =>
      o.db.all(
        `SELECT id, owner_id FROM students WHERE owner_id IS NOT NULL AND (under18 = 0 OR parent_ok_at IS NOT NULL) AND ${more}`,
        ...values,
      )
    plan.push({
      at: end - 44 * minute - 1000,
      do: () => {
        for (const s of waiting('waiting_since IS NOT NULL AND (owner_id = 5 OR waiting_since < ?)', end - 26 * hour)) {
          const v = at(s.owner_id),
            way = o.facts(s.id).ways.find((w) => w.ok && ['whatsapp', 'email', 'sms', 'webchat'].includes(w.channel))
          if (way)
            write(
              v,
              s.id,
              way.channel,
              'Thank you for waiting. I have checked, and yes, it is possible. Shall I call you today?',
            )
          else if (o.facts(s.id).ways.find((w) => w.channel === 'call')?.ok) {
            const c = o.call(v, s.id)
            o.endCall(v, s.id, c.eventId, 'Talked', '', 140)
          } else o.db.run('UPDATE students SET waiting_since = NULL WHERE id = ?', s.id)
        }
      },
    })
    const asks: [Channel, string][] = [
      ['whatsapp', 'fees kitni hai sir'],
      ['whatsapp', 'hostel available for girls?'],
      ['webchat', 'last date kya hai'],
      ['sms', `Please call me ${eleven(33).english} at 11 AM`],
      ['whatsapp', 'placement kaisa hai BBA ka'],
      ['email', 'What documents do I need?'],
      ['whatsapp', 'can my parents visit on Sunday'],
      ['whatsapp', 'payment ho gaya but receipt nahi mili'],
    ]
    for (const [i, ago] of [
      41, 38, 35, 33, 30, 27, 25, 22, 20, 17, 15, 13, 11, 9, 7, 5, 4, 3, 2, 37, 31, 24, 19,
    ].entries())
      plan.push({
        at: end - ago * minute,
        do: () => {
          const owner = [5, 6, 9, 5, 14, 10, 7, 5, 13, 11, 5, 15, 16, 9, 5, 10, 6, 14, 5, 8, 12, 8, 12][i]!,
            [channel, text] = asks[i % asks.length]!
          const list = waiting("owner_id = ? AND waiting_since IS NULL AND stage NOT IN ('Closed','Enrolled')", owner),
            kind = channel === 'email' ? 'email' : channel === 'webchat' ? 'chat' : 'phone'
          const c = (i === 3 ? [{ id: ananya }] : [...list.slice(i % 5), ...list].filter((s) => s.id !== ananya))
            .map((s) =>
              o.db.get('SELECT * FROM contacts WHERE student_id = ? AND kind = ? AND whose = ?', s.id, kind, 'student'),
            )
            .find(Boolean)
          if (!c) return
          const value = o.keys.unlock(c.value_enc, `contact:${c.student_id}`)
          o.receive({
            channel,
            kind: 'message',
            from: c.kind === 'email' ? { email: value } : c.kind === 'chat' ? { chat: value } : { phone: value },
            text,
          })
        },
      })
    // One counsellor behaves oddly, so that the manager has something to look into: many files after closing time, and a private number.
    const night = startOfToday(end) - 3.2 * hour,
      odd = end - night < 23 * hour ? night : startOfToday(end) + 18.9 * hour
    plan.push({
      at: odd,
      do: () => {
        const harsh = at(people.find((_, i) => staff[i]![0] === 'Harsh Patel')!.id)
        for (const [i, s] of o.db
          .all('SELECT id FROM students WHERE owner_id = ? ORDER BY last_at DESC LIMIT 34', harsh.person.id)
          .entries()) {
          clock.at = odd + i * 20_000
          o.open(harsh, s.id)
          if (i < 2)
            try {
              o.send(
                harsh,
                s.id,
                'whatsapp',
                'Call me on nine eight one one one four zero four zero four, I can help you better',
              )
            } catch {
              /* stopped, as it should be */
            }
        }
      },
    })
    plan.sort((a, b) => a.at - b.at)
    // In a real morning, counsellors have asked "is this chat yours?" long ago. Two students are left, to show the question.
    const settle = () => o.db.run('UPDATE contacts SET checked = 1 WHERE checked = 0')
    for (const [i, p] of plan.entries()) {
      clock.at = p.at
      p.do()
      settle()
      if (i % 10 === 0) yield i / plan.length
    }

    // A morning that needs a team lead: two people away, a few requests, one deletion.
    clock.at = end
    const students = (person: number, more = '') =>
      o.db
        .all(
          `SELECT id FROM students WHERE owner_id = ? AND stage NOT IN ('Enrolled','Closed') ${more} ORDER BY last_at DESC LIMIT 6`,
          person,
        )
        .map((s) => s.id as number)
    o.settings.closed = { ...o.settings.closed, on: true, answer: true }
    o.keepSettings()
    o.db.run("UPDATE people SET present = 0 WHERE name IN ('Imran Khan','Aman Gill')")
    const add = (id: number | undefined, kind: string, ago: number) => {
      if (id)
        o.db.run(
          'INSERT INTO privacy_requests (student_id, kind, asked_at, due_at) VALUES (?,?,?,?)',
          id,
          kind,
          end - ago * day,
          end + (90 - ago) * day,
        )
    }
    // A parent who agreed in the last minutes brings back an older question. Riya still comes first.
    o.db.run(
      'UPDATE students SET waiting_since = ? WHERE owner_id = 5 AND waiting_since < ? AND (under18 = 0 OR parent_ok_at IS NOT NULL)',
      end - 40 * minute,
      end - 44 * minute,
    )
    // Asha always has something planned for today, also in a small office where everybody else of hers waits.
    let planned: number | undefined = students(5, 'AND waiting_since IS NULL')[0]
    if (!planned) {
      // The newest of them. The oldest is Riya, whom everybody meets first.
      planned = students(5)[0]
      if (planned) o.db.run('UPDATE students SET waiting_since = NULL WHERE id = ?', planned)
    }
    if (planned) o.next(at(5), planned, 'Call after coaching', startOfToday(end) + 17 * hour)
    // Some plans are calls and visits at a fixed time, one family at a time. Around eleven stays free for Riya and Ananya.
    for (const x of o.db.all(
      "SELECT id, owner_id, next_at, next_step_enc FROM students WHERE next_at > ? AND next_kind IS NULL AND id <> ? AND stage <> 'Closed' ORDER BY id",
      end,
      planned ?? 0,
    )) {
      const step = o.brief(o.db.get('SELECT * FROM students WHERE id = ?', x.id)).nextStep,
        kind = /^Call|^Talk/.test(step) ? 'call' : /visit/.test(step) ? 'visit' : null,
        clock = ((x.next_at + 5.5 * hour) % day) / hour
      if (kind && (clock < 10 || clock > 12) && fits(o, x.next_at) && !taken(o, x.owner_id, x.next_at, x.id))
        o.db.run('UPDATE students SET next_kind = ? WHERE id = ?', kind, x.id)
    }
    o.settings.cutoffs = [madeUpCutoff(end)]
    o.keepSettings()
    // Before a deadline, not everything waits for the office: one receipt is missing, and one family has to send a photo again.
    const quiet = o.db
        .all(
          "SELECT id, owner_id FROM students s WHERE course = 'BBA' AND team_id = 1 AND owner_id <> 5 AND waiting_since IS NULL AND stage IN ('Contacted','Counselled','Applied','Documents') AND under18 = 0 AND age_known = 1 AND id <> ? ORDER BY owner_id = 6 DESC, last_at DESC",
          planned ?? 0,
        )
        .filter(
          (s) =>
            o.facts(s.id).ways.find((w) => w.channel === 'whatsapp')?.ok &&
            o.paperStates(s.id).every((p) => p.state === 'missing' || p.state === 'done') &&
            o.db.get("SELECT 1 FROM contacts WHERE student_id = ? AND kind = 'phone' AND whose = 'student'", s.id),
        ),
      [unsure, again] = quiet
    if (unsure) {
      clock.at = end - 22 * minute
      const before = o.deliver
      o.deliver = (_, e) => o.notSent(e, unknownDelivery, true)
      o.send(
        at(unsure.owner_id),
        unsure.id,
        'whatsapp',
        'Your form is complete except for the signature. Can you come by today?',
      )
      o.deliver = before
    }
    if (again) {
      const c = o.db.get(
        "SELECT value_enc FROM contacts WHERE student_id = ? AND kind = 'phone' AND whose = 'student' ORDER BY id LIMIT 1",
        again.id,
      )!
      clock.at = end - 34 * minute
      o.receive({
        channel: 'whatsapp',
        kind: 'message',
        from: { phone: o.keys.unlock(c.value_enc, `contact:${again.id}`) },
        text: 'Class 12 marksheet',
        photos: [{ type: 'image/jpeg', data: fromB64(specimen) }],
      })
      clock.at = end - 26 * minute
      const photo = o.paperStates(again.id).find((p) => p.kind === 'Class 12 marksheet')!.newest
      if (photo) {
        const { text } = o.paperAgain(at(again.owner_id), again.id, 'Class 12 marksheet', 'glare', photo)
        o.send(at(again.owner_id), again.id, 'whatsapp', text)
      }
    }
    clock.at = end
    // The copy goes by email, so it is asked for by somebody who has given one.
    const mailed =
      "AND id IN (SELECT student_id FROM contacts WHERE kind = 'email' AND whose = 'student' AND checked = 1 AND proven = 1)"
    add(students(6, mailed)[0] ?? students(5, mailed)[0], 'copy', 12)
    add(students(10)[2], 'delete', 3)
    add(students(14)[4], 'correct', 31)
    clock.at = end
    o.deliver = deliver
    o.tracks = true
    o.recallQuestions()
    // What was answered today counts as answered: where an approved answer went out to the question that it is meant for.
    for (const a of o.db.all(
      "SELECT id, student_id, person_id, at, json_extract(extra, '$.used') AS used FROM events WHERE direction = 'out' AND person_id IS NOT NULL AND at >= ? AND used IS NOT NULL AND used <> 'again'",
      startOfToday(end),
    )) {
      const q = o.db.get(
        "SELECT id, at FROM events WHERE student_id = ? AND direction = 'in' AND kind IN ('message','form') AND at <= ? ORDER BY at DESC, id DESC LIMIT 1",
        a.student_id,
        a.at,
      )
      if (q)
        o.db.run(
          'INSERT OR IGNORE INTO questions (student_id, event_id, topic, at, done_at, done_event, done_by) VALUES (?,?,?,?,?,?,?)',
          a.student_id,
          q.id,
          a.used,
          q.at,
          a.at,
          a.id,
          a.person_id,
        )
    }
    seedUniversities(o, at(1))
    o.db.run('RELEASE seed')
  } catch (error) {
    o.tracks = true
    o.db.run('ROLLBACK TO seed')
    o.db.run('RELEASE seed')
    throw error
  }
}

/** The smallest PDF that a reader opens: one page, two lines. */
function tinyPdf(title: string, line: string): Uint8Array {
  const safe = (t: string) => t.replace(/([\\()])/g, '\\$1')
  const stream = `BT /F1 20 Tf 60 760 Td (${safe(title)}) Tj /F1 12 Tf 0 -34 Td (${safe(line)}) Tj ET`
  const parts = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let out = '%PDF-1.4\n'
  const at: number[] = []
  parts.forEach((p, i) => {
    at.push(out.length)
    out += `${i + 1} 0 obj\n${p}\nendobj\n`
  })
  const start = out.length
  out += `xref\n0 6\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`
  return new TextEncoder().encode(out)
}

/**
 * Made-up universities, and two students who apply at more than one. They lie ready behind the switch in Settings, which is off:
 * the practice office is a single college until somebody presses it.
 */
export function seedUniversities(o: Office, v: Visitor) {
  const on = o.settings.universities,
    year = Number(dateIn(o.now()).slice(0, 4)) + 1,
    add = (university: string, course: string, mode: 'campus' | 'online' | 'distance', sums: (number | null)[]) =>
      saveOffer(o, v, {
        university,
        course,
        mode,
        intake: `July ${year}`,
        fee: sums[0]!,
        other: sums[1]!,
        room: sums[2] ?? null,
        deposit: sums[3] ?? null,
        lastDay: `${year}-06-30`,
        validUntil: `${year}-05-31`,
        source: 'Made-up fee sheet for practice',
      })
  o.settings.universities = true
  const [online, campus] = [
    add('Sahyadri Online University', 'BBA', 'online', [72_000, 3_000]),
    add('Kaveri College', 'BBA', 'campus', [118_000, 6_000, 84_000, 10_000]),
    add('Sahyadri Online University', 'BCA', 'online', [78_000, 3_000]),
    add('Vindhya Open University', 'BBA', 'distance', [31_000, null]),
    add('Kaveri College', 'B.Com', 'campus', [96_000, 6_000, 84_000, 10_000]),
    add('Vindhya Open University', 'MBA', 'distance', [52_000, 4_000]),
  ] as unknown as [number, number]
  // The first is always one of Asha's, who sits at the counsellor's desk in every demonstration. Nobody's stage changes by this.
  const students = o.db.all(
    "SELECT id, stage FROM students WHERE stage IN ('Applied','Documents','Offer') AND erased_at IS NULL AND owner_id IS NOT NULL AND (age_known = 1 AND under18 = 0) ORDER BY owner_id = 5 DESC, course = 'BBA' DESC, stage = 'Documents' DESC, id LIMIT 2",
  )
  for (const [i, s] of students.entries()) {
    const a = wish(o, v, s.id, online),
      b = wish(o, v, s.id, campus)
    moveApplication(o, v, s.id, a, 'draft')
    mayShare(o, v, s.id, a, { what: ['name', 'Class 12 marksheet'], how: 'desk', until: `${year}-06-30` })
    setStep(o, v, s.id, a, 'abc', 'seen')
    setStep(o, v, s.id, a, 'deb', 'said')
    moveApplication(o, v, s.id, a, 'sent')
    if (!i) {
      if (s.stage !== 'Applied') moveApplication(o, v, s.id, a, 'correct')
      planApplication(o, v, s.id, a, 'Send the corrected marksheet', dateIn(o.now()))
    }
    moveApplication(o, v, s.id, b, 'draft')
  }
  o.settings.universities = on
}
