import { describe, expect, it } from 'vitest'
import {
  CHANNELS,
  CHANNEL_IDS,
  FADE_OUT_SECONDS,
  MAX_NAME_LENGTH,
  MAX_SAVED_MIXES,
  PRESETS,
  TIMER_OPTIONS,
  activeChannelIds,
  applyPreset,
  channelMeta,
  clampVolume,
  cleanMixName,
  deleteSavedMix,
  describeMix,
  emptyMix,
  fadeLevelAt,
  fadeStartDelayMs,
  fadeTimeConstant,
  findPreset,
  formatRemaining,
  initialMix,
  isFadingOut,
  isSilent,
  isTimerOption,
  levelsMatch,
  levelsOf,
  matchingPresetId,
  matchingSavedMixId,
  mixFromLevels,
  normaliseMix,
  normaliseSavedMixes,
  remainingMs,
  restoreSavedMix,
  saveMix,
  setChannelOn,
  setChannelVolume,
  sliderToGain,
  timerDurationMs,
  timerLabel,
  toggleChannel,
  type SavedMix,
} from './model'

describe('channels', () => {
  it('offers at least six unique channels with labels and sensible defaults', () => {
    expect(CHANNELS.length).toBeGreaterThanOrEqual(6)
    expect(new Set(CHANNEL_IDS).size).toBe(CHANNELS.length)
    for (const channel of CHANNELS) {
      expect(channel.label).not.toBe('')
      expect(channel.defaultVolume).toBeGreaterThan(0)
      expect(channel.defaultVolume).toBeLessThanOrEqual(1)
    }
    expect(channelMeta('fire').label).toBe('Fireplace')
  })

  it('includes the core ambiences and noise colours', () => {
    for (const id of ['rain', 'wind', 'ocean', 'fire', 'brown', 'pink', 'white'] as const) {
      expect(CHANNEL_IDS).toContain(id)
    }
  })
})

describe('volume maths', () => {
  it('clamps to 0–1 and treats junk as 0', () => {
    expect(clampVolume(1.4)).toBe(1)
    expect(clampVolume(-2)).toBe(0)
    expect(clampVolume('0.5')).toBe(0.5)
    expect(clampVolume(Number.NaN)).toBe(0)
    expect(clampVolume(undefined)).toBe(0)
  })

  it('maps the slider on a square curve', () => {
    expect(sliderToGain(0)).toBe(0)
    expect(sliderToGain(0.5)).toBe(0.25)
    expect(sliderToGain(1)).toBe(1)
    expect(sliderToGain(3)).toBe(1)
  })
})

describe('mix helpers', () => {
  it('starts with every channel off at its default volume', () => {
    const mix = emptyMix()
    expect(activeChannelIds(mix)).toEqual([])
    expect(isSilent(mix)).toBe(true)
    expect(mix.white.volume).toBe(channelMeta('white').defaultVolume)
  })

  it('toggles and sets channels without mutating the input', () => {
    const base = emptyMix()
    const on = toggleChannel(base, 'rain')
    expect(on.rain.on).toBe(true)
    expect(base.rain.on).toBe(false)
    expect(toggleChannel(on, 'rain').rain.on).toBe(false)
    expect(setChannelOn(base, 'wind', true).wind.on).toBe(true)

    const louder = setChannelVolume(on, 'rain', 0.9)
    expect(louder.rain).toEqual({ on: true, volume: 0.9 })
    expect(on.rain.volume).toBe(channelMeta('rain').defaultVolume)
    expect(setChannelVolume(on, 'rain', 7).rain.volume).toBe(1)
  })

  it('is silent when channels are on but at zero', () => {
    expect(isSilent(setChannelVolume(setChannelOn(emptyMix(), 'pink', true), 'pink', 0))).toBe(true)
    expect(isSilent(setChannelOn(emptyMix(), 'pink', true))).toBe(false)
  })

  it('converts between mixes and compact levels', () => {
    const base = setChannelVolume(emptyMix(), 'ocean', 0.9)
    const mix = mixFromLevels({ rain: 0.4, brown: 2 }, base)
    expect(activeChannelIds(mix)).toEqual(['rain', 'brown'])
    expect(mix.brown.volume).toBe(1)
    // Channels left out turn off but keep their previous volume.
    expect(mix.ocean).toEqual({ on: false, volume: 0.9 })
    expect(levelsOf(mix)).toEqual({ rain: 0.4, brown: 1 })
  })

  it('compares levels with a small tolerance', () => {
    expect(levelsMatch({ rain: 0.5 }, { rain: 0.505 })).toBe(true)
    expect(levelsMatch({ rain: 0.5 }, { rain: 0.6 })).toBe(false)
    expect(levelsMatch({ rain: 0.5 }, { rain: 0.5, wind: 0.2 })).toBe(false)
    expect(levelsMatch({}, {})).toBe(true)
  })

  it('describes a mix for titles', () => {
    expect(describeMix(emptyMix())).toBe('Silence')
    expect(describeMix(mixFromLevels({ rain: 0.5, brown: 0.5 }))).toBe('Rain · Brown noise')
    expect(describeMix(mixFromLevels({ rain: 0.5, wind: 0.5, ocean: 0.5, fire: 0.5, pink: 0.5 }))).toBe(
      'Rain · Wind · Ocean +2',
    )
    expect(describeMix(mixFromLevels({ rain: 0, wind: 0.5 }))).toBe('Wind')
  })

  it('rebuilds a valid mix from untrusted data', () => {
    expect(normaliseMix(null)).toEqual(emptyMix())
    const mix = normaliseMix({ rain: { on: true, volume: 3 }, wind: { on: 'yes' }, bogus: { on: true }, fire: 4 })
    expect(mix.rain).toEqual({ on: true, volume: 1 })
    expect(mix.wind).toEqual({ on: false, volume: channelMeta('wind').defaultVolume })
    expect(Object.keys(mix).sort()).toEqual([...CHANNEL_IDS].sort())
  })
})

