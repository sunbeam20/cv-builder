/**
 * Web Audio graphs for each Focus Soundscapes channel. Every sound is built
 * from generated noise loops, biquad filters, gains, slow oscillators used as
 * LFOs, and short pre-rendered one-shots fired by a lookahead scheduler.
 */
import type { ChannelId } from './model'
import {
  between,
  noiseLoop,
  panStereo,
  poissonGap,
  renderChirp,
  renderCrackle,
  renderDroplet,
  renderPop,
  type NoiseColour,
  type Rng,
} from './dsp'

/**
 * Per-channel loudness trim applied on top of the slider gain. Balanced with
 * an offline K-weighted (LUFS-style) measurement so every channel sits near
 * −27 LUFS at a 50% slider; crickets and drone sit ~3–4 dB lower as beds and
 * white noise 1 dB lower because it is the harshest. Fine-tune by ear.
 */
export const CHANNEL_TRIM: Record<ChannelId, number> = {
  rain: 1.26,
  wind: 1.41,
  ocean: 1.13,
  fire: 1.16,
  crickets: 1.76,
  drone: 0.52,
  brown: 0.6,
  pink: 0.52,
  white: 0.54,
}

/** Loops are this long (plus a hidden cross-fade); long enough not to hear the repeat. */
const NOISE_LOOP_SECONDS = 6

/** Something that fires random one-shots ahead of time. */
export interface EventStream {
  /** Schedule every event that starts before `until` (audio-clock seconds). */
  run(until: number, now: number): void
}

export interface Voice {
  id: ChannelId
  /** The channel's volume stage; the engine fades this in and out. */
  output: GainNode
  /** Every node to disconnect when the channel is released. */
  nodes: AudioNode[]
  /** Looping sources and LFO oscillators to stop on release. */
  sources: AudioScheduledSourceNode[]
  streams: EventStream[]
}

/* --- Shared buffers ------------------------------------------------------ */

const DROPLET_VARIANTS = 12
const CRACKLE_VARIANTS = 10
const POP_VARIANTS = 6
const CRICKETS = [
  { frequency: 4300, pan: -0.55, period: 0.82, level: 0.55 },
  { frequency: 4720, pan: 0.5, period: 0.64, level: 0.4 },
  { frequency: 4050, pan: 0.1, period: 1.07, level: 0.28 },
] as const

/**
 * Lazily renders and caches the buffers a context needs: stereo noise loops
 * (independent left/right noise for width) and pre-panned one-shot variants.
 */
export class SoundBank {
  private readonly noiseCache = new Map<NoiseColour, AudioBuffer>()
  private readonly eventCache = new Map<string, AudioBuffer[]>()
  private readonly ctx: BaseAudioContext
  private readonly rng: Rng

  constructor(ctx: BaseAudioContext, rng: Rng) {
    this.ctx = ctx
    this.rng = rng
  }

  noise(colour: NoiseColour): AudioBuffer {
    let buffer = this.noiseCache.get(colour)
    if (!buffer) {
      const rate = this.ctx.sampleRate
      buffer = this.stereo(
        noiseLoop(colour, rate, this.rng, NOISE_LOOP_SECONDS),
        noiseLoop(colour, rate, this.rng, NOISE_LOOP_SECONDS),
      )
      this.noiseCache.set(colour, buffer)
    }
    return buffer
  }

  droplets(): AudioBuffer[] {
    return this.events('droplet', DROPLET_VARIANTS, 0.8, () => renderDroplet(this.ctx.sampleRate, this.rng))
  }

  crackles(): AudioBuffer[] {
    return this.events('crackle', CRACKLE_VARIANTS, 0.5, () => renderCrackle(this.ctx.sampleRate, this.rng))
  }

  pops(): AudioBuffer[] {
    return this.events('pop', POP_VARIANTS, 0.4, () => renderPop(this.ctx.sampleRate, this.rng))
  }

