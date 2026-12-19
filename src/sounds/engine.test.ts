import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LOOKAHEAD_SECONDS,
  RELEASE_DELAY_MS,
  SUSPEND_DELAY_MS,
  createSoundscapeEngine,
  soundscapeEngine,
  type AudioContextCtor,
  type SoundscapeEngine,
} from './engine'
import { mulberry32 } from './dsp'
import {
  FADE_OUT_SECONDS,
  VOLUME_TIME_CONSTANT,
  describeMix,
  emptyMix,
  fadeTimeConstant,
  findPreset,
  applyPreset,
  mixFromLevels,
  sliderToGain,
  type Mix,
} from './model'
import { CHANNEL_TRIM } from './voices'

/* --- A small fake of the Web Audio API ----------------------------------- */

type Event = ['set', number, number] | ['target', number, number, number] | ['cancel', number]

class FakeParam {
  value: number
  events: Event[] = []
  constructor(value: number) {
    this.value = value
  }
  setValueAtTime(value: number, time: number) {
    this.events.push(['set', value, time])
    this.value = value
    return this
  }
  setTargetAtTime(value: number, time: number, timeConstant: number) {
    this.events.push(['target', value, time, timeConstant])
    return this
  }
  cancelScheduledValues(time: number) {
    this.events.push(['cancel', time])
    return this
  }
  /** The value the last setTargetAtTime is heading to. */
  get target(): number | undefined {
    const last = [...this.events].reverse().find((event) => event[0] === 'target')
    return last ? last[1] : undefined
  }
  get lastTimeConstant(): number | undefined {
    const last = [...this.events].reverse().find((event) => event[0] === 'target')
    return last ? (last as ['target', number, number, number])[3] : undefined
  }
}

class FakeNode {
  readonly ctx: FakeContext
  readonly kind: string
  connections = new Set<FakeNode | FakeParam>()
  disconnected = false
  constructor(ctx: FakeContext, kind: string) {
    this.ctx = ctx
    this.kind = kind
    ctx.created.push(this)
  }
  connect<T extends FakeNode | FakeParam>(destination: T): T {
    this.connections.add(destination)
    return destination
  }
  disconnect() {
    this.connections.clear()
    this.disconnected = true
  }
}

class FakeGain extends FakeNode {
  gain = new FakeParam(1)
}

class FakeFilter extends FakeNode {
  type = 'lowpass'
  frequency = new FakeParam(350)
  Q = new FakeParam(1)
}

class FakeScheduled extends FakeNode {
  started: [number, number] | null = null
  stopped = false
  onended: (() => void) | null = null
  start(when = 0, offset = 0) {
    this.started = [when, offset]
  }
  stop() {
    this.stopped = true
  }
}

class FakeSource extends FakeScheduled {
  buffer: FakeBuffer | null = null
  loop = false
  playbackRate = new FakeParam(1)
}

class FakeOscillator extends FakeScheduled {
  type = 'sine'
  frequency = new FakeParam(440)
}

class FakePanner extends FakeNode {
  pan = new FakeParam(0)
}

class FakeDelay extends FakeNode {
  delayTime = new FakeParam(0)
}

class FakeCompressor extends FakeNode {
  threshold = new FakeParam(-24)
  knee = new FakeParam(30)
  ratio = new FakeParam(12)
  attack = new FakeParam(0.003)
  release = new FakeParam(0.25)
}

class FakeBuffer {
  readonly numberOfChannels: number
  readonly length: number
  readonly sampleRate: number
  private readonly channels: Float32Array[]
  constructor(numberOfChannels: number, length: number, sampleRate: number) {
    this.numberOfChannels = numberOfChannels
    this.length = length
    this.sampleRate = sampleRate
    this.channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
  }
  get duration() {
    return this.length / this.sampleRate
  }
  getChannelData(index: number) {
    return this.channels[index]!
  }
}