describe('presets', () => {
  it('ships the five named presets with valid levels', () => {
    expect(PRESETS.map((preset) => preset.name)).toEqual(['Deep focus', 'Rainy night', 'Seaside', 'Cosy fire', 'Pure noise'])
    for (const preset of PRESETS) {
      const ids = Object.keys(preset.levels)
      expect(ids.length).toBeGreaterThan(0)
      for (const id of ids) expect(CHANNEL_IDS).toContain(id)
    }
  })

  it.each([
    ['deep-focus', ['rain', 'brown']],
    ['rainy-night', ['rain', 'wind']],
    ['seaside', ['wind', 'ocean']],
    ['cosy-fire', ['rain', 'fire']],
    ['pure-noise', ['pink']],
  ])('%s turns on exactly %j', (id, channels) => {
    const mix = applyPreset(mixFromLevels({ white: 0.5, drone: 0.5 }), findPreset(id)!)
    expect(activeChannelIds(mix)).toEqual(channels)
    expect(matchingPresetId(mix)).toBe(id)
  })

  it('keeps the background sounds lower than the lead', () => {
    expect(findPreset('deep-focus')!.levels.rain!).toBeLessThan(findPreset('deep-focus')!.levels.brown!)
    expect(findPreset('rainy-night')!.levels.wind!).toBeLessThan(findPreset('rainy-night')!.levels.rain!)
    expect(findPreset('cosy-fire')!.levels.rain!).toBeLessThan(findPreset('cosy-fire')!.levels.fire!)
  })

  it('stops matching once the mix is changed', () => {
    const mix = applyPreset(emptyMix(), findPreset('seaside')!)
    expect(matchingPresetId(setChannelVolume(mix, 'ocean', 0.2))).toBeNull()
    expect(matchingPresetId(setChannelOn(mix, 'fire', true))).toBeNull()
    expect(findPreset('nope')).toBeUndefined()
  })

  it('starts first-time visitors on Deep focus', () => {
    expect(matchingPresetId(initialMix())).toBe('deep-focus')
  })
})

