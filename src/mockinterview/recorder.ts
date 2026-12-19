import { useEffect, useState } from 'react'
import {
  canRecordAudio,
  getSpeechRecognition,
  joinWords,
  pickAudioMimeType,
  recognitionLang,
  type SpeechRecognitionCtor,
  type SpeechRecognitionLike,
} from './speech'

export const COUNTDOWN_FROM = 3
/** Hard stop so a forgotten take can't grow forever. */
export const MAX_RECORDING_SEC = 180
/** How long Stop waits for the last transcript words and audio chunk. */
export const FLUSH_TIMEOUT_MS = 2000
const TICK_MS = 250

export type RecorderPhase = 'idle' | 'requesting' | 'countdown' | 'recording' | 'finishing'
export type UnavailableReason = 'unsupported' | 'denied' | 'error'

export interface RecorderSnapshot {
  phase: RecorderPhase
  countdown: number
  elapsedSec: number
  liveText: string
  interimText: string
  /** Set when live transcription stopped working mid-take. */
  transcriptIssue: string | null
  audioUrl: string | null
}

export interface RecordingResult {
  transcript: string
  durationSec: number
  audioUrl: string | null
  /** True when live transcription ran without errors. */
  transcribed: boolean
  hitLimit: boolean
}

export interface RecorderHandlers {
  onState: (snapshot: RecorderSnapshot) => void
  onComplete: (result: RecordingResult) => void
  onUnavailable: (reason: UnavailableReason) => void
}

export const INITIAL_SNAPSHOT: RecorderSnapshot = {
  phase: 'idle',
  countdown: COUNTDOWN_FROM,
  elapsedSec: 0,
  liveText: '',
  interimText: '',
  transcriptIssue: null,
  audioUrl: null,
}

const BLOCKED_NOTE = 'Live transcript is blocked here. You can still play your answer back, or type what you said.'
const NETWORK_NOTE = 'Live transcript lost its connection. You can still play your answer back, or type what you said.'
const GENERIC_NOTE = 'Live transcript stopped. You can still play your answer back, or type what you said.'

const errorName = (error: unknown): string =>
  typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : ''

const stopTracks = (stream: MediaStream) => {
  for (const track of stream.getTracks()) track.stop()
}

/**
 * Drives one spoken answer: mic permission, a 3-2-1 countdown, recording with
 * MediaRecorder, an optional live transcript, and clean-up. Framework-free so
 * the React hook below stays thin.
 */
export class AnswerRecorder {
  handlers: RecorderHandlers
  private snapshot: RecorderSnapshot = INITIAL_SNAPSHOT
  private readonly Recognition: SpeechRecognitionCtor | null
  private stream: MediaStream | null = null
  private recorder: MediaRecorder | null = null
  private recognition: SpeechRecognitionLike | null = null
  private recognitionRunning = false
  private recognitionFailed = false
  /** Opt-in: browsers' speech services send audio online, so transcripts start off. */
  private liveTranscript = false
  private finishRecognition: (() => void) | null = null
  private chunks: Blob[] = []
  private startedAt = 0
  private countdownTimer: ReturnType<typeof setInterval> | undefined
  private tickTimer: ReturnType<typeof setInterval> | undefined
  private flushTimer: ReturnType<typeof setTimeout> | undefined
  private committed = ''
  private sessionFinal = ''
  private interim = ''
  private requestId = 0
  private disposed = false

  constructor(handlers: RecorderHandlers, Recognition: SpeechRecognitionCtor | null = getSpeechRecognition()) {
    this.handlers = handlers
    this.Recognition = Recognition
  }

  get state(): RecorderSnapshot {
    return this.snapshot
  }

  /** The browser offers live speech recognition. */
  get canTranscribe(): boolean {
    return this.Recognition !== null
  }

  /** Whether the next take uses the live transcript (supported and switched on). */
  get transcribing(): boolean {
    return this.Recognition !== null && this.liveTranscript
  }

  setLiveTranscript(on: boolean) {
    this.liveTranscript = on
  }

  attach() {
    this.disposed = false
  }

  setCallbacks(callbacks: Pick<RecorderHandlers, 'onComplete' | 'onUnavailable'>) {
    this.handlers = { ...this.handlers, ...callbacks }
  }