class FakeContext {
  static instances: FakeContext[] = []
  created: FakeNode[] = []
  sampleRate = 8000
  currentTime = 0
  state: string = 'suspended'
  destination = new FakeNode(this, 'destination')
  private listeners: (() => void)[] = []
  resume = vi.fn(async () => {
    this.setState('running')
  })
  suspend = vi.fn(async () => {
    this.setState('suspended')
  })
  close = vi.fn(async () => {
    this.setState('closed')
  })
  constructor() {
    FakeContext.instances.push(this)
  }
  setState(state: string) {
    this.state = state
    for (const listener of this.listeners) listener()
  }
  addEventListener(_type: string, listener: () => void) {
    this.listeners.push(listener)
  }
  createGain() {
    return new FakeGain(this, 'gain')
  }
  createBiquadFilter() {
    return new FakeFilter(this, 'filter')
  }
  createBufferSource() {
    return new FakeSource(this, 'source')
  }
  createOscillator() {
    return new FakeOscillator(this, 'oscillator')
  }
  createStereoPanner() {
    return new FakePanner(this, 'panner')
  }
  createDelay() {
    return new FakeDelay(this, 'delay')
  }
  createDynamicsCompressor() {
    return new FakeCompressor(this, 'compressor')
  }
  createBuffer(channels: number, length: number, sampleRate: number) {
    return new FakeBuffer(channels, length, sampleRate)
  }
}

const FakeCtor = FakeContext as unknown as AudioContextCtor

/* --- Helpers ------------------------------------------------------------- */

const reaches = (node: FakeNode, target: FakeNode, seen = new Set<FakeNode>()): boolean => {
  if (node === target) return true
  if (seen.has(node)) return false
  seen.add(node)
  for (const next of node.connections) {
    if (next instanceof FakeNode && reaches(next, target, seen)) return true
  }
  return false
}

const ctxOf = (engine: SoundscapeEngine): FakeContext => engine.getContext() as unknown as FakeContext

/** master → fade → limiter → destination */
const busOf = (ctx: FakeContext) => {
  const limiter = ctx.created.find((node) => node instanceof FakeCompressor)!
  const fade = ctx.created.find((node) => node instanceof FakeGain && node.connections.has(limiter)) as FakeGain
  const master = ctx.created.find((node) => node instanceof FakeGain && node.connections.has(fade)) as FakeGain
  return { limiter, fade, master }
}

/** Voice outputs are the gains wired straight into the master bus. */
const voiceOutputs = (ctx: FakeContext): FakeGain[] => {
  const { master } = busOf(ctx)
  return ctx.created.filter((node): node is FakeGain => node instanceof FakeGain && node.connections.has(master))
}

const only = (levels: Parameters<typeof mixFromLevels>[0]): Mix => mixFromLevels(levels, emptyMix())

let engine: SoundscapeEngine

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-20T09:00:00Z'))
  FakeContext.instances = []
  engine = createSoundscapeEngine(() => FakeCtor, mulberry32(7))
})

afterEach(() => {
  engine.dispose()
  vi.useRealTimers()
})

/* --- Tests ---------------------------------------------------------------- */

describe('without Web Audio', () => {
  it('reports itself unsupported and never throws', () => {
    const silent = createSoundscapeEngine(() => undefined)
    expect(silent.isSupported()).toBe(false)
    expect(silent.getSnapshot().supported).toBe(false)
    expect(() => {
      expect(silent.play(only({ rain: 0.5 }), { master: 0.5, timerMinutes: 15 })).toBe(false)
      silent.setChannelVolume('rain', 0.2)
      silent.setChannelOn('wind', true)
      silent.setMaster(0.3)
      silent.setSleepTimer(25)
      silent.pause()
      silent.resume()
      silent.stop()
      silent.tick()
      silent.dispose()
    }).not.toThrow()
    expect(silent.isPlaying()).toBe(false)
  })

  it('leaves the shared engine unsupported in jsdom', () => {
    expect(typeof window.AudioContext).toBe('undefined')
    expect(soundscapeEngine.isSupported()).toBe(false)
    expect(soundscapeEngine.getSnapshot().supported).toBe(false)
    expect(() => soundscapeEngine.play(only({ pink: 0.5 }))).not.toThrow()
    expect(soundscapeEngine.isPlaying()).toBe(false)
  })
})