  chirps(): AudioBuffer[] {
    let list = this.eventCache.get('chirp')
    if (!list) {
      list = CRICKETS.map((cricket) => {
        const mono = renderChirp(this.ctx.sampleRate, { frequency: cricket.frequency })
        return this.stereo(...panStereo(mono, cricket.pan))
      })
      this.eventCache.set('chirp', list)
    }
    return list
  }

  private events(key: string, count: number, spread: number, render: () => Float32Array): AudioBuffer[] {
    let list = this.eventCache.get(key)
    if (!list) {
      list = Array.from({ length: count }, () => this.stereo(...panStereo(render(), between(this.rng, -spread, spread))))
      this.eventCache.set(key, list)
    }
    return list
  }

  private stereo(left: Float32Array, right: Float32Array): AudioBuffer {
    const buffer = this.ctx.createBuffer(2, left.length, this.ctx.sampleRate)
    buffer.getChannelData(0).set(left)
    buffer.getChannelData(1).set(right)
    return buffer
  }
}

/* --- Event streams ------------------------------------------------------- */

/** Random events at an average `rate` per second (exponential gaps). */
export class PoissonStream implements EventStream {
  private next = Number.NEGATIVE_INFINITY
  private readonly rate: number
  private readonly rng: Rng
  private readonly fire: (when: number) => void

  constructor(rate: number, rng: Rng, fire: (when: number) => void) {
    this.rate = rate
    this.rng = rng
    this.fire = fire
  }

  run(until: number, now: number): void {
    // First run, or the scheduler fell behind: restart from the present.
    if (this.next < now) this.next = now + poissonGap(this.rate, this.rng)
    while (this.next < until) {
      this.fire(this.next)
      this.next += poissonGap(this.rate, this.rng)
    }
  }
}

/** A cricket: chirps on a steady (slightly jittered) beat, in phrases with rests. */
export class CricketStream implements EventStream {
  private next = Number.NEGATIVE_INFINITY
  private phraseEnds = 0
  private readonly period: number
  private readonly rng: Rng
  private readonly fire: (when: number) => void

  constructor(period: number, rng: Rng, fire: (when: number) => void) {
    this.period = period
    this.rng = rng
    this.fire = fire
  }

  run(until: number, now: number): void {
    if (this.next < now) {
      this.next = now + this.rng() * this.period * 2
      this.phraseEnds = this.next + between(this.rng, 6, 20)
    }
    while (this.next < until) {
      if (this.next >= this.phraseEnds) {
        this.next += between(this.rng, 2, 8)
        this.phraseEnds = this.next + between(this.rng, 6, 20)
        continue
      }
      this.fire(this.next)
      this.next += this.period * between(this.rng, 0.94, 1.06)
    }
  }
}

/* --- Graph helpers ------------------------------------------------------- */

interface Kit {
  ctx: BaseAudioContext
  bank: SoundBank
  rng: Rng
  out: GainNode
  gain(value: number): GainNode
  filter(type: BiquadFilterType, frequency: number, q?: number): BiquadFilterNode
  /** A looping noise source, already started at a random offset. */
  loop(colour: NoiseColour): AudioBufferSourceNode
  /** A started oscillator. */
  osc(type: OscillatorType, frequency: number): OscillatorNode
  /** Adds `depth × sine(rate)` onto `param`. Returns the oscillator so it can drive more params. */
  lfo(rate: number, depth: number, param: AudioParam): OscillatorNode
  /** Route an existing oscillator into another param with its own depth. */
  modulate(source: AudioNode, depth: number, param: AudioParam): GainNode
  panner(pan: number): AudioNode
  delay(seconds: number): DelayNode
  chain(...nodes: AudioNode[]): void
  stream(stream: EventStream): void
}

