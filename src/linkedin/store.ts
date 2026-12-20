import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import { emptyProfile, type LinkedinProfile } from './model'

export const STORAGE_KEY = 'linkedin-optimizer-v1'

interface LinkedinState {
  profile: LinkedinProfile
  patchProfile: (patch: Partial<LinkedinProfile>) => void
}

const FIELDS = ['headline', 'about', 'skills'] as const

export const useLinkedinStore = create<LinkedinState>()(
  persist(
    immer((set) => ({
      profile: emptyProfile(),
      patchProfile: (patch) =>
        set((state) => {
          Object.assign(state.profile, patch)
        }),
    })),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      partialize: (state) => ({ profile: state.profile }),
      // Keep only well-formed text fields from a saved (or restored) profile.
      merge: (persisted, current) => {
        const saved = (persisted as { profile?: Record<string, unknown> } | null | undefined)?.profile
        const profile = { ...current.profile }
        for (const field of FIELDS) {
          if (typeof saved?.[field] === 'string') profile[field] = saved[field]
        }
        return { ...current, profile }
      },
    },
  ),
)
