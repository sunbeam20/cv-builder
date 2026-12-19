import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import { currentStreak, dateKey, isDateKey, puzzleNumber, sanitizeHistory, type DailyEntry } from './progress'

export const STORAGE_KEY = 'bullet-challenge-v1'

export interface Draft {
  date: string
  text: string
}

export interface PracticeStats {
  played: number
  best: number
}

interface PersistedDaily {
  history: DailyEntry[]
  draft: Draft
  practice: PracticeStats
}

interface DailyState extends PersistedDaily {
  setDraft: (date: string, text: string) => void
  /** Records a daily answer. Returns false if that day is already locked. */
  submitDaily: (entry: DailyEntry) => boolean
  recordPractice: (score: number) => void
}

const clampScore = (value: number): number => Math.min(100, Math.max(0, Math.round(Number.isFinite(value) ? value : 0)))

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const sanitizeDraft = (value: unknown): Draft =>
  isRecord(value) && isDateKey(value.date) && typeof value.text === 'string'
    ? { date: value.date, text: value.text }
    : { date: '', text: '' }

const sanitizePractice = (value: unknown): PracticeStats => {
  if (!isRecord(value)) return { played: 0, best: 0 }
  const played = typeof value.played === 'number' && Number.isFinite(value.played) ? Math.max(0, Math.round(value.played)) : 0
  const best = typeof value.best === 'number' ? clampScore(value.best) : 0
  return { played, best }
}

export const useDailyStore = create<DailyState>()(
  persist(
    immer((set, get) => ({
      history: [],
      draft: { date: '', text: '' },
      practice: { played: 0, best: 0 },

      setDraft: (date, text) =>
        set((state) => {
          state.draft = { date, text }
        }),

      submitDaily: (entry) => {
        if (!isDateKey(entry.date) || get().history.some((item) => item.date === entry.date)) return false
        set((state) => {
          state.history.push({ ...entry, score: clampScore(entry.score) })
          state.history.sort((a, b) => a.date.localeCompare(b.date))
          if (state.draft.date === entry.date) state.draft = { date: '', text: '' }
        })
        return true
      },

      recordPractice: (score) =>
        set((state) => {
          state.practice.played += 1
          state.practice.best = Math.max(state.practice.best, clampScore(score))
        }),
    })),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      partialize: (state): PersistedDaily => ({ history: state.history, draft: state.draft, practice: state.practice }),
      // Stored data is user-editable: keep only well-formed fields.
      merge: (persisted, current) => {
        const saved = isRecord(persisted) ? persisted : {}
        return {
          ...current,
          history: sanitizeHistory(saved.history),
          draft: sanitizeDraft(saved.draft),
          practice: sanitizePractice(saved.practice),
        }
      },
    },
  ),
)

export interface DailyProgress {
  number: number
  playedToday: boolean
  todayScore: number | null
  streak: number
}

type StorageLike = Pick<Storage, 'getItem'>

const browserStorage = (): StorageLike | null => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/**
 * Today's puzzle number and the player's progress, for the homepage tile.
 * Reads the persisted store directly, so the tool doesn't need to load.
 * Returns null when storage or its JSON is unreadable.
 */
export function readDailyProgress(storage?: StorageLike | null, date: Date = new Date()): DailyProgress | null {
  const number = puzzleNumber(date)
  const source = storage === undefined ? browserStorage() : storage
  if (!source) return null
  try {
    const raw = source.getItem(STORAGE_KEY)
    if (raw === null) return { number, playedToday: false, todayScore: null, streak: 0 }
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !isRecord(parsed.state)) return null
    const history = sanitizeHistory(parsed.state.history)
    const today = history.find((entry) => entry.date === dateKey(date))
    return {
      number,
      playedToday: Boolean(today),
      todayScore: today ? today.score : null,
      streak: currentStreak(
        history.map((entry) => entry.date),
        date,
      ),
    }
  } catch {
    return null
  }
}