/** Play a buffer once at `when`; its nodes disconnect themselves when done. */
export const playOneShot = (
  ctx: BaseAudioContext,
  buffer: AudioBuffer,
  destination: AudioNode,
  when: number,
  level: number,
  playbackRate = 1,
): void => {
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = playbackRate
  const amp = ctx.createGain()
  amp.gain.value = level
  source.connect(amp)
  amp.connect(destination)
  source.onended = () => {
    source.disconnect()
    amp.disconnect()
  }
  source.start(when)
}

const pick = <T,>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)]!

/**
 * The builders speak in ordinary (linear) Q. Web Audio reads Q for lowpass
 * and highpass filters as a resonance in dB, so convert for those two:
 * Q 0.707 → −3 dB, a flat Butterworth corner with no bump.
 */
export const biquadQ = (type: BiquadFilterType, q: number): number =>
  type === 'lowpass' || type === 'highpass' ? 20 * Math.log10(Math.max(q, 0.0001)) : q

const makeKit = (ctx: BaseAudioContext, bank: SoundBank, rng: Rng, voice: Voice): Kit => {
  const track = <T extends AudioNode>(node: T): T => {
    voice.nodes.push(node)
    return node
  }
  const kit: Kit = {
    ctx,
    bank,
    rng,
    out: voice.output,
    gain: (value) => {
      const node = track(ctx.createGain())
      node.gain.value = value
      return node
    },
    filter: (type, frequency, q = 0.707) => {
      const node = track(ctx.createBiquadFilter())
      node.type = type
      node.frequency.value = frequency
      node.Q.value = biquadQ(type, q)
      return node
    },
    loop: (colour) => {
      const node = track(ctx.createBufferSource())
      const buffer = bank.noise(colour)
      node.buffer = buffer
      node.loop = true
      node.start(ctx.currentTime, rng() * buffer.duration)
      voice.sources.push(node)
      return node
    },
    osc: (type, frequency) => {
      const node = track(ctx.createOscillator())
      node.type = type
      node.frequency.value = frequency
      node.start(ctx.currentTime)
      voice.sources.push(node)
      return node
    },
    lfo: (rate, depth, param) => {
      const node = kit.osc('sine', rate)
      kit.modulate(node, depth, param)
      return node
    },
    modulate: (source, depth, param) => {
      const amount = kit.gain(depth)
      source.connect(amount)
      amount.connect(param)
      return amount
    },
    panner: (pan) => {
      if (typeof ctx.createStereoPanner !== 'function') return kit.gain(1)
      const node = track(ctx.createStereoPanner())
      node.pan.value = pan
      return node
    },
    delay: (seconds) => {
      const node = track(ctx.createDelay(Math.max(1, seconds * 2)))
      node.delayTime.value = seconds
      return node
    },
    chain: (...nodes) => {
      for (let i = 0; i < nodes.length - 1; i += 1) nodes[i]!.connect(nodes[i + 1]!)
    },
    stream: (stream) => {
      voice.streams.push(stream)
    },
  }
  return kit
}

/* --- Channels ------------------------------------------------------------ */

/**
 * Rain: a pink-noise hiss (450 Hz–7 kHz) with a slow intensity drift, a soft
 * brown-noise body for weight, and ~14 droplets a second at random levels,
 * pitches and stereo positions.
 */
const buildRain = (kit: Kit): void => {
  const hiss = kit.gain(0.55)
  kit.chain(kit.loop('pink'), kit.filter('highpass', 450, 0.6), kit.filter('lowpass', 7000, 0.5), hiss, kit.out)
  kit.lfo(0.045, 0.12, hiss.gain)

  kit.chain(kit.loop('brown'), kit.filter('lowpass', 320, 0.5), kit.gain(0.3), kit.out)

  const drops = kit.gain(0.5)
  drops.connect(kit.out)
  const buffers = kit.bank.droplets()
  kit.stream(
    new PoissonStream(14, kit.rng, (when) =>
      playOneShot(kit.ctx, pick(buffers, kit.rng), drops, when, between(kit.rng, 0.12, 0.7), between(kit.rng, 0.8, 1.25)),
    ),
  )
}

