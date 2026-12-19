/**
 * Pure sample generators for Focus Soundscapes. Everything returns plain
 * Float32Arrays so it can be tested without an AudioContext; the engine copies
 * the results into AudioBuffers once per session.
 */

/** Returns a float in [0, 1). */
export type Rng = () => number

/** Small seeded PRNG so tests (and tuning sessions) are repeatable. */
export const mulberry32 = (seed: number): Rng => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const between = (rng: Rng, min: number, max: number): number => min + rng() * (max - min)

/** Exponential gap for a Poisson process with `ratePerSecond` events per second. */
export const poissonGap = (ratePerSecond: number, rng: Rng): number => {
  if (ratePerSecond <= 0) return Number.POSITIVE_INFINITY
  return -Math.log(1 - rng()) / ratePerSecond
}

/* --- Noise -------------------------------------------------------------- */

export type NoiseColour = 'white' | 'pink' | 'brown'

export const whiteNoise = (length: number, rng: Rng): Float32Array => {
  const out = new Float32Array(length)
  for (let i = 0; i < length; i += 1) out[i] = rng() * 2 - 1
  return out
}

/** Paul Kellet's refined pink filter: −3 dB/octave, flat to within ±0.05 dB. */
export const pinkNoise = (length: number, rng: Rng): Float32Array => {
  const out = new Float32Array(length)
  let b0 = 0
  let b1 = 0
  let b2 = 0
  let b3 = 0
  let b4 = 0
  let b5 = 0
  let b6 = 0
  for (let i = 0; i < length; i += 1) {
    const w = rng() * 2 - 1
    b0 = 0.99886 * b0 + w * 0.0555179
    b1 = 0.99332 * b1 + w * 0.0750759
    b2 = 0.969 * b2 + w * 0.153852
    b3 = 0.8665 * b3 + w * 0.3104856
    b4 = 0.55 * b4 + w * 0.5329522
    b5 = -0.7616 * b5 - w * 0.016898
    out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362
    b6 = w * 0.115926
  }
  return out
}

/** Leaky-integrated white noise: −6 dB/octave without drifting off to DC. */
export const brownNoise = (length: number, rng: Rng): Float32Array => {
  const out = new Float32Array(length)
  let last = 0
  for (let i = 0; i < length; i += 1) {
    const w = rng() * 2 - 1
    last = (last + 0.02 * w) / 1.02
    out[i] = last
  }
  return out
}

export const noise = (colour: NoiseColour, length: number, rng: Rng): Float32Array => {
  if (colour === 'pink') return pinkNoise(length, rng)
  if (colour === 'brown') return brownNoise(length, rng)
  return whiteNoise(length, rng)
}

export const rms = (data: Float32Array): number => {
  if (data.length === 0) return 0
  let sum = 0
  for (let i = 0; i < data.length; i += 1) sum += data[i]! * data[i]!
  return Math.sqrt(sum / data.length)
}

export const peak = (data: Float32Array): number => {
  let max = 0
  for (let i = 0; i < data.length; i += 1) max = Math.max(max, Math.abs(data[i]!))
  return max
}

/** Scale in place so the RMS equals `target`. Silent input is left alone. */
export const normaliseRms = (data: Float32Array, target: number): Float32Array => {
  const level = rms(data)
  if (level > 0) {
    const scale = target / level
    for (let i = 0; i < data.length; i += 1) data[i] = data[i]! * scale
  }
  return data
}

/** Scale in place so the largest sample equals `target`. */
export const normalisePeak = (data: Float32Array, target: number): Float32Array => {
  const level = peak(data)
  if (level > 0) {
    const scale = target / level
    for (let i = 0; i < data.length; i += 1) data[i] = data[i]! * scale
  }
  return data
}

/**
 * Turn `length + fade` samples into a `length`-sample buffer that loops
 * without a click: the tail beyond `length` is cross-faded (equal power)
 * into the head, so the last sample flows straight into the first.
 */
export const seamlessLoop = (data: Float32Array, fade: number): Float32Array => {
  const length = data.length - fade
  if (fade <= 0 || length <= fade) return data.slice()
  const out = data.slice(0, length)
  for (let i = 0; i < fade; i += 1) {
    const a = i / fade
    out[i] = data[i]! * Math.sqrt(a) + data[length + i]! * Math.sqrt(1 - a)
  }
  return out
}

/** A loopable, RMS-normalised noise loop of `seconds` (plus a hidden cross-fade). */
export const noiseLoop = (
  colour: NoiseColour,
  sampleRate: number,
  rng: Rng,
  seconds = 6,
  fadeSeconds = 0.5,
  targetRms = 0.25,
): Float32Array => {
  const length = Math.round(seconds * sampleRate)
  const fade = Math.round(fadeSeconds * sampleRate)
  return normaliseRms(seamlessLoop(noise(colour, length + fade, rng), fade), targetRms)
}

/* --- Filters for pre-rendering ------------------------------------------ */

/** RBJ band-pass (0 dB peak), applied in place. */
export const bandpass = (data: Float32Array, sampleRate: number, frequency: number, q: number): Float32Array => {
  const f = Math.min(frequency, sampleRate * 0.45)
  const w0 = (2 * Math.PI * f) / sampleRate
  const alpha = Math.sin(w0) / (2 * q)
  const a0 = 1 + alpha
  const b0 = alpha / a0
  const b2 = -alpha / a0
  const a1 = (-2 * Math.cos(w0)) / a0
  const a2 = (1 - alpha) / a0
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < data.length; i += 1) {
    const x = data[i]!
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
    data[i] = y
  }
  return data
}