describe('starting playback', () => {
  it('creates nothing until play is called', () => {
    engine.setMix(only({ rain: 0.5 }))
    expect(engine.getContext()).toBeNull()
    expect(FakeContext.instances).toHaveLength(0)
  })

  it('creates and resumes one context and wires the master bus to the speakers', () => {
    expect(engine.play(only({ pink: 0.5 }))).toBe(true)
    expect(FakeContext.instances).toHaveLength(1)
    const ctx = ctxOf(engine)
    expect(ctx.resume).toHaveBeenCalledTimes(1)
    const { master, fade, limiter } = busOf(ctx)
    expect(reaches(master, ctx.destination)).toBe(true)
    expect(limiter.connections.has(ctx.destination)).toBe(true)
    expect(fade.gain.target).toBe(1)
    expect(engine.isPlaying()).toBe(true)

    engine.pause()
    engine.play()
    expect(FakeContext.instances).toHaveLength(1)
  })

  it('builds a voice only for channels that are on', () => {
    const deepFocus = applyPreset(emptyMix(), findPreset('deep-focus')!)
    engine.play(deepFocus)
    expect(engine.activeVoiceIds()).toEqual(['rain', 'brown'])
    const ctx = ctxOf(engine)
    expect(voiceOutputs(ctx)).toHaveLength(2)
    for (const output of voiceOutputs(ctx)) expect(reaches(output, ctx.destination)).toBe(true)
  })

  it('starts every looping source at a random offset and fades the channel in', () => {
    engine.play(only({ brown: 0.5 }))
    const ctx = ctxOf(engine)
    const loops = ctx.created.filter((node): node is FakeSource => node instanceof FakeSource && node.loop)
    expect(loops).toHaveLength(1)
    expect(loops[0]!.started).not.toBeNull()
    expect(loops[0]!.buffer!.numberOfChannels).toBe(2)
    const [output] = voiceOutputs(ctx)
    expect(output!.gain.value).toBe(0)
    expect(output!.gain.target).toBeCloseTo(sliderToGain(0.5) * CHANNEL_TRIM.brown)
    expect(reaches(loops[0]!, ctx.destination)).toBe(true)
  })
})

describe('channels on and off', () => {
  it('creates connected nodes when a channel turns on while playing', () => {
    engine.play(only({ pink: 0.5 }))
    const ctx = ctxOf(engine)
    const before = ctx.created.length
    engine.setChannelOn('ocean', true)
    const added = ctx.created.slice(before)
    expect(engine.activeVoiceIds()).toEqual(['ocean', 'pink'])
    expect(added.some((node) => node instanceof FakeSource && node.loop)).toBe(true)
    expect(added.some((node) => node instanceof FakeOscillator)).toBe(true)
    const sources = added.filter((node) => node instanceof FakeScheduled)
    for (const source of sources) {
      expect((source as FakeScheduled).started).not.toBeNull()
    }
    const output = added.find((node) => node instanceof FakeGain && node.connections.has(busOf(ctx).master))!
    expect(reaches(output, ctx.destination)).toBe(true)
  })

  it('fades a channel out, then stops and disconnects all its nodes', () => {
    engine.play(only({ pink: 0.5 }))
    const ctx = ctxOf(engine)
    const before = ctx.created.length
    engine.setChannelOn('wind', true)
    const added = ctx.created.slice(before)
    const output = added.find((node) => node instanceof FakeGain && node.connections.has(busOf(ctx).master)) as FakeGain

    engine.setChannelOn('wind', false)
    expect(engine.activeVoiceIds()).toEqual(['pink'])
    expect(output.gain.target).toBe(0)
    expect(added.every((node) => !node.disconnected)).toBe(true)

    vi.advanceTimersByTime(RELEASE_DELAY_MS)
    expect(added.every((node) => node.disconnected)).toBe(true)
    const scheduled = added.filter((node): node is FakeScheduled => node instanceof FakeScheduled)
    expect(scheduled.length).toBeGreaterThan(0)
    expect(scheduled.every((node) => node.stopped)).toBe(true)
  })

  it('stores channel changes while paused and applies them on the next play', () => {
    engine.setChannelOn('fire', true)
    expect(engine.getContext()).toBeNull()
    engine.play()
    expect(engine.activeVoiceIds()).toEqual(['fire'])
  })

  it('builds every channel without throwing', () => {
    const all = only({ rain: 0.5, wind: 0.5, ocean: 0.5, fire: 0.5, crickets: 0.5, drone: 0.5, brown: 0.5, pink: 0.5, white: 0.5 })
    expect(() => engine.play(all)).not.toThrow()
    expect(engine.activeVoiceIds()).toHaveLength(9)
    const ctx = ctxOf(engine)
    for (const output of voiceOutputs(ctx)) expect(reaches(output, ctx.destination)).toBe(true)
    engine.stop()
    vi.advanceTimersByTime(RELEASE_DELAY_MS)
    expect(engine.activeVoiceIds()).toEqual([])
    expect(voiceOutputs(ctx)).toHaveLength(0)
  })
})

