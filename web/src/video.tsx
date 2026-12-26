import { useEffect, useRef, useState } from 'react'
import type { File } from './student.tsx'
import { Icon } from './bits.tsx'

/** Picture and sound go straight from one browser to the other. Only the short greeting between them needs a messenger. */
type Note = { from: 'office' | 'student'; ready?: true; offer?: RTCSessionDescriptionInit; answer?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit; bye?: true }
function useCall(side: Note['from'], room: string | null) {
  const mine = useRef<HTMLVideoElement>(null), theirs = useRef<HTMLVideoElement>(null), [state, set] = useState<'camera' | 'waiting' | 'on' | 'blocked' | 'over'>('camera')
  useEffect(() => {
    if (!room) return
    const line = new BroadcastChannel(`educrm-video-${room}`), pc = new RTCPeerConnection(), early: RTCIceCandidateInit[] = []
    let stream: MediaStream | null = null, off = false
    const say = (n: Omit<Note, 'from'>) => { if (!off) line.postMessage({ from: side, ...n }) }
    pc.onicecandidate = (e) => { if (e.candidate) say({ ice: e.candidate.toJSON() }) }
    pc.ontrack = (e) => { if (theirs.current) theirs.current.srcObject = e.streams[0]!; set('on') }
    line.onmessage = async ({ data }: MessageEvent<Note>) => {
      if (data.from === side) return
      if (data.bye) return set('over')
      if (data.ready && side === 'office') { await pc.setLocalDescription(await pc.createOffer()); say({ offer: pc.localDescription!.toJSON() }) }
      if (data.offer) { await pc.setRemoteDescription(data.offer); await pc.setLocalDescription(await pc.createAnswer()); say({ answer: pc.localDescription!.toJSON() }) }
      if (data.answer) await pc.setRemoteDescription(data.answer)
      if (data.ice) { if (pc.remoteDescription) await pc.addIceCandidate(data.ice); else early.push(data.ice) }
      if (pc.remoteDescription) for (const c of early.splice(0)) await pc.addIceCandidate(c)
    }
    navigator.mediaDevices.getUserMedia({ video: { width: 640 }, audio: true }).then((s) => { stream = s; if (off) { s.getTracks().forEach((t) => t.stop()); return } if (mine.current) mine.current.srcObject = s; for (const t of s.getTracks()) pc.addTrack(t, s); set('waiting'); if (side === 'student') say({ ready: true }) }, () => set('blocked'))
    return () => { say({ bye: true }); off = true; line.close(); pc.close(); stream?.getTracks().forEach((t) => t.stop()) }
  }, [room, side])
  return { mine, theirs, state }
}
export function VideoCall({ s, talk, done, practice }: { practice: boolean; s: File; talk: { event: number; room?: string }; done: (outcome: string, note: string) => void }) {
  const { mine, theirs, state } = useCall('office', String(talk.event)), [note, setNote] = useState(''), first = s.name.split(' ')[0]
  return <div className="composer talking"><div className="screens"><video ref={theirs} autoPlay playsInline /><video ref={mine} autoPlay playsInline muted className="me" />{state !== 'on' && <p>{state === 'blocked' ? 'This browser has no camera, or it was not allowed.' : state === 'over' ? `${first} has left the call.` : `Waiting for ${first} to join.${practice ? ' Press “Be the student” above, then join from the phone.' : ''}`}</p>}</div>
    <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you talk about?" aria-label="Note about the video call" /><div className="outcomes">{['Talked', 'No answer', 'Call back later'].map((o) => <button key={o} className={o === 'Talked' ? 'main' : ''} onClick={() => done(o, note)}>{o}</button>)}</div></div>
}
export function StudentVideo({ line }: { line: number }) {
  const [joined, setJoined] = useState(false), { mine, theirs, state } = useCall('student', joined ? String(line) : null)
  if (!joined) return <div className="phonewrite"><button className="marigold" onClick={() => setJoined(true)}><Icon name="video" />Join the video call</button></div>
  return <div className="screens small"><video ref={theirs} autoPlay playsInline muted /><video ref={mine} autoPlay playsInline muted className="me" />{state !== 'on' && <p>{state === 'blocked' ? 'No camera, or not allowed.' : state === 'over' ? 'The call is over.' : 'Connecting…'}</p>}</div>
}
