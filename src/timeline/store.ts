import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import {
  SAMPLE_HEADLINE,
  SAMPLE_NAME,
  currentYearMonth,
  newEntry,
  sampleEntries,
  sortEntries,
  type EntryKind,
  type SizeId,
  type ThemeId,
  type TimelineEntry,
} from './model'

export const STORAGE_KEY = 'career-timeline-v1'

interface TimelineData {
  name: string
  headline: string
  entries: TimelineEntry[]
  theme: ThemeId
  size: SizeId
}

interface TimelineState extends TimelineData {
  setName: (name: string) => void
  setHeadline: (headline: string) => void
  /** Adds an entry starting this month and returns its id. */
  addEntry: (kind: EntryKind) => string
  updateEntry: (id: string, patch: Partial<Omit<TimelineEntry, 'id'>>) => void
  removeEntry: (id: string) => void
  /** Re-sorts entries by start date. */
  sortEntries: () => void
  clearEntries: () => void
  /** Replaces the entries; name and headline change only when given non-empty. */
  replaceAll: (data: { name?: string; headline?: string; entries: TimelineEntry[] }) => void
  loadSample: () => void
  setTheme: (theme: ThemeId) => void
  setSize: (size: SizeId) => void
}

export const initialTimelineData = (): TimelineData => ({
  name: '',
  headline: '',
  entries: [],
  theme: 'indigo',
  size: 'square',
})

export const useTimelineStore = create<TimelineState>()(
  persist(
    immer((set) => ({
      ...initialTimelineData(),

      setName: (name) =>
        set((state) => {
          state.name = name
        }),

      setHeadline: (headline) =>
        set((state) => {
          state.headline = headline
        }),

      addEntry: (kind) => {
        const entry = newEntry(kind, currentYearMonth())
        set((state) => {
          state.entries = sortEntries([...state.entries, entry])
        })
        return entry.id
      },

      updateEntry: (id, patch) =>
        set((state) => {
          const entry = state.entries.find((item) => item.id === id)
          if (!entry) return
          Object.assign(entry, patch)
          if (entry.kind === 'milestone') entry.end = ''
        }),

      removeEntry: (id) =>
        set((state) => {
          state.entries = state.entries.filter((item) => item.id !== id)
        }),

      sortEntries: () =>
        set((state) => {
          const sorted = sortEntries(state.entries)
          if (sorted.some((entry, index) => entry.id !== state.entries[index]?.id)) state.entries = sorted
        }),

      clearEntries: () =>
        set((state) => {
          state.entries = []
        }),

      replaceAll: ({ name, headline, entries }) =>
        set((state) => {
          if (name?.trim()) state.name = name.trim()
          if (headline?.trim()) state.headline = headline.trim()
          state.entries = sortEntries(entries)
        }),

      loadSample: () =>
        set((state) => {
          if (!state.name.trim()) state.name = SAMPLE_NAME
          if (!state.headline.trim()) state.headline = SAMPLE_HEADLINE
          state.entries = sampleEntries()
        }),

      setTheme: (theme) =>
        set((state) => {
          state.theme = theme
        }),

      setSize: (size) =>
        set((state) => {
          state.size = size
        }),
    })),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      partialize: (state): TimelineData => ({
        name: state.name,
        headline: state.headline,
        entries: state.entries,
        theme: state.theme,
        size: state.size,
      }),
    },
  ),
)
