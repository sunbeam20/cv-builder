import { describe, expect, it } from 'vitest'
import {
  bandpass,
  brownNoise,
  mulberry32,
  noiseLoop,
  normalisePeak,
  normaliseRms,
  panStereo,
  peak,
  pinkNoise,
  poissonGap,
  renderChirp,
  renderCrackle,
  renderDroplet,
  renderPop,
  rms,
  seamlessLoop,
  whiteNoise,
} from './dsp'
import { CricketStream, PoissonStream, biquadQ } from './voices'

const RATE = 8000

/** Correlation between neighbouring samples: ~0 for white, near 1 for brown. */
const lag1 = (data: Float32Array): number => {
  let num = 0
  let den = 0
  for (let i = 1; i < data.length; i += 1) {
    num += data[i]! * data[i - 1]!
    den += data[i]! * data[i]!
  }
  return num / den
}

describe('mulberry32', () => {
  it('is deterministic for a seed and stays in [0, 1)', () => {
    const a = mulberry32(42)
    const b = mulberry32(42)
    const values = Array.from({ length: 1000 }, () => a())
    expect(values).toEqual(Array.from({ length: 1000 }, () => b()))
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...values)).toBeLessThan(1)
  })
})

describe('noise colours', () => {
  const n = 40_000

  it('white noise is uniform in [-1, 1) and uncorrelated', () => {
    const data = whiteNoise(n, mulberry32(1))
    expect(peak(data)).toBeLessThanOrEqual(1)
    expect(rms(data)).toBeCloseTo(1 / Math.sqrt(3), 1)
    expect(Math.abs(lag1(data))).toBeLessThan(0.05)
  })

  it('pink sits between white and brown in smoothness', () => {
    const white = lag1(whiteNoise(n, mulberry32(2)))
    const pink = lag1(pinkNoise(n, mulberry32(2)))
    const brown = lag1(brownNoise(n, mulberry32(2)))
    expect(pink).toBeGreaterThan(white + 0.3)
    expect(brown).toBeGreaterThan(pink)
    expect(brown).toBeGreaterThan(0.95)
  })

  it('brown noise does not drift away (leaky integrator)', () => {
    const data = brownNoise(200_000, mulberry32(3))
    expect(peak(data)).toBeLessThan(1)
    const mean = data.reduce((sum, x) => sum + x, 0) / data.length
    expect(Math.abs(mean)).toBeLessThan(0.05)
  })
})

describe('levels', () => {
  it('normalises RMS and peak in place', () => {
    const data = whiteNoise(10_000, mulberry32(4))
    normaliseRms(data, 0.25)
    expect(rms(data)).toBeCloseTo(0.25, 5)
    normalisePeak(data, 0.5)
    expect(peak(data)).toBeCloseTo(0.5, 5)
  })

  it('leaves silence untouched', () => {
    const data = new Float32Array(100)
    expect(rms(normaliseRms(data, 0.3))).toBe(0)
    expect(peak(normalisePeak(data, 0.9))).toBe(0)
  })
})

describe('seamlessLoop', () => {
  it('drops the fade tail and joins the end straight onto the start', () => {
    const fade = 4000
    const source = brownNoise(48_000 + fade, mulberry32(5))
    const loop = seamlessLoop(source, fade)
    expect(loop).toHaveLength(48_000)

    let maxStep = 0
    for (let i = 1; i < loop.length; i += 1) maxStep = Math.max(maxStep, Math.abs(loop[i]! - loop[i - 1]!))
    const seam = Math.abs(loop[0]! - loop[loop.length - 1]!)
    expect(seam).toBeLessThanOrEqual(maxStep)
    // Without the cross-fade the jump would be the raw end-to-start gap.
    expect(Math.abs(source[0]! - source[47_999]!)).toBeGreaterThan(seam)
  })

  it('returns a copy when there is nothing to fade', () => {
    const data = new Float32Array([1, 2, 3])
    expect(Array.from(seamlessLoop(data, 0))).toEqual([1, 2, 3])
  })

  it('noiseLoop builds a normalised loop of the requested length', () => {
    const loop = noiseLoop('pink', RATE, mulberry32(6), 2, 0.25, 0.2)
    expect(loop).toHaveLength(2 * RATE)
    expect(rms(loop)).toBeCloseTo(0.2, 4)
  })
})