  async start(): Promise<void> {
    if (this.snapshot.phase !== 'idle') return
    if (!canRecordAudio()) {
      this.handlers.onUnavailable('unsupported')
      return
    }
    this.clearAudio()
    const requestId = ++this.requestId
    this.update({ phase: 'requesting', elapsedSec: 0, liveText: '', interimText: '', transcriptIssue: null })

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (error) {
      if (this.disposed || requestId !== this.requestId) return
      this.update({ phase: 'idle' })
      const name = errorName(error)
      this.handlers.onUnavailable(
        name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError' ? 'denied' : 'error',
      )
      return
    }
    // Cancel and dispose bump requestId, so a stale grant is dropped here.
    if (this.disposed || requestId !== this.requestId) {
      stopTracks(stream)
      return
    }

    this.stream = stream
    let remaining = COUNTDOWN_FROM
    this.update({ phase: 'countdown', countdown: remaining })
    this.countdownTimer = setInterval(() => {
      remaining -= 1
      if (remaining > 0) {
        this.update({ countdown: remaining })
        return
      }
      clearInterval(this.countdownTimer)
      this.countdownTimer = undefined
      this.beginRecording()
    }, 1000)
  }

  stop(hitLimit = false) {
    if (this.snapshot.phase !== 'recording') return
    const durationSec = Math.min(MAX_RECORDING_SEC, (Date.now() - this.startedAt) / 1000)
    this.clearTimers()
    this.update({ phase: 'finishing', elapsedSec: durationSec })

    const recorder = this.recorder
    const recorderDone = new Promise<void>((resolve) => {
      if (!recorder || recorder.state === 'inactive') {
        resolve()
        return
      }
      recorder.onstop = () => resolve()
      try {
        recorder.stop()
      } catch {
        resolve()
      }
    })
    const recognition = this.recognition
    const recognitionDone = new Promise<void>((resolve) => {
      if (!recognition || !this.recognitionRunning) {
        resolve()
        return
      }
      this.finishRecognition = resolve
      try {
        recognition.stop()
      } catch {
        resolve()
      }
    })
    const timeout = new Promise<void>((resolve) => {
      this.flushTimer = setTimeout(resolve, FLUSH_TIMEOUT_MS)
    })
    void Promise.race([Promise.all([recorderDone, recognitionDone]), timeout]).then(() =>
      this.finish(durationSec, hitLimit),
    )
  }

  /** Abandons the current take without scoring it. */
  cancel() {
    if (this.snapshot.phase === 'idle') return
    this.requestId += 1
    this.releaseMedia()
    this.chunks = []
    this.update({ ...INITIAL_SNAPSHOT, audioUrl: this.snapshot.audioUrl })
  }

  /** Revokes the last recording's object URL. */
  clearAudio() {
    const url = this.snapshot.audioUrl
    if (!url) return
    URL.revokeObjectURL(url)
    this.update({ audioUrl: null })
  }

  /** Stops everything and frees the mic. Safe to call more than once. */
  dispose() {
    this.requestId += 1
    this.releaseMedia()
    this.chunks = []
    if (this.snapshot.audioUrl) URL.revokeObjectURL(this.snapshot.audioUrl)
    this.snapshot = INITIAL_SNAPSHOT
    this.disposed = true
  }

  private update(patch: Partial<RecorderSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    if (!this.disposed) this.handlers.onState(this.snapshot)
  }

