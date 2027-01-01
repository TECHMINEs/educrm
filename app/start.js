/* The program's own pages: what this computer is, how it finds its office, and what to do when the office doesn't answer. */
const card = document.getElementById('card')
const el = (tag, props = {}, ...inside) => {
  const e = Object.assign(document.createElement(tag), props)
  e.append(...inside.filter((x) => x !== null && x !== false))
  return e
}
const put = (...x) => card.replaceChildren(...x.filter(Boolean))
const button = (text, onclick, main) => el('button', { textContent: text, onclick, className: main ? 'main' : '' })

function choose() {
  const big = (title, words, onclick) =>
    el('button', { className: 'choice', onclick }, el('b', { textContent: title }), el('span', { textContent: words }))
  put(
    el('h1', { textContent: 'What is this computer?' }),
    el('p', { textContent: 'You decide this once.' }),
    big('A desk', 'The office already runs on another computer in this building.', join),
    big(
      'The office computer',
      'It keeps the records and stays on during office hours. There is exactly one.',
      () => void app.host(),
    ),
    button('Bring an office back from its backup', back),
  )
}
/** After a broken computer: the newest copy, the key, and the same office stands here again. */
function back() {
  const files = { copy: '', key: '' },
    said = el('p', { className: 'problem', hidden: true }),
    go = button('Bring the office back', () => void work(), true),
    choice = (what, title, words) => {
      const line = el('span', { textContent: words })
      return el(
        'button',
        {
          className: 'choice',
          onclick: async () => {
            files[what] = (await app.pick(what)) || files[what]
            if (files[what]) line.textContent = files[what].split(/[\\/]/).at(-1)
            go.disabled = !files.copy || !files.key
          },
        },
        el('b', { textContent: title }),
        line,
      )
    },
    work = async () => {
      go.disabled = true
      said.hidden = true
      const r = await app.restore(files.copy, files.key)
      if (r.problem) {
        said.textContent = r.problem
        said.hidden = false
        go.disabled = false
        return
      }
      put(
        el('h1', { textContent: 'The office is back' }),
        el('p', {
          textContent:
            'A manager signs in as before. Nothing is sent until they have read the page Security and let messages go.',
        }),
        el('pre', { textContent: r.said }),
        el('p', {
          textContent:
            'The passwords of the providers are not in a backup. If you had a file settings.json, put it back into the folder of the records.',
        }),
        button('Open the office', () => void app.host(), true),
        button('Open the folder', () => void app.folder()),
      )
    }
  go.disabled = true
  put(
    el('h1', { textContent: 'Bring an office back' }),
    el('p', {
      textContent:
        'This computer becomes the office computer. If the old one still runs, take it off the network first.',
    }),
    choice('copy', 'The newest backup', 'A file named educrm-… .locked'),
    choice('key', 'The office key', 'The copy that you kept outside the old computer'),
    said,
    go,
    button('Back', choose),
  )
}
function join() {
  const field = el('input', { placeholder: '192.168.1.45:4443', required: true, id: 'address', autocomplete: 'off' }),
    said = el('p', { className: 'problem', hidden: true }),
    ask = el('button', { className: 'main', textContent: 'Find the office' }),
    form = el(
      'form',
      {},
      el('label', { htmlFor: 'address', textContent: 'Address of the office computer' }),
      field,
      said,
      ask,
    )
  form.onsubmit = async (e) => {
    e.preventDefault()
    ask.disabled = true
    said.hidden = true
    const r = await app.look(field.value)
    ask.disabled = false
    if (r.problem) {
      said.textContent = r.problem
      said.hidden = false
    } else compare(r)
  }
  put(
    el('h1', { textContent: 'Find the office' }),
    el('p', {
      textContent: 'The address stands on the office computer, in the menu Office under “This office computer”.',
    }),
    form,
    button('Back', choose),
  )
  field.focus()
}
function compare({ address, code }) {
  put(
    el('h1', { textContent: 'Is this your office?' }),
    el('p', {
      textContent:
        'Compare this security code with the one on the office computer. Only if both are the same is it really your office.',
    }),
    el('p', { className: 'code', textContent: code }),
    button('The codes are the same', () => void app.trust(address, code), true),
    button('They are different', join),
  )
}
function gone(s) {
  const mine = s.mode !== 'desk'
  put(
    el('h1', { textContent: mine ? 'The office has stopped' : 'The office doesn’t answer' }),
    el('p', {
      textContent: mine
        ? 'Nothing was changed. Start it again. If this comes back, show the lines below to whoever looks after this computer.'
        : 'Is the office computer on, and is this computer in the office network? If the office computer was set up anew, connect again and compare the code.',
    }),
    s.problem && mine ? el('pre', { textContent: s.problem }) : null,
    button('Try again', () => void app.open(), true),
    mine ? null : button('Connect to another office', () => void app.leave()),
  )
}
function about(s) {
  const row = (name, ...value) => el('div', {}, el('dt', { textContent: name }), el('dd', {}, ...value))
  if (s.mode === 'desk')
    return put(
      el('h1', { textContent: 'Connection' }),
      el('dl', {}, row('Office computer', s.address), row('Security code', s.code)),
      button('Back to the office', () => void app.open(), true),
      button('Connect to another office', () => void app.leave()),
    )
  const box = el('input', {
    type: 'checkbox',
    checked: s.login,
    id: 'login',
    onchange: (e) => void app.login(e.target.checked),
  })
  put(
    el('h1', { textContent: 'This office computer' }),
    el('p', {
      textContent:
        'On every other computer install EduCRM, choose “A desk” and type one of these addresses. If this computer asks whether EduCRM may accept connections, allow it: otherwise no desk can reach it.',
    }),
    el(
      'dl',
      {},
      row('Address', ...s.addresses.flatMap((a, i) => (i ? [el('br'), a] : [a]))),
      row('Security code', s.code),
    ),
    el(
      'p',
      { className: 'keep' },
      el('b', { textContent: 'Keep a copy of the office key outside this computer.' }),
      ' Without it, nobody can open the records or a backup, not even you.',
    ),
    el('label', { className: 'tick', htmlFor: 'login' }, box, 'Open EduCRM when this computer starts'),
    button('Back to the office', () => void app.open(), true),
    button('Show the office key', () => void app.key()),
    el(
      'details',
      {},
      el('summary', { textContent: 'For whoever connects WhatsApp, SMS, calls and email' }),
      el('p', { textContent: 'The letterbox needs these two. They are public: nobody can read a message with them.' }),
      el('dl', {}, row('OFFICE_KEY', s.letterbox[0] ?? ''), row('OFFICE_SIGN', s.letterbox[1] ?? '')),
      el('p', {
        textContent: 'The passwords of the providers stand in a file named settings.json in the folder of the records.',
      }),
      button('Read how', () => void app.guide('SETTINGS')),
      button('Open the folder', () => void app.folder()),
    ),
  )
}
async function draw() {
  const s = await app.state(),
    why = location.hash.slice(1)
  document.body.className = s.training ? 'training' : ''
  if (s.training) {
    document.getElementById('side').textContent = 'The training office'
    document.getElementById('sidewords').textContent = 'Every student is made up, and nothing is ever sent.'
  }
  if (why === 'gone') gone(s)
  else if (why === 'about' && s.mode) about(s)
  else if (why === 'starting' || s.mode)
    put(el('div', { className: 'wait', role: 'status' }, el('i'), 'Opening the office…'))
  else choose()
}
addEventListener('hashchange', draw)
void draw()
