import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import {
  DEFAULT_SETTINGS,
  IDLE_TIMER,
  advanceTimer,
  createSession,
  normaliseTimer,
  pauseTimer,
  resetTimer,
  startTimer,
  type CompletedPhase,
  type FocusSession,
  type FocusSettings,
  type Phase,
  type TimerState,
} from './model'

export const STORAGE_KEY = 'focus-timer-v1'

interface FocusData {
  sessions: FocusSession[]
  settings: FocusSettings
  timer: TimerState
}

interface FocusState extends FocusData {
  addSession: (phase: Phase, minutes: number) => void
  updateSettings: (patch: Partial<FocusSettings>) => void
  /** Empties the history and returns what was removed, for undo. */
  clearSessions: () => FocusSession[]
  /** Put cleared sessions back (sessions already present are kept once). */
  restoreSessions: (sessions: FocusSession[]) => void
  /** Complete any phase that has ended, logging finished focus blocks once. */
  tick: (now?: number) => CompletedPhase[]
  start: (now?: number) => void
  pause: (now?: number) => void
  reset: () => void
}

/** Fill gaps in older saves (no timer, missing settings) with defaults. */
const mergePersisted = (persisted: unknown, current: FocusState): FocusState => {
  const saved = (persisted && typeof persisted === 'object' ? persisted : {}) as Partial<Record<keyof FocusData, unknown>>
  return {
    ...current,
    sessions: Array.isArray(saved.sessions) ? (saved.sessions as FocusSession[]) : current.sessions,
    settings: {
      ...DEFAULT_SETTINGS,
      ...(saved.settings && typeof saved.settings === 'object' ? (saved.settings as Partial<FocusSettings>) : {}),
    },
    timer: normaliseTimer(saved.timer),
  }
}

export const useFocusStore = create<FocusState>()(
  persist(
    immer((set, get) => ({
      sessions: [],
      settings: DEFAULT_SETTINGS,
      timer: IDLE_TIMER,
      addSession: (phase, minutes) =>
        set((state) => {
          state.sessions.push(createSession(phase, minutes))
        }),
      updateSettings: (patch) =>
        set((state) => {
          Object.assign(state.settings, patch)
        }),
      clearSessions: () => {
        const removed = get().sessions
        set((state) => {
          state.sessions = []
        })
        return removed
      },
      restoreSessions: (sessions) =>
        set((state) => {
          const restored = new Set(sessions.map((session) => session.id))
          state.sessions = [...sessions, ...state.sessions.filter((session) => !restored.has(session.id))]
        }),
      tick: (now = Date.now()) => {
        const { timer, completed } = advanceTimer(get().timer, get().settings, now)
        if (completed.length === 0) return completed
        set((state) => {
          state.timer = timer
          for (const done of completed) {
            if (done.phase === 'work') state.sessions.push(createSession('work', done.minutes, new Date(done.endedAt)))
          }
        })
        return completed
      },
      start: (now = Date.now()) =>
        set((state) => {
          state.timer = startTimer(get().timer, get().settings, now)
        }),
      pause: (now = Date.now()) =>
        set((state) => {
          state.timer = pauseTimer(get().timer, now)
        }),
      reset: () =>
        set((state) => {
          state.timer = resetTimer(get().timer)
        }),
    })),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      merge: (persisted, current) => mergePersisted(persisted, current),
    },
  ),
)