  private beginRecording() {
    const stream = this.stream
    if (!stream || this.disposed) return
    let recorder: MediaRecorder
    try {
      const mimeType = pickAudioMimeType()
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      this.chunks = []
      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) this.chunks.push(event.data)
      }
      recorder.start(1000)
    } catch {
      this.releaseMedia()
      this.update({ phase: 'idle' })
      this.handlers.onUnavailable('error')
      return
    }
    this.recorder = recorder
    this.committed = ''
    this.sessionFinal = ''
    this.interim = ''
    this.recognitionFailed = false
    this.startRecognition()
    this.startedAt = Date.now()
    this.update({ phase: 'recording', elapsedSec: 0, liveText: '', interimText: '' })
    this.tickTimer = setInterval(() => {
      const elapsedSec = (Date.now() - this.startedAt) / 1000
      if (elapsedSec >= MAX_RECORDING_SEC) this.stop(true)
      else this.update({ elapsedSec })
    }, TICK_MS)
  }

  private startRecognition() {
    const Recognition = this.Recognition
    if (!Recognition || !this.liveTranscript) return
    let recognition: SpeechRecognitionLike
    try {
      recognition = new Recognition()
    } catch {
      this.failRecognition(GENERIC_NOTE)
      return
    }
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = recognitionLang()

    recognition.onresult = (event) => {
      let final = ''
      let interim = ''
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index]
        const text = result?.[0]?.transcript ?? ''
        if (result?.isFinal) final = joinWords(final, text)
        else interim = joinWords(interim, text)
      }
      this.sessionFinal = final
      this.interim = interim
      this.update({ liveText: joinWords(this.committed, final), interimText: interim })
    }

    recognition.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return
      const note =
        event.error === 'not-allowed' || event.error === 'service-not-allowed'
          ? BLOCKED_NOTE
          : event.error === 'network'
            ? NETWORK_NOTE
            : GENERIC_NOTE
      this.failRecognition(note)
    }

    // Browsers end continuous recognition after a pause; restart it while recording.
    recognition.onend = () => {
      this.committed = joinWords(this.committed, this.sessionFinal, this.interim)
      this.sessionFinal = ''
      this.interim = ''
      if (this.snapshot.phase === 'recording' && this.recognition === recognition && !this.recognitionFailed) {
        try {
          recognition.start()
          return
        } catch {
          this.failRecognition(GENERIC_NOTE)
        }
      }
      this.recognitionRunning = false
      this.finishRecognition?.()
      this.finishRecognition = null
    }

    try {
      recognition.start()
      this.recognition = recognition
      this.recognitionRunning = true
    } catch {
      this.failRecognition(GENERIC_NOTE)
    }
  }

  private failRecognition(note: string) {
    this.recognitionFailed = true
    this.update({ transcriptIssue: note })
  }

  private finish(durationSec: number, hitLimit: boolean) {
    if (this.disposed || this.snapshot.phase !== 'finishing') return
    const transcript = joinWords(this.committed, this.sessionFinal, this.interim)
    const type = this.recorder?.mimeType || this.chunks[0]?.type || 'audio/webm'
    const blob = this.chunks.length > 0 ? new Blob(this.chunks, { type }) : null
    const transcribed = this.transcribing && !this.recognitionFailed
    this.releaseMedia()
    this.chunks = []
    const audioUrl = blob ? URL.createObjectURL(blob) : null
    this.update({ phase: 'idle', audioUrl, liveText: transcript, interimText: '' })
    this.handlers.onComplete({ transcript, durationSec: Math.round(durationSec), audioUrl, transcribed, hitLimit })
  }

  private clearTimers() {
    clearInterval(this.countdownTimer)
    clearInterval(this.tickTimer)
    clearTimeout(this.flushTimer)
    this.countdownTimer = undefined
    this.tickTimer = undefined
    this.flushTimer = undefined
  }

  private releaseMedia() {
    this.clearTimers()
    this.finishRecognition = null
    const recognition = this.recognition
    this.recognition = null
    this.recognitionRunning = false
    if (recognition) {
      recognition.onresult = null
      recognition.onerror = null
      recognition.onend = null
      try {
        recognition.abort()
      } catch {
        // Already stopped.
      }
    }
    const recorder = this.recorder
    this.recorder = null
    if (recorder) {
      recorder.ondataavailable = null
      recorder.onstop = null
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop()
        } catch {
          // Already stopped.
        }
      }
    }
    if (this.stream) stopTracks(this.stream)
    this.stream = null
  }
}

export interface AnswerRecorderControls extends RecorderSnapshot {
  canTranscribe: boolean
  /** Live transcript is supported and switched on. */
  transcribing: boolean
  start: () => void
  stop: () => void
  cancel: () => void
  clearAudio: () => void
}

/** React binding for {@link AnswerRecorder}; everything is released on unmount. */
export function useAnswerRecorder(
  callbacks: Pick<RecorderHandlers, 'onComplete' | 'onUnavailable'>,
  liveTranscript = false,
): AnswerRecorderControls {
  const [snapshot, setSnapshot] = useState<RecorderSnapshot>(INITIAL_SNAPSHOT)
  const [recorder] = useState(
    () => new AnswerRecorder({ onState: setSnapshot, onComplete: () => {}, onUnavailable: () => {} }),
  )

  // Hand the recorder the latest callbacks after each render.
  useEffect(() => {
    recorder.setCallbacks(callbacks)
    recorder.setLiveTranscript(liveTranscript)
  })

  useEffect(() => {
    recorder.attach()
    return () => recorder.dispose()
  }, [recorder])

  return {
    ...snapshot,
    canTranscribe: recorder.canTranscribe,
    transcribing: recorder.canTranscribe && liveTranscript,
    start: () => void recorder.start(),
    stop: () => recorder.stop(),
    cancel: () => recorder.cancel(),
    clearAudio: () => recorder.clearAudio(),
  }
}
