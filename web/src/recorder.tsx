import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { toB64 } from '../../core/crypto.ts'
import { Icon } from './bits.tsx'

export type CallRecorderHandle = {
  /** Stops any active recording, waits for the final audio chunk, and returns base64url bytes (or null if nothing was kept). */
  flush: () => Promise<{ data: string; seconds: number } | null>
  consent: () => 'announced' | 'opt-out' | 'minor'
}

type Props = {
  firstName: string
  language: string
  minorBlocked: boolean
  incoming: boolean
  onTranscript: (words: string) => void
}

const pickMime = () => {
  if (typeof MediaRecorder === 'undefined') return ''
  for (const type of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg']) {
    if (!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(type)) return type
  }
  return ''
}

const speechLang = (language: string) => (/hindi/i.test(language) ? 'hi-IN' : 'en-IN')
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Announces recording on call pickup/start, captures encrypted-ready audio locally via MediaRecorder, and offers optional browser live transcription. */
export const CallRecorder = forwardRef<CallRecorderHandle, Props>(function CallRecorder(
  { firstName, language, minorBlocked, incoming, onTranscript },
  ref,
) {
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'ready' | 'optout' | 'blocked'>(
    minorBlocked ? 'idle' : 'idle',
  )
  const [reason, setReason] = useState('')
  const [recSec, setRecSec] = useState(0)
  const [levels, setLevels] = useState<number[]>(() => Array(12).fill(0.14))
  const [previewUrl, setPreviewUrl] = useState('')
  const [announced, setAnnounced] = useState(false)
  const [liveText, setLiveText] = useState(false)
  const [interim, setInterim] = useState('')
  const [bytes, setBytes] = useState(0)

  const blobRef = useRef<Blob | null>(null)
  const recSecRef = useRef(0)
  const mediaRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const startedAtRef = useRef(0)
  const stopWaitRef = useRef<Promise<Blob | null> | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const rafRef = useRef(0)
  const recogRef = useRef<any>(null)
  const optOutRef = useRef(false)
  const liveTextRef = useRef(false)
  const previewUrlRef = useRef('')

  const SpeechCtor =
    typeof window !== 'undefined'
      ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null
      : null

  const clearPreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = ''
    }
    setPreviewUrl('')
    blobRef.current = null
    setBytes(0)
  }, [])

  const stopMeter = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = 0
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    setLevels(Array(12).fill(0.14))
  }, [])

  const stopSpeech = useCallback(() => {
    if (recogRef.current) {
      try {
        recogRef.current.onend = null
        recogRef.current.stop()
      } catch {
        /* already stopped */
      }
      recogRef.current = null
    }
    setInterim('')
  }, [])

  const releaseTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  const speakNotice = useCallback(() => {
    setAnnounced(true)
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
      window.speechSynthesis.cancel()
      const line = new SpeechSynthesisUtterance(
        document.documentElement.lang === 'hi'
          ? 'यह कॉल रिकॉर्ड की जा रही है।'
          : `This call with ${firstName} is being recorded.`,
      )
      line.lang = document.documentElement.lang === 'hi' ? 'hi-IN' : 'en-IN'
      line.rate = 1
      window.speechSynthesis.speak(line)
    } catch {
      /* browser muted or unsupported */
    }
  }, [firstName])

  const startSpeech = useCallback(() => {
    if (!SpeechCtor || recogRef.current) return
    try {
      const r = new SpeechCtor()
      r.continuous = true
      r.interimResults = true
      r.lang = speechLang(language)
      r.onresult = (e: any) => {
        let finalText = '',
          draft = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i]
          const part = String(res?.[0]?.transcript ?? '')
          if (res.isFinal) finalText += `${part} `
          else draft += part
        }
        if (finalText.trim()) onTranscript(finalText.trim())
        setInterim(draft.trim())
      }
      r.onend = () => {
        recogRef.current = null
        if (liveTextRef.current && mediaRef.current?.state === 'recording') {
          try {
            r.start()
            recogRef.current = r
          } catch {
            /* stopped */
          }
        }
      }
      r.onerror = () => {
        stopSpeech()
        setLiveText(false)
        liveTextRef.current = false
      }
      r.start()
      recogRef.current = r
    } catch {
      setLiveText(false)
      liveTextRef.current = false
    }
  }, [SpeechCtor, language, onTranscript, stopSpeech])

  const stopRecording = useCallback(async (): Promise<Blob | null> => {
    stopSpeech()
    stopMeter()
    const mr = mediaRef.current
    if (!mr || mr.state === 'inactive') {
      releaseTracks()
      return blobRef.current
    }
    const waiter = stopWaitRef.current
    try {
      mr.stop()
    } catch {
      releaseTracks()
      return blobRef.current
    }
    const out = waiter ? await waiter : null
    releaseTracks()
    return out
  }, [releaseTracks, stopMeter, stopSpeech])

  const startRecording = useCallback(
    async (fromUser: boolean) => {
      if (minorBlocked) return
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === 'undefined'
      ) {
        setState('blocked')
        setReason('Microphone recording isn’t supported in this browser. Type your call note below.')
        return
      }
      optOutRef.current = false
      clearPreview()
      setReason('')
      setState('starting')
      setRecSec(0)
      recSecRef.current = 0
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        if (optOutRef.current) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        const mime = pickMime()
        const mr = mime
          ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 32_000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 32_000 })
        chunksRef.current = []
        mediaRef.current = mr
        startedAtRef.current = Date.now()
        let resolveStop: (b: Blob | null) => void = () => {}
        stopWaitRef.current = new Promise<Blob | null>((r) => {
          resolveStop = r
        })
        mr.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
          const total = chunksRef.current.reduce((a, b) => a + b.size, 0)
          if (total >= 4_000_000 && mr.state === 'recording') void stopRecording()
        }
        mr.onstop = () => {
          const type = mr.mimeType || mime || 'audio/webm'
          const blob = chunksRef.current.length ? new Blob(chunksRef.current, { type }) : null
          const secs = Math.max(1, (Date.now() - startedAtRef.current) / 1000)
          mediaRef.current = null
          if (blob && blob.size > 0 && !optOutRef.current) {
            blobRef.current = blob
            recSecRef.current = secs
            setRecSec(secs)
            setBytes(blob.size)
            const url = URL.createObjectURL(blob)
            previewUrlRef.current = url
            setPreviewUrl(url)
            setState('ready')
          } else if (!optOutRef.current) {
            setState('idle')
          }
          resolveStop(optOutRef.current ? null : blob)
        }
        mr.start(250)
        setState('recording')
        if (liveTextRef.current) startSpeech()

        // Live 12-bar audio level meter.
        try {
          const AC = window.AudioContext || (window as any).webkitAudioContext
          if (AC) {
            const ctx = new AC()
            audioCtxRef.current = ctx
            const analyser = ctx.createAnalyser()
            analyser.fftSize = 64
            ctx.createMediaStreamSource(stream).connect(analyser)
            const data = new Uint8Array(analyser.frequencyBinCount)
            let last = 0
            const draw = (t: number) => {
              if (!audioCtxRef.current) return
              if (t - last > 70) {
                last = t
                analyser.getByteFrequencyData(data)
                const bars = Array.from({ length: 12 }, (_, i) => {
                  const v = data[i % data.length] ?? 0
                  return Math.max(0.14, Math.min(1, v / 190))
                })
                setLevels(bars)
              }
              rafRef.current = requestAnimationFrame(draw)
            }
            rafRef.current = requestAnimationFrame(draw)
          }
        } catch {
          /* meter optional */
        }
      } catch (e) {
        releaseTracks()
        stopMeter()
        setState('blocked')
        setReason(
          fromUser
            ? (e as Error)?.name === 'NotAllowedError'
              ? 'Microphone access was blocked. Allow microphone permission to record, or type your call note below.'
              : 'No microphone was found on this device. Type your call note below.'
            : 'Allow microphone access to capture your voice for this demo, or type your call note below.',
        )
      }
    },
    [clearPreview, minorBlocked, releaseTracks, startSpeech, stopMeter, stopRecording],
  )

  // Tick timer while actively recording.
  useEffect(() => {
    if (state !== 'recording') return
    const t = setInterval(() => {
      const s = (Date.now() - startedAtRef.current) / 1000
      recSecRef.current = s
      setRecSec(s)
      if (s >= 600) void stopRecording()
    }, 500)
    return () => clearInterval(t)
  }, [state, stopRecording])

  // Announce recording and attempt microphone capture once the call opens.
  useEffect(() => {
    if (minorBlocked) return
    speakNotice()
    void startRecording(false)
    return () => {
      optOutRef.current = true
      try {
        window.speechSynthesis?.cancel()
      } catch {
        /* ignore */
      }
      stopSpeech()
      stopMeter()
      const mr = mediaRef.current
      if (mr && mr.state !== 'inactive') {
        try {
          mr.stop()
        } catch {
          /* ignore */
        }
      }
      releaseTracks()
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current)
        previewUrlRef.current = ''
      }
    }
    // Run once per call session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minorBlocked])

  const optOut = async () => {
    optOutRef.current = true
    try {
      window.speechSynthesis?.cancel()
    } catch {
      /* ignore */
    }
    setLiveText(false)
    liveTextRef.current = false
    await stopRecording()
    clearPreview()
    setState('optout')
  }

  const toggleLiveText = () => {
    const next = !liveText
    setLiveText(next)
    liveTextRef.current = next
    if (next && state === 'recording') startSpeech()
    if (!next) stopSpeech()
  }

  useImperativeHandle(
    ref,
    () => ({
      consent: () => (minorBlocked ? 'minor' : optOutRef.current ? 'opt-out' : 'announced'),
      flush: async () => {
        if (minorBlocked || optOutRef.current) return null
        const blob =
          state === 'recording' || mediaRef.current?.state === 'recording' ? await stopRecording() : blobRef.current
        if (!blob || !blob.size) return null
        const buf = new Uint8Array(await blob.arrayBuffer())
        return { data: toB64(buf), seconds: Math.max(1, recSecRef.current) }
      },
    }),
    [minorBlocked, state, stopRecording],
  )

  if (minorBlocked)
    return (
      <div className="recbox minor" role="status">
        <Icon name="lock" size={16} />
        <p>
          <b>Not recorded</b>
          <span>This student is under 18 without parental consent. Type a brief summary below instead.</span>
        </p>
      </div>
    )

  return (
    <div className={`recbox ${state}`} role="region" aria-label="Call recording">
      <div className="rechead">
        <span
          className={`recdot ${state === 'recording' ? 'on' : state === 'ready' ? 'saved' : ''}`}
          aria-hidden="true"
        />
        <p>
          <b>
            {state === 'optout'
              ? 'Recording off · Not recorded'
              : state === 'recording'
                ? 'This call is being recorded'
                : state === 'ready'
                  ? `Recording captured (${fmtTime(recSec)})`
                  : state === 'starting'
                    ? 'Starting microphone…'
                    : state === 'blocked'
                      ? 'This call is being recorded · Microphone needed'
                      : incoming
                        ? 'This call is being recorded'
                        : 'Ready to record this call'}
          </b>
          <small>
            {state === 'optout'
              ? 'No audio will be saved for this call.'
              : announced
                ? 'Notice played: “This call is being recorded.” Stays encrypted on this device; every playback is logged.'
                : 'Audio stays encrypted on this device; every playback is logged.'}
          </small>
        </p>
        {state !== 'optout' && (
          <button
            type="button"
            className="plain square"
            title="Play recording notice again"
            aria-label="Play recording notice again"
            onClick={speakNotice}
          >
            <Icon name="voice" size={16} />
          </button>
        )}
      </div>

      {state === 'recording' && (
        <div className="recmeter" aria-hidden="true">
          {levels.map((v, i) => (
            <span key={i} style={{ height: `${Math.round(v * 26)}px` }} />
          ))}
          <time>{fmtTime(recSec)}</time>
        </div>
      )}

      {state === 'ready' && previewUrl && (
        <div className="recpreview">
          <audio
            className="voice"
            src={previewUrl}
            controls
            controlsList="nodownload noplaybackrate"
            onContextMenu={(e) => e.preventDefault()}
          />
          <small>{`${Math.max(1, Math.round(bytes / 1024))} KB · encrypted when saved`}</small>
        </div>
      )}

      {reason && <p className="rechint">{reason}</p>}
      {interim && <p className="recinterim">{`Hearing: “${interim}”`}</p>}

      <div className="recacts">
        {state === 'recording' && (
          <>
            <button type="button" className="small" onClick={() => void stopRecording()}>
              Stop &amp; preview
            </button>
            {SpeechCtor && (
              <button
                type="button"
                className="small"
                aria-pressed={liveText}
                onClick={toggleLiveText}
                title="Writes spoken words into the note below. Uses your browser’s speech service: in Chrome, the sound goes to Google"
              >
                {liveText ? 'Live transcript: On' : 'Live transcript'}
              </button>
            )}
            <button type="button" className="small" onClick={() => void optOut()}>
              Don’t record
            </button>
          </>
        )}
        {(state === 'idle' || state === 'blocked') && (
          <>
            <button type="button" className="small main" onClick={() => void startRecording(true)}>
              <Icon name="voice" size={15} />
              Speak &amp; record
            </button>
            <button type="button" className="small" onClick={() => void optOut()}>
              Don’t record
            </button>
          </>
        )}
        {state === 'ready' && (
          <>
            <button type="button" className="small" onClick={() => void startRecording(true)}>
              Record again
            </button>
            <button type="button" className="small" onClick={() => void optOut()}>
              Discard
            </button>
          </>
        )}
        {state === 'optout' && (
          <button type="button" className="small" onClick={() => void startRecording(true)}>
            Record this call
          </button>
        )}
      </div>
      {liveText && state === 'recording' && (
        <small className="rechint">
          Live transcript uses your browser’s speech service. In Chrome, the sound goes to Google. Keep it off for real
          students.
        </small>
      )}
    </div>
  )
})
