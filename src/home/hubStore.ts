import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { JourneyId } from './journeys'

export const STORAGE_KEY = 'hub-prefs-v1'
const MAX_RECENTS = 6

interface HubState {
  recents: string[]
  favourites: string[]
  /** Every tool slug ever opened in this browser; ticks off guided-path steps. */
  visited: string[]
  /** The guided path picked under "What brings you here?", if any. */
  journey: JourneyId | null
  recordRecent: (slug: string) => void
  recordVisit: (slug: string) => void
  toggleFavourite: (slug: string) => void
  setJourney: (journey: JourneyId | null) => void
}

/**
 * Per-browser hub preferences: the tools you opened most recently, the ones
 * you pinned, and your guided path. Persisted locally, never synced anywhere.
 * New fields fall back to their defaults for data saved before they existed.
 */
export const useHubStore = create<HubState>()(
  persist(
    (set) => ({
      recents: [],
      favourites: [],
      visited: [],
      journey: null,

      recordRecent: (slug) =>
        set((state) => ({
          recents: [slug, ...state.recents.filter((item) => item !== slug)].slice(0, MAX_RECENTS),
        })),

      recordVisit: (slug) =>
        set((state) => (state.visited.includes(slug) ? state : { visited: [...state.visited, slug] })),

      toggleFavourite: (slug) =>
        set((state) => ({
          favourites: state.favourites.includes(slug)
            ? state.favourites.filter((item) => item !== slug)
            : [slug, ...state.favourites],
        })),

      setJourney: (journey) => set({ journey }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
    },
  ),
)