/** Equal-power pan; −1 is hard left, +1 hard right. */
export const panStereo = (mono: Float32Array, pan: number): [Float32Array, Float32Array] => {
  const angle = ((Math.min(1, Math.max(-1, pan)) + 1) * Math.PI) / 4
  const left = new Float32Array(mono.length)
  const right = new Float32Array(mono.length)
  const l = Math.cos(angle)
  const r = Math.sin(angle)
  for (let i = 0; i < mono.length; i += 1) {
    left[i] = mono[i]! * l
    right[i] = mono[i]! * r
  }
  return [left, right]
}

/* --- One-shot events ---------------------------------------------------- */

/**
 * A rain droplet: mostly short band-passed noise ticks (rain on leaves and
 * roofs), sometimes a rising sine "plink" (a drop landing in a puddle).
 */
export const renderDroplet = (sampleRate: number, rng: Rng): Float32Array => {
  const out = new Float32Array(Math.round(sampleRate * 0.05))
  if (rng() < 0.75) {
    const tau = between(rng, 0.0012, 0.0037) * sampleRate
    for (let i = 0; i < out.length; i += 1) out[i] = (rng() * 2 - 1) * Math.exp(-i / tau)
    bandpass(out, sampleRate, between(rng, 1800, 6000), between(rng, 1.2, 2.7))
  } else {
    const f0 = Math.min(between(rng, 1100, 2700), sampleRate * 0.3)
    const rise = between(rng, 1.4, 1.9)
    const sweep = between(rng, 0.02, 0.035) * sampleRate
    const decay = between(rng, 0.005, 0.011) * sampleRate
    const attack = 0.0004 * sampleRate
    let phase = 0
    for (let i = 0; i < out.length; i += 1) {
      const f = f0 * (1 + (rise - 1) * Math.min(i / sweep, 1))
      phase += (2 * Math.PI * f) / sampleRate
      out[i] = Math.sin(phase) * (1 - Math.exp(-i / attack)) * Math.exp(-i / decay) * 0.6
    }
  }
  return normalisePeak(out, 0.9)
}

/** A fire crackle: one to three sub-millisecond clicks, high-passed for snap. */
export const renderCrackle = (sampleRate: number, rng: Rng): Float32Array => {
  const out = new Float32Array(Math.round(sampleRate * 0.012))
  const clicks = 1 + Math.floor(rng() * 3)
  for (let c = 0; c < clicks; c += 1) {
    const start = Math.floor(rng() * out.length * 0.5)
    const tau = Math.max(between(rng, 0.0002, 0.0008) * sampleRate, 0.5)
    const amp = between(rng, 0.5, 1)
    for (let i = start; i < out.length; i += 1) out[i] = out[i]! + (rng() * 2 - 1) * amp * Math.exp(-(i - start) / tau)
  }
  for (let i = out.length - 1; i > 0; i -= 1) out[i] = out[i]! - 0.85 * out[i - 1]!
  return normalisePeak(out, 0.9)
}

/** A larger wood pop: a resonant noise burst with a small low thump. */
export const renderPop = (sampleRate: number, rng: Rng): Float32Array => {
  const out = new Float32Array(Math.round(sampleRate * 0.04))
  const tau = between(rng, 0.002, 0.005) * sampleRate
  for (let i = 0; i < out.length; i += 1) out[i] = (rng() * 2 - 1) * Math.exp(-i / tau)
  bandpass(out, sampleRate, between(rng, 500, 1400), 3)
  const thump = between(rng, 120, 200)
  const thumpDecay = 0.008 * sampleRate
  for (let i = 0; i < out.length; i += 1) {
    out[i] = out[i]! + 0.3 * Math.sin((2 * Math.PI * thump * i) / sampleRate) * Math.exp(-i / thumpDecay)
  }
  return normalisePeak(out, 0.9)
}

export interface ChirpOptions {
  frequency: number
  pulses?: number
  pulseMs?: number
  gapMs?: number
}

/** A cricket chirp: a short train of sine pulses with a soft sin² envelope. */
export const renderChirp = (
  sampleRate: number,
  { frequency, pulses = 3, pulseMs = 16, gapMs = 13 }: ChirpOptions,
): Float32Array => {
  const f = Math.min(frequency, sampleRate * 0.4)
  const pulseLength = Math.round((pulseMs / 1000) * sampleRate)
  const period = Math.round(((pulseMs + gapMs) / 1000) * sampleRate)
  const out = new Float32Array(period * pulses + Math.round(0.01 * sampleRate))
  for (let p = 0; p < pulses; p += 1) {
    const amp = 1 - p * 0.12
    const start = p * period
    for (let i = 0; i < pulseLength; i += 1) {
      const env = Math.sin((Math.PI * i) / pulseLength) ** 2
      const t = (start + i) / sampleRate
      out[start + i] = amp * env * (Math.sin(2 * Math.PI * f * t) + 0.12 * Math.sin(4 * Math.PI * f * t))
    }
  }
  return normalisePeak(out, 0.8)
}