describe('random events', () => {
  it('schedules rain droplets inside the lookahead window', () => {
    engine.play(only({ rain: 0.6 }))
    const ctx = ctxOf(engine)
    const oneShots = () => ctx.created.filter((node): node is FakeSource => node instanceof FakeSource && !node.loop)
    const first = oneShots().length
    expect(first).toBeGreaterThan(0)
    for (const shot of oneShots()) {
      expect(shot.started![0]).toBeGreaterThanOrEqual(0)
      expect(shot.started![0]).toBeLessThan(LOOKAHEAD_SECONDS)
    }

    ctx.currentTime = 5
    engine.tick()
    const later = oneShots().slice(first)
    expect(later.length).toBeGreaterThan(0)
    for (const shot of later) {
      expect(shot.started![0]).toBeGreaterThanOrEqual(5)
      expect(shot.started![0]).toBeLessThan(5 + LOOKAHEAD_SECONDS)
    }
  })

  it('releases one-shot nodes when they finish', () => {
    engine.play(only({ fire: 0.6 }))
    const ctx = ctxOf(engine)
    ctx.currentTime = 3
    engine.tick()
    const shot = ctx.created.find((node): node is FakeSource => node instanceof FakeSource && !node.loop)!
    expect(shot).toBeDefined()
    shot.onended!()
    expect(shot.disconnected).toBe(true)
  })

  it('does not schedule while paused', () => {
    engine.play(only({ crickets: 0.6 }))
    engine.pause()
    const ctx = ctxOf(engine)
    const count = ctx.created.length
    ctx.currentTime = 30
    engine.tick()
    vi.advanceTimersByTime(2000)
    expect(ctx.created.length).toBe(count)
  })
})

describe('volume', () => {
  it('glides channel volume with setTargetAtTime', () => {
    engine.play(only({ pink: 0.5 }))
    const ctx = ctxOf(engine)
    const [output] = voiceOutputs(ctx)
    engine.setChannelVolume('pink', 0.25)
    expect(output!.gain.target).toBeCloseTo(sliderToGain(0.25) * CHANNEL_TRIM.pink)
    expect(output!.gain.lastTimeConstant).toBe(VOLUME_TIME_CONSTANT)
    expect(engine.getMix().pink.volume).toBe(0.25)
  })

  it('glides the master volume and clamps it', () => {
    engine.play(only({ pink: 0.5 }), { master: 0.5 })
    const { master } = busOf(ctxOf(engine))
    expect(master.gain.target).toBeCloseTo(0.25)
    engine.setMaster(2)
    expect(master.gain.target).toBe(1)
    expect(master.gain.lastTimeConstant).toBe(VOLUME_TIME_CONSTANT)
  })
})

