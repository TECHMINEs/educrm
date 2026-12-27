/**
 * What somebody really wrote in an email: without the thread that their program repeats below or above it, the line under it, and the lawyer's paragraph.
 * Otherwise our own questions would come back as theirs. When nothing is left, everything stays: rather too much than a lost message.
 */
const attribution = [
  // Gmail and Apple Mail break this line where it gets long.
  /^(?:On|Am|Le) [^\n]{6,200}(?:\n[^\n]{0,200}){0,2}?(?:wrote|schrieb|a écrit) ?:[ \t]*$/gim,
  /^[^\n]{6,200}(?:\n[^\n]{0,120})?ने (?:यह )?लिखा ?:?[ \t]*$/gm,
]
const cuts = [
  /^-{2,} ?Original Message ?-{2,}/im,
  /^_{10,}\s*\n+(?:From|प्रेषक): /im,
  /^\*?(?:From|प्रेषक):\*? [^\n]+\n\*?(?:Sent|Date|To|भेजा गया|दिनांक):/im,
]
const below = [
  /^-- ?$/m,
  /^(?:Sent from (?:my )?[^\n]{2,40}|Get Outlook for [^\n]{2,30}|Sent (?:via|with) [^\n]{2,40})$/im,
  /^[^\n]{0,60}(?:this|the) (?:e-?mail|message)[^\n]{0,120}\b(?:confidential|intended (?:only |solely )?for|privileged)\b/im,
]
export function ownWords(text: string): string {
  const all = text.slice(0, 20_000).replace(/\r\n?/g, '\n').trim()
  // Who forwards something wants it to be read.
  const forwarded = /^-{3,} ?Forwarded message/im.test(all)
  let t = all
  if (!forwarded) {
    for (const x of attribution) t = t.replace(x, '')
    for (const x of cuts) t = cut(t, x)
    t = t.replace(/^[ \t]*>.*$/gm, '')
  }
  for (const x of below) t = cut(t, x)
  return t.replace(/\n{3,}/g, '\n\n').trim() || all
}
/** Up to that place. If it stands at the very beginning, it cuts nothing. */
const cut = (t: string, x: RegExp) => {
  const at = t.search(x)
  return at > 0 && t.slice(0, at).trim() ? t.slice(0, at) : t
}
