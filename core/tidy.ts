/**
 * Names, cities and languages as people and other programs write them: "RIYA SHARMA", " new delhi ", "hindi".
 * They stand in greetings and decide who answers, so they are brought into one form. What isn't clear stays as it is.
 */
const spaces = (x: string) => x.replace(/\s+/g, ' ').trim()
/** Only words that are wholly small or wholly large. "McDonald", "S. Rao" and "रिया" stay. */
export const wellCased = (x: string) => {
  const t = spaces(x)
  return t === t.toLowerCase() || (t === t.toUpperCase() && /[A-Z]{3}/.test(t))
    ? t.toLowerCase().replace(/(?<![\p{L}\p{M}\d])[a-z]/gu, (c) => c.toUpperCase())
    : t
}
const cities: Record<string, string> = { gurugram: 'Gurgaon', bangalore: 'Bengaluru', bombay: 'Mumbai' }
export const cityOf = (x: string) => cities[spaces(x).toLowerCase()] ?? wellCased(x)
const spoken: Record<string, string> = {
  hin: 'Hindi',
  hi: 'Hindi',
  हिंदी: 'Hindi',
  हिन्दी: 'Hindi',
  hinglish: 'Hindi',
  eng: 'English',
  en: 'English',
  अंग्रेज़ी: 'English',
  अंग्रेजी: 'English',
}
export const languageOf = (x: string) => spoken[spaces(x).toLowerCase()] ?? wellCased(x)
const degrees: [RegExp, string][] = [
  [/bachelors? (?:of|in) business administration/i, 'BBA'],
  [/bachelors? (?:of|in) computer applications?/i, 'BCA'],
  [/bachelors? (?:of|in) commerce/i, 'BCom'],
  [/bachelors? (?:of|in) technology/i, 'BTech'],
  [/masters? (?:of|in) business administration/i, 'MBA'],
]
/** "Bachelor of Computer Applications" is a BCA. */
export const shortDegree = (x: string) => degrees.reduce((t, [long, short]) => t.replace(long, short), spaces(x))
/** The numbers of one cell: "98100 12345 / 98100 12346", and the ".0" that spreadsheets add. */
export const numbersIn = (cell: string) =>
  cell
    .split(/[/,;|\n]|\bor\b/i)
    .map((x) => x.trim().replace(/^(\d{10,13})\.0+$/, '$1'))
    .filter(Boolean)