describe('pause, resume and stop', () => {
  it('fades out, then suspends the context', () => {
    engine.play(only({ pink: 0.5 }))
    const ctx = ctxOf(engine)
    ctx.state = 'running'
    engine.pause()
    expect(engine.isPlaying()).toBe(false)
    expect(busOf(ctx).fade.gain.target).toBe(0)
    expect(ctx.suspend).not.toHaveBeenCalled()
    vi.advanceTimersByTime(SUSPEND_DELAY_MS)
    expect(ctx.suspend).toHaveBeenCalledTimes(1)
  })

  it('keeps voices through a pause so resume is instant', () => {
    engine.play(only({ pink: 0.5, rain: 0.4 }))
    engine.pause()
    expect(engine.activeVoiceIds()).toEqual(['rain', 'pink'])
    engine.resume()
    expect(engine.isPlaying()).toBe(true)
    expect(busOf(ctxOf(engine)).fade.gain.target).toBe(1)
  })

  it('does not suspend if play is pressed again during the fade', () => {
    engine.play(only({ pink: 0.5 }))
    const ctx = ctxOf(engine)
    ctx.state = 'running'
    engine.pause()
    engine.play()
    vi.advanceTimersByTime(SUSPEND_DELAY_MS)
    expect(ctx.suspend).not.toHaveBeenCalled()
  })

  it('stop releases every channel', () => {
    engine.play(only({ pink: 0.5, ocean: 0.5 }))
    engine.stop()
    expect(engine.isPlaying()).toBe(false)
    expect(engine.activeVoiceIds()).toEqual([])
  })

  it('hasStarted stays true through a pause and resets on stop', () => {
    expect(engine.hasStarted()).toBe(false)
    engine.play(only({ pink: 0.5 }))
    engine.pause()
    expect(engine.hasStarted()).toBe(true)
    engine.stop()
    expect(engine.hasStarted()).toBe(false)
  })

  it('treats an iOS interruption as a pause', () => {
    engine.play(only({ pink: 0.5 }))
    ctxOf(engine).setState('interrupted')
    expect(engine.isPlaying()).toBe(false)
  })
})

describe('subscribe', () => {
  it('notifies listeners on changes and stops after unsubscribe', () => {
    const listener = vi.fn()
    const unsubscribe = engine.subscribe(listener)
    engine.play(only({ pink: 0.5 }))
    expect(listener).toHaveBeenCalledTimes(1)
    expect(engine.getSnapshot().playing).toBe(true)
    expect(engine.getSnapshot().title).toBe('Pink noise')

    engine.setChannelOn('rain', true)
    expect(listener).toHaveBeenCalledTimes(2)
    expect(engine.getSnapshot().title).toBe('Rain · Pink noise')

    engine.pause()
    expect(listener).toHaveBeenCalledTimes(3)
    expect(engine.getSnapshot().playing).toBe(false)

    unsubscribe()
    engine.play()
    expect(listener).toHaveBeenCalledTimes(3)
  })

  it('keeps the snapshot reference stable when nothing changed', () => {
    engine.play(only({ pink: 0.5 }))
    const first = engine.getSnapshot()
    engine.setMaster(0.4)
    engine.setChannelVolume('pink', 0.3)
    expect(engine.getSnapshot()).toBe(first)
  })
})

