import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import {
  addAttempt,
  addPracticeDay,
  dayKeyFromIso,
  sanitizeHistory,
  type Attempt,
  type PersistedHistory,
} from './model'

export const STORAGE_KEY = 'mock-interview-v1'

interface MockInterviewState extends PersistedHistory {
  recordAttempt: (attempt: Attempt) => void
  clearHistory: () => void
}

export const useMockInterviewStore = create<MockInterviewState>()(
  persist(
    immer((set) => ({
      attempts: [],
      days: [],

      recordAttempt: (attempt) =>
        set((state) => {
          state.attempts = addAttempt(state.attempts, attempt)
          const day = dayKeyFromIso(attempt.date)
          if (day) state.days = addPracticeDay(state.days, day)
        }),

      clearHistory: () =>
        set((state) => {
          state.attempts = []
          state.days = []
        }),
    })),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      // Only the practice history is saved: never recordings or in-progress UI.
      partialize: (state): PersistedHistory => ({ attempts: state.attempts, days: state.days }),
      merge: (persisted, current) => ({ ...current, ...sanitizeHistory(persisted) }),
    },
  ),
)
