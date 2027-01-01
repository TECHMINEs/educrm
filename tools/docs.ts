/** Do the documents still speak of this program? Links that lead somewhere, commands that exist, and buttons that are really called so: npm run docs */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

let wrong = 0
const say = (file: string, what: string) => {
  wrong++
  console.log('✖', `${file}: ${what}`)
}
const files = [
    'README.md',
    'CHANGELOG.md',
    ...readdirSync('docs')
      .filter((f) => f.endsWith('.md'))
      .map((f) => `docs/${f}`),
  ],
  scripts = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).scripts as object),
  all = (folder: string): string[] =>
    readdirSync(folder).flatMap((f) => {
      const p = join(folder, f)
      return statSync(p).isDirectory() ? all(p) : /\.(?:tsx?|html)$/.test(f) ? [readFileSync(p, 'utf8')] : []
    }),
  // As it stands on the screen: without the line breaks of the source.
  screens = [...all('web/src'), ...all('letterbox/page'), ...all('core')].join('\n').replace(/\s+/g, ' ')
/** The guides for people who are no programmers. What is bold in them is a word on a screen. */
const guides = ['docs/STAFF.md', 'docs/STUDENT-HELP.md']
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  for (const [, to] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(?:https?:|mailto:|#)/.test(to!)) continue
    if (!existsSync(resolve(dirname(file), decodeURIComponent(to!.split('#')[0]!))))
      say(file, `the link ${to} leads nowhere`)
  }
  for (const [, name] of text.matchAll(/npm run ([a-z:-]+)/g))
    if (!scripts.includes(name!)) say(file, `there is no command npm run ${name}`)
  if (guides.includes(file))
    for (const [, words] of text.matchAll(/\*\*([^*\n]+)\*\*/g))
      if (!screens.includes(words!)) say(file, `no screen says “${words}”`)
}
console.log(wrong ? `${wrong} to correct` : `✔ ${files.length} documents fit the program`)
process.exitCode = wrong ? 1 : 0