describe('sleep timer', () => {
  it('fades out over the last 10 seconds, then pauses', () => {
    const listener = vi.fn()
    engine.subscribe(listener)
    engine.play(only({ pink: 0.5 }), { timerMinutes: 15 })
    const start = Date.now()
    expect(engine.getSnapshot().endsAt).toBe(start + 15 * 60_000)

    vi.advanceTimersByTime(15 * 60_000 - FADE_OUT_SECONDS * 1000)
    expect(engine.getSnapshot().fading).toBe(true)
    const { fade } = busOf(ctxOf(engine))
    expect(fade.gain.target).toBe(0)
    expect(fade.gain.lastTimeConstant).toBeCloseTo(fadeTimeConstant(FADE_OUT_SECONDS))
    expect(engine.isPlaying()).toBe(true)

    vi.advanceTimersByTime(FADE_OUT_SECONDS * 1000)
    expect(engine.isPlaying()).toBe(false)
    expect(engine.getSnapshot()).toMatchObject({ endsAt: null, pausedRemainingMs: null, fading: false })
  })

  it('re-arms the full timer on the next play after it finishes', () => {
    engine.play(only({ pink: 0.5 }), { timerMinutes: 15 })
    vi.advanceTimersByTime(15 * 60_000)
    expect(engine.isPlaying()).toBe(false)
    engine.play()
    expect(engine.getSnapshot().endsAt).toBe(Date.now() + 15 * 60_000)
  })

  it('freezes the remaining time across a pause', () => {
    engine.play(only({ pink: 0.5 }), { timerMinutes: 25 })
    vi.advanceTimersByTime(5 * 60_000)
    engine.pause()
    expect(engine.getSnapshot().pausedRemainingMs).toBe(20 * 60_000)
    expect(engine.getSnapshot().endsAt).toBeNull()

    vi.advanceTimersByTime(60 * 60_000)
    expect(engine.isPlaying()).toBe(false)
    engine.resume()
    expect(engine.getSnapshot().endsAt).toBe(Date.now() + 20 * 60_000)
    expect(engine.getSnapshot().pausedRemainingMs).toBeNull()
  })

  it('restarts from now when changed while playing, and turns off with 0', () => {
    engine.play(only({ pink: 0.5 }), { timerMinutes: 15 })
    vi.advanceTimersByTime(60_000)
    engine.setSleepTimer(45)
    expect(engine.getSnapshot().endsAt).toBe(Date.now() + 45 * 60_000)
    engine.setSleepTimer(0)
    expect(engine.getSnapshot().endsAt).toBeNull()
    vi.advanceTimersByTime(90 * 60_000)
    expect(engine.isPlaying()).toBe(true)
  })

  it('cancels a fade in progress when the timer changes', () => {
    engine.play(only({ pink: 0.5 }), { timerMinutes: 15 })
    vi.advanceTimersByTime(15 * 60_000 - 5000)
    expect(engine.getSnapshot().fading).toBe(true)
    engine.setSleepTimer(0)
    expect(engine.getSnapshot().fading).toBe(false)
    expect(busOf(ctxOf(engine)).fade.gain.target).toBe(1)
    vi.advanceTimersByTime(60_000)
    expect(engine.isPlaying()).toBe(true)
  })

  it('stop clears the timer', () => {
    engine.play(only({ pink: 0.5 }), { timerMinutes: 15 })
    engine.stop()
    expect(engine.getSnapshot()).toMatchObject({ endsAt: null, pausedRemainingMs: null })
  })
})

describe('media session', () => {
  const handlers = new Map<string, () => void>()
  const session = {
    metadata: null as unknown,
    playbackState: 'none',
    setActionHandler: vi.fn((action: string, handler: () => void) => {
      handlers.set(action, handler)
    }),
  }

  beforeEach(() => {
    handlers.clear()
    Object.defineProperty(navigator, 'mediaSession', { value: session, configurable: true })
    vi.stubGlobal(
      'MediaMetadata',
      class {
        title: string
        constructor(init: { title: string }) {
          this.title = init.title
        }
      },
    )
  })

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'mediaSession')
    vi.unstubAllGlobals()
  })

  it('publishes metadata and wires the OS media keys', () => {
    const mix = only({ ocean: 0.5, wind: 0.3 })
    engine.play(mix)
    expect((session.metadata as { title: string }).title).toBe(describeMix(mix))
    expect(session.playbackState).toBe('playing')
    expect([...handlers.keys()].sort()).toEqual(['pause', 'play', 'stop'])

    handlers.get('pause')!()
    expect(engine.isPlaying()).toBe(false)
    expect(session.playbackState).toBe('paused')

    handlers.get('play')!()
    expect(engine.isPlaying()).toBe(true)

    handlers.get('stop')!()
    expect(session.playbackState).toBe('none')
    expect(session.metadata).toBeNull()
  })
})