describe('saved mixes', () => {
  const mix = mixFromLevels({ rain: 0.6, wind: 0.2 })

  it('cleans names', () => {
    expect(cleanMixName('  Late   night  ')).toBe('Late night')
    expect(cleanMixName('x'.repeat(100))).toHaveLength(MAX_NAME_LENGTH)
  })

  it('creates a mix with its levels', () => {
    const result = saveMix([], 'Late night', mix, { id: 'a', now: 1 })
    expect(result.status).toBe('created')
    expect(result.list).toEqual([{ id: 'a', name: 'Late night', levels: { rain: 0.6, wind: 0.2 }, createdAt: 1 }])
    expect(result.saved).toEqual(result.list[0])
  })

  it('names an unnamed mix after its channels', () => {
    expect(saveMix([], '   ', mix).saved!.name).toBe('Rain · Wind')
  })

  it('updates an existing mix with the same name, ignoring case', () => {
    const first = saveMix([], 'Evening', mix, { id: 'a', now: 1 }).list
    const result = saveMix(first, 'evening', mixFromLevels({ ocean: 0.5 }), { id: 'b' })
    expect(result.status).toBe('updated')
    expect(result.list).toHaveLength(1)
    expect(result.list[0]).toMatchObject({ id: 'a', name: 'evening', levels: { ocean: 0.5 }, createdAt: 1 })
  })

  it('refuses silent mixes and full lists', () => {
    expect(saveMix([], 'Nothing', emptyMix()).status).toBe('empty')
    const full: SavedMix[] = Array.from({ length: MAX_SAVED_MIXES }, (_, i) => ({
      id: String(i),
      name: `Mix ${i}`,
      levels: { pink: 0.5 },
      createdAt: i,
    }))
    const result = saveMix(full, 'One more', mix)
    expect(result.status).toBe('full')
    expect(result.list).toBe(full)
  })

  it('deletes and restores at the original position', () => {
    let list = saveMix([], 'A', mix, { id: 'a' }).list
    list = saveMix(list, 'B', mix, { id: 'b' }).list
    list = saveMix(list, 'C', mix, { id: 'c' }).list
    const removed = list[1]!
    const without = deleteSavedMix(list, 'b')
    expect(without.map((item) => item.id)).toEqual(['a', 'c'])
    expect(restoreSavedMix(without, removed, 1).map((item) => item.id)).toEqual(['a', 'b', 'c'])
    expect(restoreSavedMix(list, removed, 0)).toBe(list)
    expect(restoreSavedMix(without, removed, 99).map((item) => item.id)).toEqual(['a', 'c', 'b'])
  })

  it('finds the saved mix that matches the current mix', () => {
    const list = saveMix([], 'Mine', mix, { id: 'm' }).list
    expect(matchingSavedMixId(mix, list)).toBe('m')
    expect(matchingSavedMixId(emptyMix(), list)).toBeNull()
  })

  it('drops invalid saved mixes from storage', () => {
    const clean = normaliseSavedMixes([
      { id: 'ok', name: '  Good ', levels: { rain: 0.5, bogus: 1 }, createdAt: 5 },
      { id: 'empty', name: 'No levels', levels: {} },
      { name: 'No id', levels: { rain: 0.5 } },
      'junk',
    ])
    expect(clean).toEqual([{ id: 'ok', name: 'Good', levels: { rain: 0.5 }, createdAt: 5 }])
    expect(normaliseSavedMixes('nope')).toEqual([])
  })
})

describe('sleep timer', () => {
  it('offers never, 15, 25, 45, 60 and 90 minutes', () => {
    expect([...TIMER_OPTIONS]).toEqual([0, 15, 25, 45, 60, 90])
    expect(isTimerOption(25)).toBe(true)
    expect(isTimerOption(30)).toBe(false)
    expect(timerLabel(0)).toBe('Never')
    expect(timerLabel(45)).toBe('45 min')
  })

  it('converts minutes and computes the time left', () => {
    expect(timerDurationMs(25)).toBe(1_500_000)
    expect(timerDurationMs(-1)).toBe(0)
    expect(remainingMs(10_000, 4_000)).toBe(6_000)
    expect(remainingMs(10_000, 12_000)).toBe(0)
  })

  it('formats the countdown, rounding up', () => {
    expect(formatRemaining(25 * 60_000)).toBe('25:00')
    expect(formatRemaining(245_001)).toBe('4:06')
    expect(formatRemaining(90 * 60_000)).toBe('1:30:00')
    expect(formatRemaining(400)).toBe('0:01')
    expect(formatRemaining(-5)).toBe('0:00')
  })
})

describe('fade maths', () => {
  it('starts the fade 10 seconds before the end', () => {
    expect(FADE_OUT_SECONDS).toBe(10)
    expect(fadeStartDelayMs(15 * 60_000)).toBe(15 * 60_000 - 10_000)
    expect(fadeStartDelayMs(4_000)).toBe(0)
  })

  it('knows when the fade is under way', () => {
    expect(isFadingOut(10_000)).toBe(true)
    expect(isFadingOut(10_001)).toBe(false)
    expect(isFadingOut(0)).toBe(false)
  })

  it('uses five time constants so the fade is inaudible by the end', () => {
    expect(fadeTimeConstant(10)).toBe(2)
    expect(fadeLevelAt(0)).toBe(1)
    expect(fadeLevelAt(2)).toBeCloseTo(Math.exp(-1))
    expect(fadeLevelAt(FADE_OUT_SECONDS)).toBeLessThan(0.01)
    expect(fadeLevelAt(5)).toBeGreaterThan(fadeLevelAt(6))
  })

  it('never divides by zero', () => {
    expect(fadeTimeConstant(0)).toBeGreaterThan(0)
    expect(Number.isFinite(fadeLevelAt(1, 0))).toBe(true)
  })
})
