import type { Channel } from './types.ts'

/** A spreadsheet from a school fair or a portal, read in the browser: nothing of it is sent before somebody has looked at it. */

/** Reads what a spreadsheet gives when it is copied or saved as CSV: commas, semicolons or tabs, with quotes. */
export function readTable(text: string): string[][] {
  text = text.replace(/^\ufeff/, '')
  const first = text.split('\n')[0] ?? '',
    mark = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0]!
  const rows: string[][] = [[]]
  let cell = '',
    quoted = false
  const end = () => {
    rows.at(-1)!.push(cell.trim())
    cell = ''
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === mark) end()
    else if (c === '\n') {
      end()
      rows.push([])
    } else if (c !== '\r') cell += c
  }
  end()
  return rows.filter((r) => r.some(Boolean))
}

export const columns = {
  name: /name|नाम/i,
  phone: /phone|mobile|contact|number|फ़ोन|फोन/i,
  email: /mail/i,
  course: /course|program|stream/i,
  city: /city|town|district|location/i,
  language: /lang/i,
  /** Whether this very student agreed. Without such a column, whoever brings the list answers for all of them. */
  agreed: /agree|consent|opt.?in|permission|सहमति/i,
} as const
type Column = keyof typeof columns
export type ListRow = Partial<Record<Column, string>>
/** The father's number isn't the student's, and his name isn't theirs. */
const family = /father|mother|parent|guardian|sibling|emergency|पिता|माता|अभिभावक/i,
  /** "Roll number" and "Form no." are numbers, and nobody answers there. */
  otherNumber = /roll|form|application|registration|enrol|serial|aadhaar|aadhar|pin ?code|house/i

export type Read = { rows: ListRow[]; has: Column[]; good: boolean }
/** Which column is which, and the rows by those names. `good`: there is a name, and a way to reach somebody. */
export function readList(text: string): Read {
  const table = readTable(text),
    head = table[0] ?? [],
    where = Object.fromEntries(
      Object.entries(columns).map(([k, r]) => [
        k,
        head.findIndex((h) => r.test(h) && !family.test(h) && !(k === 'phone' && otherNumber.test(h))),
      ]),
    ) as Record<Column, number>
  // "Parent's name" must not win over "Name", and "College name" not either.
  const exact = head.findIndex((h) => /^(?:student(?:'s|’s)? |full )?name$/i.test(h)),
    last = head.findIndex((h) => /^(?:last ?name|surname)$/i.test(h))
  if (exact >= 0) where.name = exact
  const has = (Object.keys(where) as Column[]).filter((k) => where[k] >= 0),
    good = where.name >= 0 && (where.phone >= 0 || where.email >= 0)
  return {
    good,
    has,
    rows: good
      ? table.slice(1).map((r) =>
          Object.fromEntries(
            has.map((k) => {
              const own = r[where[k]] ?? ''
              return [k, k === 'name' && last >= 0 && last !== where.name ? `${own} ${r[last] ?? ''}`.trim() : own]
            }),
          ),
        )
      : [],
  }
}

const named: [Channel, RegExp][] = [
  ['whatsapp', /whats ?app|\bwa\b/i],
  ['call', /\bcalls?\b|phone/i],
  ['sms', /\bsms\b|text/i],
  ['email', /mail/i],
]
/** What the column says for one student: "yes" is everything that was ticked for the list, "WhatsApp only" is that one. Anything unclear is no yes. */
export function agreedTo(said: string, ticked: Channel[]): Channel[] {
  const x = said.trim()
  if (/^(?:n|no|nahi|nahin|false|0|नहीं)\b|\b(?:not|don'?t|do not|never)\b|नहीं/iu.test(x)) return []
  const only = named.filter(([, r]) => r.test(x)).map(([c]) => c)
  if (only.length) return ticked.filter((c) => only.includes(c))
  return /^(?:y|yes|true|1|ok|okay|agreed|haan?|हाँ|हां)[.! ]*$/iu.test(x) ? ticked : []
}