describe('bandpass', () => {
  it('passes the centre frequency and cuts far-away ones', () => {
    const tone = (f: number) =>
      Float32Array.from({ length: RATE }, (_, i) => Math.sin((2 * Math.PI * f * i) / RATE))
    const centre = rms(bandpass(tone(1000), RATE, 1000, 2).slice(RATE / 2))
    const far = rms(bandpass(tone(100), RATE, 1000, 2).slice(RATE / 2))
    expect(centre).toBeGreaterThan(0.6)
    expect(far).toBeLessThan(centre / 5)
  })
})

describe('panStereo', () => {
  it('keeps power constant across the field', () => {
    const mono = new Float32Array([1])
    for (const pan of [-1, -0.4, 0, 0.7, 1]) {
      const [l, r] = panStereo(mono, pan)
      expect(l[0]! ** 2 + r[0]! ** 2).toBeCloseTo(1, 5)
    }
    const [left, right] = panStereo(mono, -1)
    expect(left[0]).toBeCloseTo(1)
    expect(right[0]).toBeCloseTo(0)
  })
})

describe('one-shots', () => {
  it('renders short, non-silent, peak-limited events', () => {
    const rng = mulberry32(8)
    for (let i = 0; i < 20; i += 1) {
      const drop = renderDroplet(RATE, rng)
      expect(drop).toHaveLength(Math.round(RATE * 0.05))
      expect(peak(drop)).toBeCloseTo(0.9, 5)
      const crackle = renderCrackle(RATE, rng)
      expect(crackle.length).toBeLessThan(RATE * 0.02)
      expect(peak(crackle)).toBeCloseTo(0.9, 5)
      expect(peak(renderPop(RATE, rng))).toBeCloseTo(0.9, 5)
    }
  })

  it('renders a cricket chirp as separate pulses', () => {
    const chirp = renderChirp(48_000, { frequency: 4500, pulses: 3, pulseMs: 16, gapMs: 13 })
    expect(peak(chirp)).toBeCloseTo(0.8, 5)
    const gapStart = Math.round(0.016 * 48_000) + 10
    const gap = chirp.slice(gapStart, gapStart + 400)
    expect(peak(gap)).toBe(0)
  })
})

describe('event streams', () => {
  it('poissonGap averages 1 / rate', () => {
    const rng = mulberry32(9)
    let sum = 0
    for (let i = 0; i < 20_000; i += 1) sum += poissonGap(4, rng)
    expect(sum / 20_000).toBeCloseTo(0.25, 1)
    expect(poissonGap(0, rng)).toBe(Number.POSITIVE_INFINITY)
  })

  it('PoissonStream schedules each event once, in order, inside the window', () => {
    const times: number[] = []
    const stream = new PoissonStream(10, mulberry32(10), (t) => times.push(t))
    for (let now = 0; now < 60; now += 0.25) stream.run(now + 1.2, now)
    expect(times.length).toBeGreaterThan(500)
    expect(times.length).toBeLessThan(700)
    for (let i = 1; i < times.length; i += 1) expect(times[i]!).toBeGreaterThan(times[i - 1]!)
  })

  it('PoissonStream restarts from the present after falling behind', () => {
    const times: number[] = []
    const stream = new PoissonStream(10, mulberry32(11), (t) => times.push(t))
    stream.run(1, 0)
    times.length = 0
    stream.run(101, 100)
    expect(times.every((t) => t >= 100 && t < 101)).toBe(true)
  })

  it('CricketStream chirps on a steady beat with rests between phrases', () => {
    const times: number[] = []
    const stream = new CricketStream(0.8, mulberry32(12), (t) => times.push(t))
    for (let now = 0; now < 300; now += 0.25) stream.run(now + 1.2, now)
    const gaps = times.slice(1).map((t, i) => t - times[i]!)
    const beats = gaps.filter((gap) => gap < 1)
    expect(beats.length).toBeGreaterThan(gaps.length * 0.8)
    for (const beat of beats) expect(beat).toBeGreaterThan(0.8 * 0.93)
    expect(gaps.some((gap) => gap > 2)).toBe(true)
  })
})

describe('biquadQ', () => {
  it('converts linear Q to dB for lowpass and highpass only', () => {
    expect(biquadQ('lowpass', Math.SQRT1_2)).toBeCloseTo(-3.01, 2)
    expect(biquadQ('highpass', 1)).toBe(0)
    expect(biquadQ('bandpass', 4)).toBe(4)
    expect(Number.isFinite(biquadQ('lowpass', 0))).toBe(true)
  })
})
