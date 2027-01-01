import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** The guides of docs/ as plain pages, so that whoever has only the program has them too. Our own texts, in the few forms that they use. */
const guides = {
  LAUNCH: 'From here to the first real student',
  STAFF: 'The first shift',
  SETTINGS: 'Settings, letterbox and providers',
  OPERATIONS: 'Running the office',
  'DATA-FLOW': 'What goes where',
  'STUDENT-HELP': 'Help for students and families',
}
const safe = (x) => x.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const words = (x) =>
  safe(x)
    .split(/(`[^`]+`)/)
    .map((part) =>
      part.startsWith('`')
        ? `<code>${part.slice(1, -1)}</code>`
        : part
            .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
            // Another guide opens here. What stands elsewhere stays a word.
            .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, to) => {
              const other = /^([A-Z-]+)\.md$/.exec(to)?.[1]
              return other && guides[other] ? `<a href="${other}.html">${text}</a>` : text
            })
            .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
            .replace(/\*([^*]+)\*/g, '<i>$1</i>'),
    )
    .join('')
const cells = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((x) => words(x.trim()))
export function pageOf(text) {
  const lines = text.split('\n'),
    out = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i],
      take = (fits) => {
        const some = []
        while (i < lines.length && fits(lines[i])) some.push(lines[i++])
        i--
        return some
      }
    if (!line.trim()) continue
    if (line.startsWith('```')) {
      i++
      out.push(`<pre>${safe(take((x) => !x.startsWith('```')).join('\n'))}</pre>`)
      i++
    } else if (/^#{1,4} /.test(line)) {
      const n = line.indexOf(' ')
      out.push(`<h${n}>${words(line.slice(n + 1))}</h${n}>`)
    } else if (/^---+$/.test(line)) out.push('<hr />')
    else if (line.startsWith('|')) {
      const [head, , ...rows] = take((x) => x.startsWith('|')).map(cells)
      out.push(
        `<table>${head.some(Boolean) ? `<tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr>` : ''}${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`,
      )
    } else if (/^(?:- |\d+\. )/.test(line)) {
      const kind = line.startsWith('-') ? 'ul' : 'ol'
      out.push(
        `<${kind}>${take((x) => /^(?:- |\d+\. )/.test(x))
          .map((x) => `<li>${words(x.replace(/^(?:- |\d+\. )/, ''))}</li>`)
          .join('')}</${kind}>`,
      )
    } else out.push(`<p>${words(take((x) => x.trim() && !/^(?:[#|]|- |\d+\. |```|---)/.test(x)).join(' '))}</p>`)
  }
  return out.join('\n')
}
export function writeGuides(root, to) {
  mkdirSync(to, { recursive: true })
  const names = Object.entries(guides)
  for (const [name, title] of names)
    writeFileSync(
      join(to, `${name}.html`),
      `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; font-src 'self'" /><title>${title}</title><link rel="stylesheet" href="../start.css" /></head><body class="guide"><nav>${names.map(([n, t]) => `<a href="${n}.html"${n === name ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav><article>${pageOf(readFileSync(join(root, 'docs', `${name}.md`), 'utf8'))}</article></body></html>`,
    )
}
