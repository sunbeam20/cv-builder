import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEY, defaultData, sanitiseData, useSoundscapeStore } from './store'
import { DEFAULT_MASTER, emptyMix, matchingPresetId } from './model'

beforeEach(() => {
  localStorage.clear()
  useSoundscapeStore.setState(defaultData())
})

const persisted = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as { state: Record<string, unknown>; version: number }

describe('useSoundscapeStore', () => {
  it('persists the mix, volumes, saved mixes and timer under soundscapes-v1', () => {
    const store = useSoundscapeStore.getState()
    store.toggleChannel('ocean')
    store.setChannelVolume('ocean', 0.7)
    store.setMaster(0.6)
    store.setTimerMinutes(45)
    store.saveMix('Waves')

    const saved = persisted()
    expect(saved.version).toBe(1)
    expect(Object.keys(saved.state).sort()).toEqual(['master', 'mix', 'savedMixes', 'timerMinutes'])
    expect(saved.state).toMatchObject({ master: 0.6, timerMinutes: 45 })
    expect((saved.state.mix as Record<string, unknown>).ocean).toEqual({ on: true, volume: 0.7 })
    expect((saved.state.savedMixes as { name: string }[])[0]!.name).toBe('Waves')
  })

  it('never persists playback state', () => {
    useSoundscapeStore.getState().toggleChannel('rain')
    expect(JSON.stringify(persisted())).not.toMatch(/playing/)
  })

  it('applies presets and saved mixes, and rejects unknown ids', () => {
    const store = useSoundscapeStore.getState()
    expect(store.applyPreset('seaside')).toBe(true)
    expect(matchingPresetId(useSoundscapeStore.getState().mix)).toBe('seaside')
    expect(store.applyPreset('nope')).toBe(false)

    store.saveMix('Sea')
    store.applyPreset('pure-noise')
    const id = useSoundscapeStore.getState().savedMixes[0]!.id
    expect(store.applySavedMix(id)).toBe(true)
    expect(matchingPresetId(useSoundscapeStore.getState().mix)).toBe('seaside')
    expect(store.applySavedMix('missing')).toBe(false)
  })

  it('deletes a saved mix and restores it for undo', () => {
    const store = useSoundscapeStore.getState()
    store.saveMix('One')
    store.applyPreset('pure-noise')
    store.saveMix('Two')
    const removed = store.deleteMix(useSoundscapeStore.getState().savedMixes[0]!.id)!
    expect(removed.index).toBe(0)
    expect(useSoundscapeStore.getState().savedMixes.map((item) => item.name)).toEqual(['Two'])
    store.restoreMix(removed.mix, removed.index)
    expect(useSoundscapeStore.getState().savedMixes.map((item) => item.name)).toEqual(['One', 'Two'])
    expect(store.deleteMix('missing')).toBeNull()
  })

  it('ignores timer values that are not offered', () => {
    useSoundscapeStore.getState().setTimerMinutes(33 as never)
    expect(useSoundscapeStore.getState().timerMinutes).toBe(0)
  })
})

describe('sanitiseData', () => {
  it('falls back to defaults for missing or broken data', () => {
    expect(sanitiseData(undefined)).toEqual(defaultData())
    const clean = sanitiseData({ mix: 'x', master: 9, savedMixes: 'nope', timerMinutes: 7 })
    expect(clean.mix).toEqual(emptyMix())
    expect(clean.master).toBe(1)
    expect(clean.savedMixes).toEqual([])
    expect(clean.timerMinutes).toBe(0)
    expect(sanitiseData({}).master).toBe(DEFAULT_MASTER)
  })
})
