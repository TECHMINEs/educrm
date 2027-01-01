import { Hono } from 'hono'
import { Refused, canAnswer, type Office, type Visitor } from './office.ts'
import { askedByMany, byItself, needs } from './work.ts'
import * as manage from './manage.ts'
import { cancelLeave, planLeave } from './leave.ts'
import {
  markOfOffer,
  mayShare,
  moveApplication,
  offers,
  pipeline,
  planApplication,
  removeOffer,
  saveOffer,
  setStep,
  stopSharing,
  wish,
} from './offers.ts'
import { passOn } from './passon.ts'
import * as law from './law.ts'
import { gateway } from './gateway.ts'
import { standingOf } from './standing.ts'
import { wins } from './wins.ts'
import { dayInWords } from './quiet.ts'
import { practiceMoment } from './practice-day.ts'
import { fromB64 } from './crypto.ts'
import { specimen, specimenVoice } from './specimen.ts'
import { attacks, runAttack } from './attacks.ts'
import { weekOf } from './week.ts'
import { rescueOf } from './rescue.ts'
import { closedReasons, stages, channelNames, type Channel, type Envelope } from './types.ts'

/** What the server knows about a request from outside HTTP. It never trusts a forwarded address. */
export type Env = { address: string; session?: string; setSession: (token: string | null) => void; ranges?: string[] }
type Vars = { visitor: Visitor; body: any }

/** A field that poses as one of the language's own functions is left out. */
const plain = (key: string, value: unknown) =>
  ['toString', 'valueOf', 'toJSON', '__proto__', 'constructor'].includes(key) ? undefined : value