/**
 * Wind: pink noise through a band-pass whose centre wanders (0.06 Hz and
 * 0.017 Hz LFOs) and whose level swells with a 0.11 Hz gust LFO. A quiet,
 * resonant whistle band and a low rumble follow the same gusts.
 */
const buildWind = (kit: Kit): void => {
  const body = kit.filter('bandpass', 430, 0.9)
  const level = kit.gain(0.85)
  kit.chain(kit.loop('pink'), body, level, kit.out)
  kit.lfo(0.06, 220, body.frequency)
  kit.lfo(0.017, 110, body.frequency)

  const gust = kit.osc('sine', 0.11)
  kit.modulate(gust, 0.35, level.gain)

  const whistle = kit.filter('bandpass', 900, 6)
  const whistleLevel = kit.gain(0.05)
  kit.chain(kit.loop('white'), whistle, whistleLevel, kit.out)
  kit.lfo(0.08, 320, whistle.frequency)
  kit.modulate(gust, 0.035, whistleLevel.gain)

  const rumble = kit.gain(0.3)
  kit.chain(kit.loop('brown'), kit.filter('lowpass', 180, 0.5), rumble, kit.out)
  kit.modulate(gust, 0.15, rumble.gain)
}

/**
 * Ocean: low-passed brown noise whose level and cutoff both rise with a
 * 0.09 Hz swell (one wave every ~11 s), plus a pink-noise "wash" band driven
 * by the same swell delayed 1.6 s, so the foam trails each wave. A 0.021 Hz
 * LFO varies the size of the waves.
 */
const buildOcean = (kit: Kit): void => {
  const swell = kit.osc('sine', 0.09)

  const cutoff = kit.filter('lowpass', 600, 0.5)
  const body = kit.gain(0.55)
  kit.chain(kit.loop('brown'), cutoff, body, kit.out)
  kit.modulate(swell, 0.42, body.gain)
  kit.modulate(swell, 420, cutoff.frequency)
  kit.lfo(0.021, 0.12, body.gain)

  const wash = kit.gain(0.16)
  kit.chain(kit.loop('pink'), kit.filter('bandpass', 1800, 0.5), wash, kit.out)
  const trail = kit.delay(1.6)
  swell.connect(trail)
  kit.modulate(trail, 0.15, wash.gain)
}

/**
 * Fireplace: a brown-noise roar below 350 Hz that flickers (0.23 Hz and
 * 0.07 Hz LFOs), a faint high hiss, clusters of 1–5 tiny crackles about 1.6
 * times a second, and an occasional resonant wood pop.
 */
const buildFire = (kit: Kit): void => {
  const roar = kit.gain(0.7)
  kit.chain(kit.loop('brown'), kit.filter('lowpass', 350, 0.7), roar, kit.out)
  kit.lfo(0.23, 0.1, roar.gain)
  kit.lfo(0.07, 0.1, roar.gain)

  kit.chain(kit.loop('white'), kit.filter('bandpass', 2800, 0.7), kit.gain(0.02), kit.out)

  const crackleBus = kit.gain(0.6)
  crackleBus.connect(kit.out)
  const crackles = kit.bank.crackles()
  const pops = kit.bank.pops()
  kit.stream(
    new PoissonStream(1.6, kit.rng, (when) => {
      const count = 1 + Math.floor(kit.rng() * 5)
      let at = when
      for (let i = 0; i < count; i += 1) {
        playOneShot(kit.ctx, pick(crackles, kit.rng), crackleBus, at, between(kit.rng, 0.15, 0.85), between(kit.rng, 0.8, 1.3))
        at += between(kit.rng, 0.008, 0.07)
      }
    }),
  )
  kit.stream(
    new PoissonStream(0.3, kit.rng, (when) =>
      playOneShot(kit.ctx, pick(pops, kit.rng), crackleBus, when, between(kit.rng, 0.3, 0.8), between(kit.rng, 0.85, 1.15)),
    ),
  )
}

