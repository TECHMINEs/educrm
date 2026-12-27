/**
 * In India an SMS only arrives if its text was registered with the phone companies (DLT). What is filled in may be
 * 30 characters long at most. So counsellors choose a registered text, and EduCRM fills it in.
 */
export type SmsText = {
  /** The number that the SMS provider gave this text. */
  id: string
  text: string
  /** What it answers: one of the reader's topics, or nothing. */
  topic: string
}
export const gaps = ['{name}', '{course}', '{fee}', '{date}'] as const
const longest = 30

/** The text for one student, or null if something is missing or too long. */
export function fillSms(t: SmsText, values: Record<string, string>): string | null {
  let fits = true
  const text = t.text.replace(/\{\w+\}/g, (gap) => {
    const value = (values[gap] ?? '').trim()
    if (!value || value.length > longest) fits = false
    return value
  })
  return fits ? text : null
}
/** Which registered text is this, and what was filled in? The provider wants both. */
export function readSms(texts: SmsText[], text: string): { id: string; values: string[] } | null {
  for (const t of texts) {
    const pattern = t.text
      .split(/\{\w+\}/)
      .map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join(`(.{1,${longest}}?)`)
    const m = new RegExp(`^${pattern}$`, 'su').exec(text)
    if (m) return { id: t.id, values: m.slice(1) }
  }
  return null
}
export const practiceTexts: SmsText[] = [
  {
    id: 'made-up-1',
    topic: '',
    text: 'Dear {name}, thank you for contacting Aravalli Institute. Your counsellor will call you today.',
  },
  {
    id: 'made-up-2',
    topic: 'fees',
    text: 'The fee for {course} at Aravalli Institute is {fee} a year, payable in two parts.',
  },
  {
    id: 'made-up-3',
    topic: 'deadline',
    text: 'Applications for {course} at Aravalli Institute are open until {date}.',
  },
  {
    id: 'made-up-4',
    topic: 'documents',
    text: 'Dear {name}, papers are missing for your {course} application at Aravalli Institute. Please send them to us.',
  },
  {
    id: 'made-up-5',
    topic: 'visit',
    text: 'Dear {name}, you are welcome at Aravalli Institute from Monday to Saturday, 10 AM to 5 PM.',
  },
  {
    id: 'made-up-6',
    topic: 'callme',
    text: 'Dear {name}, could we speak at {date} instead? Reply YES to confirm. Aravalli Institute.',
  },
]