export function makeApp(o: Office) {
  const app = new Hono<{ Bindings: Env; Variables: Vars }>()
  app.onError((error, c) => {
    if (error instanceof Refused) return c.json({ code: error.code, message: error.message }, error.status)
    console.error(error)
    return c.json({ code: 'broken', message: 'Something went wrong here. Nothing was changed.' }, 500)
  })
  app.notFound((c) => c.json({ code: 'nothing', message: 'Nothing is here.' }, 404))
  app.use('*', async (c, next) => {
    await next()
    c.header('Cache-Control', 'no-store')
  })

  /** The only questions an unknown computer may ask. The answers name nobody. */
  app.get('/api/hello', (c) =>
    c.json({
      inside: o.onOfficeNetwork(c.env.address),
      college: o.settings.college,
      ...(o.db.get('SELECT 1 FROM people LIMIT 1') ? {} : { fresh: true, ranges: c.env.ranges ?? [] }),
    }),
  )
  /** The same care as behind the gate: what isn't proper is refused, and never breaks anything. */
  const bodyOf = async (c: { req: { text: () => Promise<string> } }) => {
    try {
      const b = JSON.parse(await c.req.text(), plain)
      if (b && typeof b === 'object') return b
    } catch {
      /* said below */
    }
    throw new Refused(400, 'body', 'This request could not be read.')
  }
  /** Works once, before anybody is known, and only together with the code that stands in the server's own window. */
  app.post('/api/setup', async (c) => {
    const b = await bodyOf(c)
    if (!o.onOfficeNetwork(c.env.address)) throw new Refused(403, 'network', 'Do this on the server itself.')
    if (o.db.get('SELECT 1 FROM people LIMIT 1')) throw new Refused(403, 'done', 'This office is set up already.')
    const d = o.register(c.env.address, String(b.code ?? ''), String(b.publicKey ?? ''), String(b.proof ?? ''), () =>
      o.setUp(c.env.address, b),
    )
    return c.json(d)
  })
  app.post('/api/register', async (c) => {
    const b = await bodyOf(c)
    return c.json(o.register(c.env.address, String(b.code ?? ''), String(b.publicKey ?? ''), String(b.proof ?? '')))
  })

  const gate = (needPerson: boolean) => async (c: any, next: () => Promise<void>) => {
    const body = c.req.method === 'GET' ? '' : await c.req.text(),
      url = new URL(c.req.url)
    const h = (name: string) => c.req.header(name)
    c.set(
      'visitor',
      o.enter(
        {
          address: c.env.address,
          method: c.req.method,
          path: url.pathname + url.search,
          body,
          device: h('x-device'),
          time: h('x-time'),
          once: h('x-once'),
          signature: h('x-signature'),
          session: c.env.session,
        },
        needPerson,
      ),
    )
    try {
      c.set('body', body ? JSON.parse(body, plain) : {})
    } catch {
      throw new Refused(400, 'body', 'This request could not be read.')
    }
    await next()
  }
  app.get('/api/people', gate(false), (c) =>
    c.json({
      people: manage.everyone(o).map((p) => ({ id: p.id, name: p.name, role: p.role, team: p.team })),
      practice: o.settings.practice,
      college: o.settings.college,
    }),
  )
  app.post('/api/login', gate(false), (c) => {
    const b = c.get('body')
    c.env.setSession(o.signIn(c.get('visitor'), Number(b.person), String(b.password ?? '')))
    return c.json({ ok: true })
  })

  app.use('/api/*', gate(true))
  const num = (value: unknown) => {
    const n = Number(value)
    if (!Number.isInteger(n) || n < 1) throw new Refused(404, 'nothing', 'Nothing is here.')
    return n
  }

  app.get('/api/me', (c) => {
    const v = c.get('visitor')
    return c.json({
      person: v.person,
      team: v.person.team_id ? o.db.get('SELECT name FROM teams WHERE id = ?', v.person.team_id)?.name : null,
      device: o.db.get('SELECT name FROM devices WHERE id = ?', v.deviceId)?.name,
      college: o.settings.college,
      contact: o.settings.privacy,
      courses: o.settings.courses.map((x) => x.name),
      stages,
      closedReasons,
      channelNames,
      practice: o.settings.practice,
      outside: o.settings.outside,
      universities: o.settings.universities,
      lock: o.settings.sessionIdle,
      smsTexts: o.settings.smsTexts?.map((t) => t.text) ?? null,
    })
  })
  /** Copying, printing and the screenshot key are switched off on the page. A try is worth knowing about, once a minute. */
  app.post('/api/tried', (c) => {
    const what = ({ copy: 'copy text', print: 'print', screenshot: 'take a screenshot' } as Record<string, string>)[
      String(c.get('body').what)
    ]
    if (what) o.tried(c.get('visitor'), what)
    return c.json({ ok: true })
  })
  app.post('/api/password', (c) => {
    o.changePassword(c.get('visitor'), String(c.get('body').old ?? ''), String(c.get('body').password ?? ''))
    return c.json({ ok: true })
  })
  app.post('/api/logout', (c) => {
    o.signOut(c.get('visitor'))
    c.env.setSession(null)
    return c.json({ ok: true })
  })
  /** Small and asked often: has anything changed, and which code belongs on this screen? */
  app.get('/api/pulse', (c) => {
    const v = c.get('visitor'),
      scope = o.scope(v.person)
    const waiting = o.db.get(
      `SELECT count(*) AS n FROM students s WHERE ${scope.where} AND s.waiting_since IS NOT NULL AND ${canAnswer}`,
      ...scope.values,
    )!.n
    // Only news about this person's own students, so that a busy office doesn't make every screen ask again.
    const last =
      v.person.role === 'manager'
        ? o.db.get('SELECT max(id) AS id FROM events')!.id
        : o.db.get(
            `SELECT max(e.id) AS id FROM students s CROSS JOIN events e ON e.student_id = s.id WHERE ${scope.where}`,
            ...scope.values,
          )!.id
    return c.json({
      waiting,
      mark: `${last}.${waiting}.${o.changesFor(v.person.id)}`,
      ringing: o.ringing(v),
      due: o.dueNow(v),
      code: o.screenCode(v),
    })
  })
  app.get('/api/queue', (c) => c.json(manage.queue(o, c.get('visitor'))))
  app.get('/api/board', (c) => c.json(manage.board(o, c.get('visitor'))))
  app.get('/api/deadline', (c) =>
    c.json(rescueOf(o, c.get('visitor'), c.req.query('open') === '1', Number(c.req.query('page')))),
  )
  app.get('/api/week', (c) =>
    c.json(weekOf(o, c.get('visitor'), Number(c.req.query('away')), c.req.query('every') !== '0')),
  )
  app.get('/api/students', (c) =>
    c.json(
      manage.search(o, c.get('visitor'), {
        text: c.req.query('text'),
        stage: c.req.query('stage'),
        owner: c.req.query('owner'),
        course: c.req.query('course'),
        only: c.req.query('only'),
        page: Number(c.req.query('page') ?? 0) || 0,
      }),
    ),
  )
  app.post('/api/students', (c) => {
    const v = c.get('visitor'),
      b = c.get('body')
    const e: Envelope = {
      channel: 'walkin',
      kind: 'visit',
      from: { phone: b.phone ? String(b.phone) : undefined, email: b.email ? String(b.email) : undefined },
      text: String(b.note ?? ''),
      about: {
        name: String(b.name ?? ''),
        course: String(b.course ?? ''),
        city: String(b.city ?? ''),
        language: String(b.language ?? 'English'),
        // Not asked is not the same as an adult.
        ...(typeof b.under18 === 'boolean' ? { under18: b.under18 } : {}),
        parentPhone: b.parentPhone ? String(b.parentPhone) : undefined,
        allowed: Array.isArray(b.allowed) ? b.allowed : [],
        source: 'Walk-in',
      },
    }
    if (!e.about!.name!.trim()) throw new Refused(400, 'name', "Write the student's name.")
    const r = o.receive(e)
    o.log.write(
      o.now(),
      { personId: v.person.id, deviceId: v.deviceId, address: v.address },
      'entered walk-in',
      '',
      r.studentId,
    )
    const s = o.db.get('SELECT ref, owner_id, given_why FROM students WHERE id = ?', r.studentId)!
    // The person at the desk may not be allowed to open this student. They learn only where to send them.
    return c.json({
      ref: s.ref,
      id: r.studentId,
      created: r.created,
      owner: s.owner_id ? o.person(s.owner_id)?.name : null,
      why: s.given_why,
      mine: s.owner_id === v.person.id,
    })
  })
  app.get('/api/students/:id', (c) =>
    c.json(o.open(c.get('visitor'), num(c.req.param('id')), String(c.req.query('view') ?? ''))),
  )
  app.get('/api/students/:id/earlier/:event', (c) =>
    c.json(o.earlier(c.get('visitor'), num(c.req.param('id')), num(c.req.param('event')))),
  )
  const act = (path: string, work: (v: Visitor, id: number, b: any) => unknown) =>
    app.post(`/api/students/:id/${path}`, (c) =>
      c.json((work(c.get('visitor'), num(c.req.param('id')), c.get('body')) as object) ?? { ok: true }),
    )
  const ids = (x: unknown) => (Array.isArray(x) ? x.map(Number).filter(Number.isSafeInteger).slice(0, 200) : [])
  act('send', (v, id, b) =>
    o.send(v, id, b.channel as Channel, String(b.text ?? ''), b.to === 'parent' ? 'parent' : 'student', {
      sheet: Number(b.sheet) || undefined,
      // Seven seconds to change one's mind, or until a time within the next week.
      covers: Array.isArray(b.covers) ? b.covers.map(Number).filter(Number.isSafeInteger) : undefined,
      choice: b.choice ? { yes: ids(b.choice.yes), no: ids(b.choice.no) } : undefined,
      took: Array.isArray(b.took)
        ? b.took.slice(0, 12).map((t: any) => ({ topic: String(t?.topic), mark: String(t?.mark) }))
        : undefined,
      estimate: b.estimate
        ? {
            course: String(b.estimate.course),
            room: b.estimate.room === true,
            total: Number(b.estimate.total),
            other: b.estimate.other ? String(b.estimate.other) : undefined,
          }
        : undefined,
      hold: Math.max(7000, Math.min(7 * 24 * 36e5, (Number(b.at) || 0) - o.now())),
    }),
  )
  act('takeback', (v, id, b) => o.takeBack(v, id, num(b.event)))
  act('call', (v, id, b) => o.call(v, id, Boolean(b.video)))
  act('pickup', (v, id, b) => o.pickup(v, id, num(b.event)))
  act('recording', (v, id, b) => o.attachRecording(v, id, num(b.event), String(b.data ?? ''), Number(b.seconds) || 0))
  act('endcall', (v, id, b) =>
    o.endCall(
      v,
      id,
      num(b.event),
      String(b.outcome),
      String(b.note ?? ''),
      Number(b.seconds) || 0,
      Array.isArray(b.covers) ? b.covers.map(Number).filter(Number.isSafeInteger) : undefined,
      typeof b.recordingConsent === 'string' ? b.recordingConsent : undefined,
    ),
  )
  act('greet', (v, id, b) => {
    const r = o.room(v, id, num(b.event))
    r.say?.(b.note)
    return { ok: true }
  })
  app.get('/api/students/:id/greet/:event', (c) => {
    const r = o.room(c.get('visitor'), num(c.req.param('id')), num(c.req.param('event')))
    return c.json({ notes: r.notes.slice(Number(c.req.query('from')) || 0) })
  })
  app.get('/api/students/:id/photos/:photo', (c) =>
    c.json(o.photo(c.get('visitor'), num(c.req.param('id')), num(c.req.param('photo')))),
  )
  act('paper', (v, id, b) =>
    o.paper(
      v,
      id,
      String(b.kind),
      Number(b.photo) || null,
      b.done !== false,
      b.seen === undefined ? undefined : Number(b.seen) || null,
    ),
  )
  act('again', (v, id, b) => o.paperAgain(v, id, String(b.kind), String(b.reason), Number(b.photo) || null))
  act('covers', (v, id, b) => {
    o.student(v, id)
    return { covers: o.covers(id, String(b.text ?? '').slice(0, 4000)) }
  })
  act('settled', (v, id, b) => o.settleQuestion(v, id, num(b.question)))
  act('unsettled', (v, id, b) => o.unsettleQuestion(v, id, num(b.question)))
  act('propose', (v, id, b) => o.propose(v, id, Number(b.event) || 0, num(b.at)))
  act('wish', (v, id, b) => ({ id: wish(o, v, id, num(b.offer)) }))
  act('application', (v, id, b) => {
    const a = num(b.id)
    if (b.do === 'move') moveApplication(o, v, id, a, String(b.to), String(b.reason ?? ''))
    else if (b.do === 'step') setStep(o, v, id, a, String(b.step), String(b.state))
    else if (b.do === 'share')
      mayShare(o, v, id, a, {
        what: Array.isArray(b.what) ? b.what.map(String) : [],
        how: String(b.how),
        until: String(b.until ?? ''),
      })
    else if (b.do === 'stop') stopSharing(o, v, id, a)
    else if (b.do === 'plan') planApplication(o, v, id, a, String(b.step ?? ''), String(b.day ?? ''))
    else throw new Refused(400, 'application', 'This is not possible with an application.')
  })
  act('met', (v, id) => o.met(v, id))
  act('arrived', (v, id, b) => o.nowKnown(v, id, num(b.event), b.arrived === true))
  act('note', (v, id, b) => o.note(v, id, String(b.text ?? '')))
  act('edit', (v, id, b) =>
    o.edit(v, id, {
      ...(typeof b.name === 'string' ? { name: b.name } : {}),
      ...(typeof b.course === 'string' ? { course: b.course } : {}),
      ...(typeof b.city === 'string' ? { city: b.city } : {}),
      ...(typeof b.language === 'string' ? { language: b.language } : {}),
      ...(typeof b.under18 === 'boolean' ? { under18: b.under18 } : {}),
      ...(b.parentPhone ? { parentPhone: String(b.parentPhone) } : {}),
    }),
  )
  act('stage', (v, id, b) => o.move(v, id, String(b.stage), b.reason && String(b.reason)))
  act('next', (v, id, b) =>
    o.next(v, id, String(b.step ?? ''), Number(b.at) || null, b.kind === 'call' || b.kind === 'visit' ? b.kind : null),
  )
  act('notyet', (v, id) => o.notYet(v, id))
  act('plan', (v, id, b) =>
    o.settlePlan(
      v,
      id,
      Number(b.event) || 0,
      Boolean(b.take),
      b.agreed === 'reply' || b.agreed === 'call' ? { how: b.agreed, at: Number(b.at) || undefined } : undefined,
    ),
  )
  act('contact', (v, id, b) => o.saveFound(v, id, num(b.found), b.whose === 'parent' ? 'parent' : 'student'))
  act('check', (v, id, b) => o.checkContact(v, id, num(b.contact), Boolean(b.theirs)))
  act('age', (v, id) => o.askAge(v, id))
  act('parent', (v, id, b) => (b.number ? o.askForParent(v, id) : o.askParent(v, id)))
  act('join', (v, id, b) => (b.trial ? o.joinPreview(v, id, num(b.other)) : o.merge(v, id, num(b.other))))
  act('compare', (v, id, b) => o.compareContact(v, id, num(b.contact), String(b.value ?? '')))
  act('newcontact', (v, id, b) =>
    o.newContact(v, id, {
      kind: b.kind === 'email' ? 'email' : 'phone',
      value: String(b.value ?? ''),
      whose: b.whose === 'parent' ? 'parent' : 'student',
      instead: Number(b.instead) || undefined,
    }),
  )
  act('permit', (v, id, b) => o.permit(v, id, b.channel as Channel, b.how))
  act('parentcheck', (v, id, b) => o.checkParent(v, id, String(b.how)))
  act('movemessage', (v, id, b) => o.moveMessage(v, id, num(b.event), num(b.to)))
  act('privacy', (v, id, b) => law.askPrivacy(o, v, id, String(b.kind)))
  act('assign', (v, id, b) => {
    o.needs(v, 'lead', 'manager')
    o.student(v, id)
    const p = o.person(num(b.person))
    if (!p || p.role !== 'counsellor' || (v.person.role === 'lead' && p.team_id !== v.person.team_id))
      throw new Refused(403, 'team', 'Choose a counsellor of your team.')
    o.assign(id, p.id, `moved by ${v.person.name}`, o.now(), v)
  })
  const only =
    (...roles: ('lead' | 'manager')[]) =>
    async (c: any, next: () => Promise<void>) => {
      o.needs(c.get('visitor'), ...roles)
      await next()
    }
  app.get('/api/offers', (c) => c.json(o.settings.universities ? offers(o).map((x) => ({ ...x, mark: markOfOffer(o, x.id) })) : []))
  app.post('/api/offers', only('manager'), (c) => c.json({ id: saveOffer(o, c.get('visitor'), c.get('body')) }))
  app.post('/api/offers/:id/remove', only('manager'), (c) => {
    removeOffer(o, c.get('visitor'), num(c.req.param('id')))
    return c.json({ ok: true })
  })
  app.get('/api/applications', (c) =>
    c.json(pipeline(o, c.get('visitor'), String(c.req.query('university') ?? '').slice(0, 80))),
  )
  app.get('/api/team', only('lead', 'manager'), (c) => c.json(manage.team(o, c.get('visitor'))))
  app.post('/api/many', only('lead', 'manager'), (c) => {
    const b = c.get('body')
    return c.json(
      o.writeToMany(
        c.get('visitor'),
        {
          stage: String(b.stage),
          course: b.course ? String(b.course) : undefined,
          missing: Boolean(b.missing),
          channel: b.channel,
          text: String(b.text ?? ''),
          // On a screen, nobody sends to many without having seen who gets it.
          approved: b.trial !== false ? undefined : String(b.approved ?? ''),
        },
        b.trial !== false,
      ),
    )
  })
  app.post('/api/team/:id/present', only('lead', 'manager'), (c) => {
    manage.setPresent(o, c.get('visitor'), num(c.req.param('id')), Boolean(c.get('body').present))
    return c.json({ ok: true })
  })
  app.get('/api/team/:id/share', only('lead', 'manager'), (c) => {
    const id = num(c.req.param('id'))
    return c.json(
      c.req.query('review') === '1'
        ? manage.sharePlan(o, c.get('visitor'), id)
        : manage.planShare(o, c.get('visitor'), id),
    )
  })
  app.post('/api/team/:id/share', only('lead', 'manager'), (c) => {
    const expected = c.get('body')?.expected
    return c.json(
      manage.shareOut(
        o,
        c.get('visitor'),
        num(c.req.param('id')),
        typeof expected === 'string' && expected ? expected : undefined,
      ),
    )
  })
  app.post('/api/passon', only('lead', 'manager'), (c) =>
    c.json({ moved: passOn(o, { v: c.get('visitor'), mark: String(c.get('body').mark ?? '') }) }),
  )
  app.post('/api/leave', only('lead', 'manager'), (c) => {
    const b = c.get('body')
    return c.json(
      planLeave(
        o,
        c.get('visitor'),
        { person: num(b.person), from: String(b.from ?? ''), to: String(b.to ?? ''), part: String(b.part ?? '') },
        b.trial === true,
      ),
    )
  })
  app.post('/api/leave/:id/cancel', only('lead', 'manager'), (c) => {
    cancelLeave(o, c.get('visitor'), num(c.req.param('id')))
    return c.json({ ok: true })
  })
  app.get('/api/floor', only('lead', 'manager'), (c) => {
    if (o.settings.practice && c.req.query('since')) practiceMoment(o)
    return c.json(manage.floor(o, c.get('visitor'), Number(c.req.query('since')) || 0))
  })
  app.post('/api/list', only('manager'), (c) => {
    const b = c.get('body')
    return c.json(
      o.bringIn(
        c.get('visitor'),
        String(b.list ?? ''),
        Array.isArray(b.allowed) ? b.allowed : [],
        Array.isArray(b.rows) ? b.rows : [],
        b.trial === true,
      ),
    )
  })
  app.get('/api/files', only('manager'), (c) => c.json(o.sheets()))
  app.post('/api/files', only('manager'), (c) => {
    const b = c.get('body')
    let data: Uint8Array
    try {
      data = fromB64(String(b.data ?? ''))
    } catch {
      throw new Refused(400, 'file', 'This file could not be read.')
    }
    o.addSheet(c.get('visitor'), String(b.name ?? ''), data)
    return c.json({ ok: true })
  })
  app.post('/api/files/:id/remove', only('manager'), (c) => {
    o.removeSheet(c.get('visitor'), num(c.req.param('id')))
    return c.json({ ok: true })
  })
  app.get('/api/settings', only('manager'), (c) =>
    c.json({
      college: o.settings.college,
      network: o.settings.network,
      courses: o.settings.courses,
      lastDate: o.settings.lastDate,
      room: o.settings.room,
      feeYear: o.settings.feeYear,
      feesUntil: o.settings.feesUntil,
      cutoffs: o.settings.cutoffs ?? [],
      callMinutes: o.settings.callMinutes,
      ownNumbers: o.settings.ownNumbers,
      answers: o.answers(),
      answersChecked: o.settings.answersChecked,
      hours: o.settings.hours,
      closed: o.settings.closed,
      smsTexts: o.settings.smsTexts,
      privacy: o.settings.privacy,
      helpers: o.settings.helpers,
      firstAnswer: o.settings.firstAnswer,
      universities: o.settings.universities,
      address: c.get('visitor').address,
    }),
  )
  app.post('/api/settings', only('manager'), (c) => {
    return c.json(o.set(c.get('visitor'), c.get('body')))
  })
  app.get('/api/staff', only('manager'), (c) => c.json(manage.staff(o)))
  app.post('/api/staff', only('manager'), (c) => c.json(manage.savePerson(o, c.get('visitor'), c.get('body'))))
  app.post('/api/staff/:id/remove', only('manager'), (c) =>
    c.json(manage.removePerson(o, c.get('visitor'), num(c.req.param('id')))),
  )
  app.post('/api/teams', only('manager'), (c) => {
    manage.addTeam(o, c.get('visitor'), String(c.get('body').name ?? ''))
    return c.json({ ok: true })
  })
  app.get('/api/results', only('lead', 'manager'), (c) =>
    c.json(
      manage.results(o, c.get('visitor'), {
        days: Number(c.req.query('days')) || undefined,
        course: c.req.query('course'),
      }),
    ),
  )
  app.get('/api/day', only('lead', 'manager'), (c) =>
    c.json(dayInWords(o, c.get('visitor'), Math.max(0, Math.min(30, Number(c.req.query('back')) || 0)))),
  )
  app.get('/api/wins', only('lead', 'manager'), (c) => c.json(wins(o, c.get('visitor'))))
  app.get('/api/gateway', only('manager'), (c) => c.json(gateway(o)))
  app.get('/api/byitself', only('manager'), (c) => c.json(byItself(o)))
  app.get('/api/needs', (c) => c.json({ needs: needs(o, c.get('visitor')), asked: askedByMany(o, c.get('visitor')) }))
  app.get('/api/security', only('manager'), (c) => c.json(manage.security(o)))
  app.post('/api/resume', only('manager'), (c) => {
    if (c.get('body').checked !== true)
      throw new Refused(400, 'checked', 'First enter every STOP and every deletion since the backup again.')
    o.resume(c.get('visitor'))
    return c.json({ ok: true })
  })
  app.post('/api/devices/code', only('manager'), (c) => {
    const v = c.get('visitor'),
      name = String(c.get('body').name ?? '')
        .trim()
        .slice(0, 40)
    if (!name) throw new Refused(400, 'name', 'Give this computer a name.')
    return c.json({ code: o.makeDeviceCode(name, { personId: v.person.id, deviceId: v.deviceId, address: v.address }) })
  })
  app.post('/api/devices/:id/block', only('manager'), (c) => {
    manage.blockDevice(o, c.get('visitor'), num(c.req.param('id')), Boolean(c.get('body').blocked))
    return c.json({ ok: true })
  })
  app.get('/api/log', only('manager'), (c) =>
    c.json({
      entries: manage.readLog(o, {
        action: c.req.query('action'),
        person: Number(c.req.query('person')) || undefined,
        student: c.req.query('student'),
        before: Number(c.req.query('before')) || undefined,
      }),
    }),
  )
  app.post('/api/trace', only('manager'), (c) =>
    c.json(manage.trace(o, c.get('visitor'), String(c.get('body').code ?? ''))),
  )
  app.get('/api/privacy', only('manager'), (c) => c.json(law.privacy(o, c.get('visitor'))))
  app.post('/api/privacy/:id/done', only('manager'), (c) => {
    law.finishPrivacy(o, c.get('visitor'), num(c.req.param('id')), String(c.get('body').outcome ?? ''))
    return c.json({ ok: true })
  })
  const span = (b: any) => {
    const from = Number(b.from),
      to = Number(b.to)
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from <= 0 || to <= from)
      throw new Refused(400, 'time', 'Choose from when to when.')
    return { from, to }
  }
  app.post('/api/breach', only('manager'), (c) => {
    const b = c.get('body')
    return c.json(
      law.breach(o, c.get('visitor'), {
        person: Number(b.person) || undefined,
        device: Number(b.device) || undefined,
        ...span(b),
        known: Number(b.known) || undefined,
        other: b.other === true,
      }),
    )
  })
  app.post('/api/breach/tell', only('manager'), (c) => {
    const b = c.get('body')
    return c.json(
      law.tellAffected(
        o,
        c.get('visitor'),
        {
          person: Number(b.person) || undefined,
          device: Number(b.device) || undefined,
          ...span(b),
          incident: Number(b.incident) || undefined,
          what: String(b.what ?? ''),
          means: String(b.means ?? ''),
          done: String(b.done ?? ''),
        },
        b.trial !== false,
      ),
    )
  })
  app.post('/api/privacy/old', only('manager'), (c) => c.json(law.eraseOld(o, c.get('visitor'))))
  // The simulated attacks write into the log and make up a student. They belong to training, and a real office doesn't know them.
  const inTraining = async (_: unknown, next: () => Promise<void>) => {
    if (!o.settings.practice) throw new Refused(404, 'nothing', 'Nothing is here.')
    await next()
  }
  app.get('/api/attacks', only('manager'), inTraining, (c) => c.json({ attacks }))
  app.post('/api/attacks/:id', only('manager'), inTraining, async (c) => {
    if (!attacks.some((a) => a.id === c.req.param('id')))
      throw new Refused(404, 'attack', 'This attack does not exist.')
    return c.json(
      await runAttack(
        o,
        c.get('visitor'),
        c.req.param('id'),
        c.get('body').captured ?? null,
        c.env.session ?? '',
        (r, env) => app.fetch(r, env),
      ),
    )
  })

  /** Practice only: plays the student. Off in a real office, and then these addresses do not exist. */
  if (o.settings.practice) {
    app.post('/api/practice', (c) => {
      const b = c.get('body'),
        channel = b.channel as Channel
      let from: Envelope['from'] = {
        phone: b.phone || undefined,
        email: b.email || undefined,
        chat: b.chat || undefined,
      }
      if (b.student) {
        const kind = channel === 'email' ? 'email' : channel === 'webchat' ? 'chat' : 'phone'
        let value = o.practiceContact(num(b.student), kind, b.parent ? 'parent' : 'student')
        // The made-up student gave the counsellor this address earlier, so to speak.
        const given = b[kind] && String(b[kind])
        if (!value && given && !b.parent && o.addContact(num(b.student), kind, given, 'student', o.now(), true, true))
          value = given
        if (!value) throw new Refused(400, 'contact', 'This student has no such contact.')
        from = kind === 'email' ? { email: value } : kind === 'chat' ? { chat: value } : { phone: value }
      }
      const kind =
        channel === 'call'
          ? 'call'
          : channel === 'video'
            ? 'video'
            : channel === 'walkin'
              ? 'visit'
              : b.form
                ? 'form'
                : 'message'
      const r = o.receive({
        channel,
        kind,
        from,
        photos: b.specimen ? [{ type: '', data: fromB64(b.specimen === 'voice' ? specimenVoice : specimen) }] : [],
        text: String(b.text ?? ''),
        about: b.about ?? {},
        providerId: b.providerId || undefined,
      })
      const s = o.db.get('SELECT owner_id, given_why FROM students WHERE id = ?', r.studentId)!
      return c.json({
        ...r,
        ownerId: s.owner_id,
        owner: s.owner_id ? o.person(s.owner_id)?.name : null,
        why: s.given_why,
      })
    })
    app.get('/api/practice/:id', (c) =>
      c.json({
        standing: standingOf(o, num(c.req.param('id'))),
        messages: o.db
          .all(
            "SELECT * FROM events WHERE student_id = ? AND direction IN ('in','out') AND status NOT IN ('held','stopped') ORDER BY at, id",
            num(c.req.param('id')),
          )
          .slice(-30)
          .map((e) => ({
            id: e.id,
            at: e.at,
            channel: e.channel,
            kind: e.kind,
            mine: e.direction === 'in',
            parent: Boolean(JSON.parse(e.extra).parent),
            sheet: JSON.parse(e.extra).sheet?.name ?? '',
            photo:
              (o.db.get('SELECT type FROM files WHERE event_id = ?', e.id)?.type as string | undefined)?.split(
                '/',
              )[0] ?? '',
            text: o.keys.unlock(e.body_enc, `event:${e.student_id}`),
          })),
      }),
    )
  }
  return app
}
