import { useEffect, useState } from 'react'
import type { Me } from './app.tsx'
import { post } from './door.ts'
import { Dialog, count, refresh, some, tell } from './bits.tsx'

type Trial = { to: number; left: { why: string; n: number }[]; cost: number; approved?: string }
const start: Record<string, string> = {
  Documents: 'Hi {name}, we still need some papers for your {course} application. Please send clear photos here.',
  Offer: 'Hi {name}, your offer for {course} is waiting. Do you have any question before you decide?',
}
/** Says who gets it, who doesn't and why, and the price, before a single message goes out. */
export function Many({ me, close }: { me: Me; close: () => void }) {
  const [f, set] = useState({
      stage: 'Documents',
      course: '',
      missing: true,
      channel: 'whatsapp',
      text: start.Documents!,
    }),
    [customDraft, setCustomDraft] = useState<string>(start.Documents!),
    [trial, setTrial] = useState<Trial | null>(null),
    [checking, setChecking] = useState(true),
    [trialError, setTrialError] = useState(''),
    [busy, setBusy] = useState(false),
    [again, setAgain] = useState(0),
    put = (x: Partial<typeof f>) => set((o) => ({ ...o, ...x }))
  useEffect(() => {
    let on = true
    // Immediately invalidate the previous audience preview so Send never stays enabled for an outdated cohort.
    setTrial(null)
    setTrialError('')
    setChecking(true)
    void post<Trial>('/api/many', { ...f, trial: true }).then(
      (t) => {
        if (!on) return
        setTrial(t)
        setChecking(false)
      },
      (e) => {
        if (!on) return
        const msg = (e as Error).message
        setTrial(null)
        setTrialError(msg)
        setChecking(false)
      },
    )
    return () => {
      on = false
    }
  }, [f.stage, f.course, f.missing, f.channel, f.channel === 'sms' && f.text, again])
  const send = async () => {
    if (busy || checking || !trial?.approved || !trial.to) return
    setBusy(true)
    try {
      const r = await post<Trial>('/api/many', { ...f, trial: false, approved: trial.approved })
      tell(`${some(r.to, 'message')} on the way`)
      refresh()
      close()
    } catch (e) {
      tell((e as Error).message, 'bad')
      setTrial(null)
      setAgain((n) => n + 1)
    }
    setBusy(false)
  }
  return (
    <Dialog title="Write to many" close={close} wide>
      <p className="hint" style={{ marginBottom: 8 }}>
        This message uses its own audience below — independent of filters on the Students list.
      </p>
      <form
        className="grid"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <label>
          Which students?
          <select
            value={f.stage}
            onChange={(e) => {
              const nextStage = e.target.value
              const replaceText = f.channel !== 'sms' && (Object.values(start).includes(f.text) || !f.text)
              const nextText = replaceText ? (start[nextStage] ?? '') : f.text
              if (replaceText) setCustomDraft(nextText)
              put({ stage: nextStage, text: nextText })
            }}
          >
            {me.stages
              .filter((s) => !['Enrolled', 'Closed'].includes(s))
              .map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
          </select>
        </label>
        <label>
          Course
          <select value={f.course} onChange={(e) => put({ course: e.target.value })}>
            <option value="">All courses</option>
            {me.courses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="tick">
          <input type="checkbox" checked={f.missing} onChange={(e) => put({ missing: e.target.checked })} />
          Only those with documents missing
        </label>
        <label>
          By
          <select
            value={f.channel}
            onChange={(e) => {
              const nextCh = e.target.value
              if (nextCh === 'sms' && f.channel !== 'sms' && me.smsTexts) {
                setCustomDraft(f.text)
                put({ channel: nextCh, text: me.smsTexts[0] ?? '' })
              } else if (f.channel === 'sms' && nextCh !== 'sms' && me.smsTexts) {
                put({ channel: nextCh, text: customDraft || start[f.stage] || '' })
              } else {
                put({ channel: nextCh })
              }
            }}
          >
            {(
              [
                ['whatsapp', 'WhatsApp'],
                ['sms', 'SMS'],
                ['email', 'Email'],
              ] as const
            ).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <label className="fullwidth">
            Message
            {f.channel === 'sms' && me.smsTexts ? (
              <select value={f.text} onChange={(e) => put({ text: e.target.value })}>
                {!me.smsTexts.length && <option value="">No SMS text is registered yet</option>}
                {me.smsTexts.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            ) : (
              <textarea
                rows={4}
                value={f.text}
                onChange={(e) => {
                  setCustomDraft(e.target.value)
                  put({ text: e.target.value })
                }}
              />
            )}
          </label>
          <p className="hint">{'{name} and {course} are filled in for each student.'}</p>
        </fieldset>
        {checking ? (
          <fieldset className="trial" aria-busy="true">
            <p role="status">Checking recipients…</p>
          </fieldset>
        ) : trialError ? (
          <fieldset className="trial" role="alert">
            <p className="problem">{`Recipients unavailable: ${trialError}`}</p>
            <button type="button" className="small" onClick={() => setAgain((n) => n + 1)}>
              Retry
            </button>
          </fieldset>
        ) : (
          trial && (
            <fieldset className="trial">
              <p>
                <b>{some(trial.to, 'student gets it', 'students get it')}</b>
                {trial.cost ? `, for about ₹${count(trial.cost)}` : ', free of charge'}
              </p>
              {trial.left.length > 0 && (
                <div>
                  <p>Left out</p>
                  <ul>
                    {trial.left.map((l) => (
                      <li key={l.why}>
                        <em>{l.n}</em>
                        <span>{l.why}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </fieldset>
          )
        )}
        <div className="foot">
          <button className="main" disabled={busy || checking || !trial?.to || !f.text.trim()}>
            {checking
              ? 'Checking recipients…'
              : trial?.to
                ? `Send ${count(trial.to)}`
                : trialError
                  ? 'Recipients unavailable'
                  : 'Nobody to send to'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
