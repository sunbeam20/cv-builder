import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import {
  DEFAULT_MASTER,
  applyPreset,
  clampVolume,
  deleteSavedMix,
  findPreset,
  initialMix,
  isTimerOption,
  mixFromLevels,
  normaliseMix,
  normaliseSavedMixes,
  restoreSavedMix,
  saveMix,
  setChannelVolume,
  toggleChannel,
  type ChannelId,
  type Mix,
  type SaveResult,
  type SavedMix,
  type TimerMinutes,
} from './model'

export const STORAGE_KEY = 'soundscapes-v1'

/** Everything that is persisted. Playback state lives in the engine, never here. */
export interface SoundscapeData {
  mix: Mix
  master: number
  savedMixes: SavedMix[]
  timerMinutes: TimerMinutes
}

interface SoundscapeState extends SoundscapeData {
  toggleChannel: (id: ChannelId) => void
  setChannelVolume: (id: ChannelId, volume: number) => void
  setMaster: (volume: number) => void
  /** Returns false for an unknown preset id. */
  applyPreset: (presetId: string) => boolean
  /** Returns false when the saved mix no longer exists. */
  applySavedMix: (id: string) => boolean
  saveMix: (name: string) => SaveResult
  /** Removes a saved mix and returns it with its old position, for undo. */
  deleteMix: (id: string) => { mix: SavedMix; index: number } | null
  restoreMix: (mix: SavedMix, index: number) => void
  setTimerMinutes: (minutes: TimerMinutes) => void
}

export const defaultData = (): SoundscapeData => ({
  mix: initialMix(),
  master: DEFAULT_MASTER,
  savedMixes: [],
  timerMinutes: 0,
})

/** Rebuild valid state from whatever was in localStorage. */
export const sanitiseData = (value: unknown): SoundscapeData => {
  const base = defaultData()
  if (!value || typeof value !== 'object') return base
  const data = value as Partial<Record<keyof SoundscapeData, unknown>>
  return {
    mix: data.mix === undefined ? base.mix : normaliseMix(data.mix),
    master: data.master === undefined ? base.master : clampVolume(data.master),
    savedMixes: normaliseSavedMixes(data.savedMixes),
    timerMinutes: isTimerOption(data.timerMinutes) ? data.timerMinutes : base.timerMinutes,
  }
}

export const useSoundscapeStore = create<SoundscapeState>()(
  persist(
    immer((set, get) => ({
      ...defaultData(),

      toggleChannel: (id) =>
        set((state) => {
          state.mix = toggleChannel(get().mix, id)
        }),

      setChannelVolume: (id, volume) =>
        set((state) => {
          state.mix = setChannelVolume(get().mix, id, volume)
        }),

      setMaster: (volume) =>
        set((state) => {
          state.master = clampVolume(volume)
        }),

      applyPreset: (presetId) => {
        const preset = findPreset(presetId)
        if (!preset) return false
        set((state) => {
          state.mix = applyPreset(get().mix, preset)
        })
        return true
      },

      applySavedMix: (id) => {
        const saved = get().savedMixes.find((item) => item.id === id)
        if (!saved) return false
        set((state) => {
          state.mix = mixFromLevels(saved.levels, get().mix)
        })
        return true
      },

      saveMix: (name) => {
        const result = saveMix(get().savedMixes, name, get().mix)
        if (result.status === 'created' || result.status === 'updated') {
          set((state) => {
            state.savedMixes = result.list
          })
        }
        return result
      },

      deleteMix: (id) => {
        const list = get().savedMixes
        const index = list.findIndex((item) => item.id === id)
        if (index === -1) return null
        const mix = list[index]!
        set((state) => {
          state.savedMixes = deleteSavedMix(list, id)
        })
        return { mix, index }
      },

      restoreMix: (mix, index) =>
        set((state) => {
          state.savedMixes = restoreSavedMix(get().savedMixes, mix, index)
        }),

      setTimerMinutes: (minutes) =>
        set((state) => {
          if (isTimerOption(minutes)) state.timerMinutes = minutes
        }),
    })),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      partialize: (state): SoundscapeData => ({
        mix: state.mix,
        master: state.master,
        savedMixes: state.savedMixes,
        timerMinutes: state.timerMinutes,
      }),
      merge: (persisted, current) => ({ ...current, ...sanitiseData(persisted) }),
    },
  ),
)
