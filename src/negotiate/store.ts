import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import {
  STYLE_OPTIONS,
  choose,
  defaultSetup,
  isCurrency,
  isStyle,
  resultFromOutcome,
  start,
  styleStats,
  type NegotiationState,
  type ResultRecord,
  type Setup,
  type StyleOption,
} from './model'
import { STORAGE_KEY } from './summary'

export { STORAGE_KEY, readNegotiationSummary } from './summary'

/** Oldest results are dropped past this many. */
export const MAX_RESULTS = 50

export interface ChooseResult {
  ended: boolean
  /** The game just set a new best gain against this recruiter style. */
  newBest: boolean
}

interface NegotiationStore {
  setup: Setup
  results: ResultRecord[]
  /** The conversation in progress. Not persisted: a reload starts a fresh call. */
  game: NegotiationState | null
  setSetup: (patch: Partial<Setup>) => void
  startGame: (random?: () => number) => void
  makeChoice: (choiceId: string) => ChooseResult
  quitGame: () => void
  clearResults: () => void
}

const uid = (): string => Math.random().toString(36).slice(2, 11)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const GRADES = ['A', 'B', 'C', 'D', 'F']

const isResult = (value: unknown): value is ResultRecord =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  isStyle(value.style) &&
  isCurrency(value.currency) &&
  typeof value.gainPct === 'number' &&
  Number.isFinite(value.gainPct) &&
  typeof value.gain === 'number' &&
  typeof value.value === 'number' &&
  typeof value.initialBase === 'number' &&
  typeof value.rescinded === 'boolean' &&
  GRADES.includes(value.grade as string)

/** Keeps only well-formed saved data, so a hand-edited or stale entry can't break the page. */
const sanitizeSetup = (value: unknown): Setup => {
  const fallback = defaultSetup()
  if (!isRecord(value)) return fallback
  return {
    role: typeof value.role === 'string' ? value.role.slice(0, 80) : fallback.role,
    base: typeof value.base === 'number' && Number.isFinite(value.base) && value.base >= 0 ? value.base : fallback.base,
    currency: isCurrency(value.currency) ? value.currency : fallback.currency,
    style: STYLE_OPTIONS.includes(value.style as StyleOption) ? (value.style as StyleOption) : fallback.style,
  }
}

export const useNegotiationStore = create<NegotiationStore>()(
  persist(
    immer((set, get) => ({
      setup: defaultSetup(),
      results: [],
      game: null,

      setSetup: (patch) =>
        set((state) => {
          Object.assign(state.setup, patch)
        }),

      startGame: (random = Math.random) => {
        const game = start(get().setup, random)
        set((state) => {
          state.game = game
        })
      },

      makeChoice: (choiceId) => {
        const { game, results } = get()
        if (!game || game.ended) return { ended: false, newBest: false }
        const next = choose(game, choiceId)
        if (next === game) return { ended: false, newBest: false }
        if (!next.ended || !next.outcome) {
          set((state) => {
            state.game = next
          })
          return { ended: false, newBest: false }
        }

        const record = resultFromOutcome(next, next.outcome, uid(), Date.now())
        const previous = styleStats(results).find((stat) => stat.style === record.style)?.best ?? null
        const newBest = !record.rescinded && (previous === null || record.gainPct > previous.gainPct)
        set((state) => {
          state.game = next
          state.results.push(record)
          if (state.results.length > MAX_RESULTS) state.results.splice(0, state.results.length - MAX_RESULTS)
        })
        return { ended: true, newBest }
      },

      quitGame: () =>
        set((state) => {
          state.game = null
        }),

      clearResults: () =>
        set((state) => {
          state.results = []
        }),
    })),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      partialize: (state) => ({ setup: state.setup, results: state.results }),
      merge: (persisted, current) => {
        const saved = isRecord(persisted) ? persisted : {}
        const results = Array.isArray(saved.results) ? saved.results.filter(isResult).slice(-MAX_RESULTS) : []
        return { ...current, setup: sanitizeSetup(saved.setup), results }
      },
    },
  ),
)
