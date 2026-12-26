import { useEffect, useRef, useState } from 'react'

/** Picture and sound go straight from one browser to the other. Only the greeting between them needs a messenger, and that can be any `Line`. */
export type Note = {
  from: 'office' | 'student'
  ready?: true
  offer?: RTCSessionDescriptionInit
  answer?: RTCSessionDescriptionInit
  ice?: RTCIceCandidateInit
  bye?: true
}
export type Line = { say: (n: Note) => void; hear: (f: (n: Note) => void) => void; close: () => void }

/** Between two pages of the same browser, for practice. */
export function nearLine(room: string): Line {
  const c = new BroadcastChannel(`educrm-video-${room}`)
  return {
    say: (n) => c.postMessage(n),
    hear: (f) => {
      c.onmessage = (e) => f(e.data)
    },
    close: () => c.close(),
  }
}

export function useCall(side: Note['from'], line: (() => Line) | null) {
  const mine = useRef<HTMLVideoElement>(null),
    theirs = useRef<HTMLVideoElement>(null),
    [state, set] = useState<'camera' | 'waiting' | 'on' | 'blocked' | 'over'>('camera'),
    on = Boolean(line)
  useEffect(() => {
    if (!line) return
    const l = line(),
      pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }),
      early: RTCIceCandidateInit[] = []
    let stream: MediaStream | null = null,
      off = false,
      asked = false,
      again = 0
    const say = (n: Omit<Note, 'from'>) => {
      if (!off) l.say({ from: side, ...n })
    }
    const offer = async () => {
      if (asked || !stream) return
      asked = true
      await pc.setLocalDescription(await pc.createOffer())
      say({ offer: pc.localDescription!.toJSON() })
    }
    pc.onicecandidate = (e) => {
      if (e.candidate) say({ ice: e.candidate.toJSON() })
    }
    pc.ontrack = (e) => {
      if (theirs.current) theirs.current.srcObject = e.streams[0]!
      set('on')
    }
    let turn = Promise.resolve(),
      ready = false
    // One note after another: an address that arrives early waits for the description it belongs to.
    l.hear((n) => {
      turn = turn
        .then(async () => {
          if (off || n.from === side) return
          if (n.bye) return set('over')
          if (n.ready && side === 'office') {
            ready = true
            await offer()
          }
          if (n.offer && !pc.remoteDescription) {
            await pc.setRemoteDescription(n.offer)
            await pc.setLocalDescription(await pc.createAnswer())
            say({ answer: pc.localDescription!.toJSON() })
          }
          if (n.answer && !pc.remoteDescription) await pc.setRemoteDescription(n.answer)
          if (n.ice) early.push(n.ice)
          if (pc.remoteDescription) for (const c of early.splice(0)) await pc.addIceCandidate(c)
        })
        .catch((e) => console.error(e))
    })
    navigator.mediaDevices.getUserMedia({ video: { width: 640 }, audio: true }).then(
      (s) => {
        if (off) return s.getTracks().forEach((t) => t.stop())
        stream = s
        if (mine.current) mine.current.srcObject = s
        for (const t of s.getTracks()) pc.addTrack(t, s)
        set('waiting')
        if (side === 'student') {
          say({ ready: true })
          again = window.setInterval(() => {
            if (pc.remoteDescription) clearInterval(again)
            else say({ ready: true })
          }, 5000)
        } else if (ready) void offer()
      },
      () => set('blocked'),
    )
    return () => {
      say({ bye: true })
      off = true
      clearInterval(again)
      l.close()
      pc.close()
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [on, side])
  return { mine, theirs, state }
}
