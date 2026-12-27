/** What a form needs so that somebody can answer it. The student's page asks this before it sends, and says what is missing. */
export type FormFields = {
  phone: string
  email: string
  allowed: string[]
  /** null: not said yet. */
  under18: boolean | null
  parentPhone: string
}
/** Ten digits as they are used in India, with or without the country, or a number from abroad with its +. */
export const phoneFits = (x: string) => {
  const d = x.replace(/[\s().-]/g, '')
  return /^(?:(?:\+?91|0)?[6-9]\d{9}|\+(?!91)[1-9]\d{7,14})$/.test(d)
}
export const emailFits = (x: string) => /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(x.trim())
export const needsPhone = (allowed: string[]) => allowed.some((c) => ['whatsapp', 'sms', 'call'].includes(c))
/** Can the office answer at all? Asked on the page, and once more in the office, where anybody's letter can arrive. */
export function routeProblem(f: Pick<FormFields, 'phone' | 'email' | 'allowed'>): string {
  if (!f.allowed.length) return 'Choose at least one way for the answer.'
  if (needsPhone(f.allowed) && !phoneFits(f.phone)) return 'Please give a phone number that we can answer.'
  if (f.allowed.includes('email') && !emailFits(f.email)) return 'For an answer by email we need your email address.'
  if (f.allowed.includes('video') && !f.allowed.some((c) => ['webchat', 'whatsapp', 'email'].includes(c)))
    return 'The link to a video call has to reach you. Please choose chat, WhatsApp or email too.'
  return ''
}
export const MAX_TEXT = 2000
/** Check trimmed message length before sending, so nothing is sent blank or cut off silently. */
export function textProblem(text: string): string {
  const t = text.trim()
  if (!t) return 'Please write your question.'
  if (t.length > MAX_TEXT)
    return `Please shorten your question to ${MAX_TEXT.toLocaleString('en-IN')} characters or fewer (currently ${t.length.toLocaleString('en-IN')}).`
  return ''
}
export function formProblem(f: FormFields & { text?: string }): string {
  const route = routeProblem(f)
  if (route) return route
  if (f.phone.trim() && !phoneFits(f.phone)) return 'Please check the phone number.'
  if (f.text !== undefined) {
    const tp = textProblem(f.text)
    if (tp) return tp
  }
  if (f.under18 === null) return 'Please say whether you are 18 or older.'
  if (f.under18 && !phoneFits(f.parentPhone)) return 'We need the phone number of a parent, because we ask them first.'
  return ''
}
