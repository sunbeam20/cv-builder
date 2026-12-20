import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import { clampQuality, createEntry, type SleepEntry } from './model'

export const STORAGE_KEY = 'sleep-tracker-v1'

interface SleepState {
  entries: SleepEntry[]
  addEntry: (input: { date: string; bed: string; wake: string; quality: number; note?: string }) => boolean
  updateEntry: (id: string, patch: Partial<Pick<SleepEntry, 'date' | 'bed' | 'wake' | 'quality' | 'note'>>) => void
  removeEntry: (id: string) => void
  /** Puts a deleted entry back exactly as it was; false if that date was logged again meanwhile. */
  restoreEntry: (entry: SleepEntry) => boolean
  clearAll: () => void
}

export const useSleepStore = create<SleepState>()(
  persist(
    immer((set) => ({
      entries: [],

      addEntry: (input) => {
        let added = false
        set((state) => {
          if (state.entries.some((entry) => entry.date === input.date)) return
          state.entries.push(createEntry(input))
          state.entries.sort((a, b) => b.date.localeCompare(a.date))
          added = true
        })
        return added
      },

      updateEntry: (id, patch) =>
        set((state) => {
          const entry = state.entries.find((item) => item.id === id)
          if (!entry) return
          if (patch.date !== undefined && patch.date !== entry.date) {
            if (state.entries.some((item) => item.date === patch.date)) return
            entry.date = patch.date
            state.entries.sort((a, b) => b.date.localeCompare(a.date))
          }
          if (patch.bed !== undefined) entry.bed = patch.bed.trim()
          if (patch.wake !== undefined) entry.wake = patch.wake.trim()
          if (patch.quality !== undefined) entry.quality = clampQuality(patch.quality)
          if (patch.note !== undefined) entry.note = patch.note.trim()
        }),

      removeEntry: (id) =>
        set((state) => {
          const index = state.entries.findIndex((item) => item.id === id)
          if (index !== -1) state.entries.splice(index, 1)
        }),

      restoreEntry: (entry) => {
        let restored = false
        set((state) => {
          if (state.entries.some((item) => item.id === entry.id || item.date === entry.date)) return
          state.entries.push({ ...entry })
          state.entries.sort((a, b) => b.date.localeCompare(a.date))
          restored = true
        })
        return restored
      },

      clearAll: () =>
        set((state) => {
          state.entries = []
        }),
    })),
    { name: STORAGE_KEY, storage: createJSONStorage(() => localStorage), version: 1 },
  ),
)