/**
 * Night crickets: three crickets at different pitches, positions and tempos,
 * each singing in 6–20 s phrases with 2–8 s rests, over a faint low-passed
 * pink-noise "night air" bed.
 */
const buildCrickets = (kit: Kit): void => {
  kit.chain(kit.loop('pink'), kit.filter('lowpass', 700, 0.5), kit.gain(0.07), kit.out)

  const chirps = kit.bank.chirps()
  CRICKETS.forEach((cricket, index) => {
    const bus = kit.gain(cricket.level)
    bus.connect(kit.out)
    kit.stream(
      new CricketStream(cricket.period, kit.rng, (when) =>
        playOneShot(kit.ctx, chirps[index]!, bus, when, between(kit.rng, 0.75, 1), between(kit.rng, 0.98, 1.02)),
      ),
    )
  })
}

/**
 * Drone: an open fifth on A (110 Hz sine pair 0.35 Hz apart for a slow beat,
 * a 165 Hz triangle and a quiet 220 Hz sine), panned slightly apart, through
 * a low-pass whose cutoff drifts with a 0.035 Hz LFO, breathing at 0.05 Hz.
 */
const buildDrone = (kit: Kit): void => {
  const tone = kit.filter('lowpass', 700, 0.4)
  const breath = kit.gain(0.5)
  kit.chain(tone, breath, kit.out)
  kit.lfo(0.035, 250, tone.frequency)
  kit.lfo(0.05, 0.12, breath.gain)

  const partials: [OscillatorType, number, number, number][] = [
    ['sine', 110, 0.5, -0.3],
    ['sine', 110.35, 0.5, 0.3],
    ['triangle', 165, 0.22, 0.15],
    ['sine', 220.4, 0.12, -0.15],
  ]
  for (const [type, frequency, level, pan] of partials) {
    kit.chain(kit.osc(type, frequency), kit.gain(level), kit.panner(pan), tone)
  }
}

const buildBrown = (kit: Kit): void => kit.chain(kit.loop('brown'), kit.out)

const buildPink = (kit: Kit): void => kit.chain(kit.loop('pink'), kit.out)

/** White noise, with the top octave softened so it is less harsh. */
const buildWhite = (kit: Kit): void => kit.chain(kit.loop('white'), kit.filter('lowpass', 12000, 0.5), kit.out)

const BUILDERS: Record<ChannelId, (kit: Kit) => void> = {
  rain: buildRain,
  wind: buildWind,
  ocean: buildOcean,
  fire: buildFire,
  crickets: buildCrickets,
  drone: buildDrone,
  brown: buildBrown,
  pink: buildPink,
  white: buildWhite,
}

/**
 * Build a channel's graph into a fresh output gain (starting silent) and
 * connect it to `destination`. The caller fades `voice.output` up.
 */
export const createVoice = (
  ctx: BaseAudioContext,
  bank: SoundBank,
  rng: Rng,
  id: ChannelId,
  destination: AudioNode,
): Voice => {
  const output = ctx.createGain()
  output.gain.value = 0
  const voice: Voice = { id, output, nodes: [], sources: [], streams: [] }
  BUILDERS[id](makeKit(ctx, bank, rng, voice))
  output.connect(destination)
  return voice
}

/** Stop every source and disconnect every node of a voice. Safe to call twice. */
export const disposeVoice = (voice: Voice): void => {
  for (const source of voice.sources) {
    try {
      source.stop()
    } catch {
      /* already stopped */
    }
  }
  for (const node of voice.nodes) {
    try {
      node.disconnect()
    } catch {
      /* already disconnected */
    }
  }
  try {
    voice.output.disconnect()
  } catch {
    /* already disconnected */
  }
  voice.sources = []
  voice.nodes = []
  voice.streams = []
}
