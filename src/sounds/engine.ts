/**
 * The Focus Soundscapes audio engine: a module-level singleton that owns one
 * AudioContext for the whole page. It is deliberately independent of React,
 * so sound keeps playing while the person moves to other tools in the hub.
 *
 * Signal path: channel voices → master (user volume) → fade (play/pause and
 * sleep-timer fades) → gentle limiter → speakers.
 */
import { BRAND } from '../home/config'
import {
  CHANNEL_IDS,
  DEFAULT_MASTER,
  FADE_OUT_SECONDS,
  VOLUME_TIME_CONSTANT,
  clampVolume,
  cloneMix,
  describeMix,
  emptyMix,
  fadeStartDelayMs,
  fadeTimeConstant,
  sliderToGain,
  timerDurationMs,
  type ChannelId,
  type Mix,
} from './model'
import type { Rng } from './dsp'
import { CHANNEL_TRIM, SoundBank, createVoice, disposeVoice, type Voice } from './voices'

export type AudioContextCtor = new (options?: AudioContextOptions) => AudioContext

/** How far ahead (seconds) random events are scheduled, and how often we top up. */
export const LOOKAHEAD_SECONDS = 1.2
export const SCHEDULER_INTERVAL_MS = 250

/** Fade constants (seconds) for starting, pausing and switching channels. */
const PLAY_FADE_TC = 0.3
const PAUSE_FADE_TC = 0.08
const CHANNEL_IN_TC = 0.35
const CHANNEL_OUT_TC = 0.12
/** Wait for a fade to finish before suspending the context or freeing nodes. */
export const SUSPEND_DELAY_MS = 500
export const RELEASE_DELAY_MS = 900

export interface EngineSnapshot {
  /** False when the browser has no Web Audio support. */
  supported: boolean
  playing: boolean
  /** Wall-clock time (ms) when the sleep timer stops playback, while it runs. */
  endsAt: number | null
  /** Time left on a sleep timer that was paused. */
  pausedRemainingMs: number | null
  /** True during the sleep timer's final fade-out. */
  fading: boolean
  /** Title of the current mix, e.g. "Rain · Brown noise". */
  title: string
}

export interface PlayOptions {
  master?: number
  /** Sleep timer length in minutes (0 for none) to arm when playback starts. */
  timerMinutes?: number
}

type Listener = () => void

interface Bus {
  master: GainNode
  fade: GainNode
}

const defaultCtor = (): AudioContextCtor | undefined => {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor }
  return w.AudioContext ?? w.webkitAudioContext
}

const mediaSession = (): MediaSession | null => {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return null
  return navigator.mediaSession ?? null
}

/** Move a param smoothly to `value`, starting from wherever it is now. */
const glide = (param: AudioParam, value: number, now: number, timeConstant: number): void => {
  param.cancelScheduledValues(now)
  param.setValueAtTime(param.value, now)
  param.setTargetAtTime(value, now, timeConstant)
}

export class SoundscapeEngine {
  private ctx: AudioContext | null = null
  private bus: Bus | null = null
  private bank: SoundBank | null = null
  private readonly voices = new Map<ChannelId, Voice>()
  private readonly releasing = new Set<Voice>()
  private mix: Mix = emptyMix()
  private hasMixValue = false
  private master = DEFAULT_MASTER
  private playing = false
  private started = false
  private timerMinutes = 0
  private endsAt: number | null = null
  private pausedRemaining: number | null = null
  private fading = false
  private fadeTimer: ReturnType<typeof setTimeout> | null = null
  private endTimer: ReturnType<typeof setTimeout> | null = null
  private suspendTimer: ReturnType<typeof setTimeout> | null = null
  private scheduler: ReturnType<typeof setInterval> | null = null
  private mediaHandlers = false
  private readonly listeners = new Set<Listener>()
  private snapshot: EngineSnapshot
  private readonly getCtor: () => AudioContextCtor | undefined
  private readonly rng: Rng

  constructor(getCtor: () => AudioContextCtor | undefined = defaultCtor, rng: Rng = Math.random) {
    this.getCtor = getCtor
    this.rng = rng
    this.snapshot = this.buildSnapshot()
  }

  /* --- Public API --------------------------------------------------------- */

  isSupported(): boolean {
    return Boolean(this.getCtor())
  }

  isPlaying(): boolean {
    return this.playing
  }

  /** True once sound has played since the last Stop, paused or not. */
  hasStarted(): boolean {
    return this.started
  }

  /** True once a mix has been handed to the engine in this page session. */
  hasMix(): boolean {
    return this.hasMixValue
  }

  getMix(): Mix {
    return cloneMix(this.mix)
  }

  /** Channels that currently have live audio nodes. */
  activeVoiceIds(): ChannelId[] {
    return CHANNEL_IDS.filter((id) => this.voices.has(id))
  }

  /** For tests and diagnostics: the AudioContext, once created. */
  getContext(): AudioContext | null {
    return this.ctx
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = (): EngineSnapshot => this.snapshot

  /**
   * Start (or keep) playing `mix`. Must be called from a user gesture the first
   * time, because that is when browsers allow an AudioContext to start.
   * Returns false when audio is unavailable.
   */
  play(mix?: Mix, options: PlayOptions = {}): boolean {
    if (mix) {
      this.mix = cloneMix(mix)
      this.hasMixValue = true
    }
    if (options.master !== undefined) this.master = clampVolume(options.master)
    if (options.timerMinutes !== undefined) this.timerMinutes = Math.max(0, options.timerMinutes)

    const ctx = this.ensureContext()
    if (!ctx || !this.bus) {
      this.notify()
      return false
    }
    this.clearSuspendTimer()
    if (ctx.state !== 'running') void ctx.resume?.().catch(() => undefined)

    const wasPlaying = this.playing
    this.playing = true
    this.started = true
    const now = ctx.currentTime
    glide(this.bus.master.gain, sliderToGain(this.master), now, VOLUME_TIME_CONSTANT)
    if (!wasPlaying || this.fading) {
      this.fading = false
      glide(this.bus.fade.gain, 1, now, PLAY_FADE_TC)
    }
    this.syncVoices()
    this.startScheduler()

    if (!wasPlaying) {
      if (this.pausedRemaining !== null) this.armTimer(this.pausedRemaining)
      else if (this.endsAt === null && this.timerMinutes > 0) this.armTimer(timerDurationMs(this.timerMinutes))
      this.pausedRemaining = null
    }
    this.updateMediaSession()
    this.notify()
    return true
  }

  /** Continue the last mix after a pause. */
  resume(): boolean {
    return this.play()
  }

  pause(): void {
    if (!this.playing) return
    this.playing = false
    this.fading = false
    if (this.endsAt !== null) this.pausedRemaining = Math.max(0, this.endsAt - Date.now())
    this.clearTimerHandles()
    this.endsAt = null
    this.stopScheduler()
    this.fadeOutAndSuspend(PAUSE_FADE_TC, SUSPEND_DELAY_MS)
    this.updateMediaSession()
    this.notify()
  }

  /** Stop and free every channel. The context is kept for the next play. */
  stop(): void {
    const wasPlaying = this.playing
    this.playing = false
    this.fading = false
    this.clearTimerHandles()
    this.endsAt = null
    this.pausedRemaining = null
    this.stopScheduler()
    for (const id of [...this.voices.keys()]) this.releaseVoice(id)
    if (wasPlaying) this.fadeOutAndSuspend(PAUSE_FADE_TC, SUSPEND_DELAY_MS)
    this.started = false
    this.updateMediaSession()
    this.notify()
  }

  /** Replace the whole mix. Channels are built or released only while playing. */
  setMix(mix: Mix): void {
    const before = describeMix(this.mix)
    for (const id of CHANNEL_IDS) {
      if (this.mix[id].volume !== mix[id].volume) this.applyVolume(id, mix[id].volume)
    }
    this.mix = cloneMix(mix)
    this.hasMixValue = true
    if (this.playing) this.syncVoices()
    if (describeMix(this.mix) !== before) {
      this.updateMediaSession()
      this.notify()
    }
  }

  setChannelOn(id: ChannelId, on: boolean): void {
    const next = cloneMix(this.mix)
    next[id] = { ...next[id], on }
    this.setMix(next)
  }

  setChannelVolume(id: ChannelId, volume: number): void {
    const next = cloneMix(this.mix)
    next[id] = { ...next[id], volume: clampVolume(volume) }
    this.setMix(next)
  }

  setMaster(volume: number): void {
    this.master = clampVolume(volume)
    if (this.ctx && this.bus && this.playing) {
      glide(this.bus.master.gain, sliderToGain(this.master), this.ctx.currentTime, VOLUME_TIME_CONSTANT)
    }
  }

  /**
   * Choose the sleep timer. While playing it restarts the countdown from now;
   * while paused it applies from the next play. 0 turns it off.
   */
  setSleepTimer(minutes: number): void {
    this.timerMinutes = Math.max(0, minutes)
    this.clearTimerHandles()
    this.endsAt = null
    this.pausedRemaining = null
    if (this.fading) {
      this.fading = false
      if (this.ctx && this.bus && this.playing) glide(this.bus.fade.gain, 1, this.ctx.currentTime, PLAY_FADE_TC)
    }
    if (this.playing && this.timerMinutes > 0) this.armTimer(timerDurationMs(this.timerMinutes))
    this.notify()
  }

  /** Tear everything down, including the AudioContext. Mainly for tests. */
  dispose(): void {
    this.stop()
    this.clearSuspendTimer()
    for (const voice of this.releasing) disposeVoice(voice)
    this.releasing.clear()
    void this.ctx?.close?.().catch(() => undefined)
    this.ctx = null
    this.bus = null
    this.bank = null
    this.listeners.clear()
  }

  /* --- Context and voices ------------------------------------------------- */

  private ensureContext(): AudioContext | null {
    if (this.ctx && this.ctx.state !== 'closed') return this.ctx
    const Ctor = this.getCtor()
    if (!Ctor) return null
    let ctx: AudioContext
    try {
      // 'playback' trades latency (irrelevant here) for fewer wake-ups and glitches.
      ctx = new Ctor({ latencyHint: 'playback' })
    } catch {
      try {
        ctx = new Ctor()
      } catch {
        return null
      }
    }
    const master = ctx.createGain()
    master.gain.value = sliderToGain(this.master)
    const fade = ctx.createGain()
    fade.gain.value = 0
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.knee.value = 6
    limiter.ratio.value = 4
    limiter.attack.value = 0.01
    limiter.release.value = 0.25
    master.connect(fade)
    fade.connect(limiter)
    limiter.connect(ctx.destination)
    ctx.addEventListener?.('statechange', this.onStateChange)
    this.ctx = ctx
    this.bus = { master, fade }
    this.bank = new SoundBank(ctx, this.rng)
    this.voices.clear()
    return ctx
  }

  private onStateChange = (): void => {
    // iOS reports 'interrupted' for phone calls and Siri; reflect it as a pause.
    if (this.playing && (this.ctx?.state as string) === 'interrupted') this.pause()
  }

  private syncVoices(): void {
    if (!this.ctx || !this.bus || !this.bank) return
    for (const id of CHANNEL_IDS) {
      const want = this.mix[id].on
      const has = this.voices.has(id)
      if (want && !has) this.buildVoice(id)
      else if (!want && has) this.releaseVoice(id)
    }
  }

  private buildVoice(id: ChannelId): void {
    const ctx = this.ctx!
    const voice = createVoice(ctx, this.bank!, this.rng, id, this.bus!.master)
    glide(voice.output.gain, this.channelGain(id, this.mix[id].volume), ctx.currentTime, CHANNEL_IN_TC)
    for (const stream of voice.streams) stream.run(ctx.currentTime + LOOKAHEAD_SECONDS, ctx.currentTime)
    this.voices.set(id, voice)
  }

  private releaseVoice(id: ChannelId): void {
    const voice = this.voices.get(id)
    if (!voice) return
    this.voices.delete(id)
    voice.streams = []
    if (this.ctx) glide(voice.output.gain, 0, this.ctx.currentTime, CHANNEL_OUT_TC)
    this.releasing.add(voice)
    setTimeout(() => {
      this.releasing.delete(voice)
      disposeVoice(voice)
    }, RELEASE_DELAY_MS)
  }

  private applyVolume(id: ChannelId, volume: number): void {
    const voice = this.voices.get(id)
    if (!voice || !this.ctx) return
    glide(voice.output.gain, this.channelGain(id, volume), this.ctx.currentTime, VOLUME_TIME_CONSTANT)
  }

  private channelGain(id: ChannelId, volume: number): number {
    return sliderToGain(volume) * CHANNEL_TRIM[id]
  }

  private fadeOutAndSuspend(timeConstant: number, delayMs: number): void {
    if (!this.ctx || !this.bus) return
    glide(this.bus.fade.gain, 0, this.ctx.currentTime, timeConstant)
    this.clearSuspendTimer()
    this.suspendTimer = setTimeout(() => {
      this.suspendTimer = null
      if (!this.playing && this.ctx?.state === 'running') void this.ctx.suspend?.().catch(() => undefined)
    }, delayMs)
  }

  private clearSuspendTimer(): void {
    if (this.suspendTimer !== null) clearTimeout(this.suspendTimer)
    this.suspendTimer = null
  }

  /* --- Random-event scheduler -------------------------------------------- */

  private startScheduler(): void {
    if (this.scheduler !== null) return
    this.scheduler = setInterval(this.tick, SCHEDULER_INTERVAL_MS)
  }

  private stopScheduler(): void {
    if (this.scheduler !== null) clearInterval(this.scheduler)
    this.scheduler = null
  }

  /** Top up every channel's random events to LOOKAHEAD_SECONDS ahead. */
  tick = (): void => {
    if (!this.ctx || !this.playing) return
    const now = this.ctx.currentTime
    for (const voice of this.voices.values()) {
      for (const stream of voice.streams) stream.run(now + LOOKAHEAD_SECONDS, now)
    }
  }

  /* --- Sleep timer ---------------------------------------------------------- */

  private armTimer(ms: number): void {
    this.clearTimerHandles()
    this.endsAt = Date.now() + ms
    this.fadeTimer = setTimeout(this.beginTimerFade, fadeStartDelayMs(ms))
    this.endTimer = setTimeout(this.finishTimer, ms)
  }

  private beginTimerFade = (): void => {
    this.fadeTimer = null
    if (!this.playing || !this.ctx || !this.bus || this.endsAt === null) return
    this.fading = true
    const seconds = Math.min(FADE_OUT_SECONDS, Math.max(0.05, (this.endsAt - Date.now()) / 1000))
    glide(this.bus.fade.gain, 0, this.ctx.currentTime, fadeTimeConstant(seconds))
    this.notify()
  }

  private finishTimer = (): void => {
    this.endTimer = null
    // Clear the deadline first so pause() does not keep a remainder to resume.
    this.endsAt = null
    this.pausedRemaining = null
    this.pause()
  }

  private clearTimerHandles(): void {
    if (this.fadeTimer !== null) clearTimeout(this.fadeTimer)
    if (this.endTimer !== null) clearTimeout(this.endTimer)
    this.fadeTimer = null
    this.endTimer = null
  }

  /* --- Media Session -------------------------------------------------------- */

  private updateMediaSession(): void {
    const session = mediaSession()
    if (!session) return
    if (!this.mediaHandlers) {
      this.mediaHandlers = true
      const handlers: [MediaSessionAction, () => void][] = [
        ['play', () => void this.resume()],
        ['pause', () => this.pause()],
        ['stop', () => this.stop()],
      ]
      for (const [action, handler] of handlers) {
        try {
          session.setActionHandler(action, handler)
        } catch {
          /* action not supported by this browser */
        }
      }
    }
    try {
      if (!this.started) session.metadata = null
      else if (typeof MediaMetadata === 'function') {
        session.metadata = new MediaMetadata({ title: describeMix(this.mix), artist: 'Focus Soundscapes', album: BRAND })
      }
      session.playbackState = this.playing ? 'playing' : this.started ? 'paused' : 'none'
    } catch {
      /* metadata is a nicety */
    }
  }

  /* --- Subscriptions ------------------------------------------------------ */

  private buildSnapshot(): EngineSnapshot {
    return {
      supported: this.isSupported(),
      playing: this.playing,
      endsAt: this.endsAt,
      pausedRemainingMs: this.pausedRemaining,
      fading: this.fading,
      title: describeMix(this.mix),
    }
  }

  private notify(): void {
    const next = this.buildSnapshot()
    const prev = this.snapshot
    const changed = (Object.keys(next) as (keyof EngineSnapshot)[]).some((key) => next[key] !== prev[key])
    if (!changed) return
    this.snapshot = next
    for (const listener of [...this.listeners]) listener()
  }
}

/** Factory for tests and alternative hosts. */
export const createSoundscapeEngine = (
  getCtor?: () => AudioContextCtor | undefined,
  rng?: Rng,
): SoundscapeEngine => new SoundscapeEngine(getCtor, rng)

/** The page-wide engine. It outlives any one view. */
export const soundscapeEngine = createSoundscapeEngine()
