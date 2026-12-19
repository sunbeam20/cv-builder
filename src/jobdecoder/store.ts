import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'

export const STORAGE_KEY = 'job-decoder-v1'

interface JobDecoderState {
  /** The pasted ad: the only thing that is persisted. */
  text: string
  setText: (text: string) => void
  clear: () => void
}

export const useJobDecoderStore = create<JobDecoderState>()(
  persist(
    immer((set) => ({
      text: '',
      setText: (text) =>
        set((state) => {
          state.text = text
        }),
      clear: () =>
        set((state) => {
          state.text = ''
        }),
    })),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      partialize: (state) => ({ text: state.text }),
      merge: (persisted, current) => {
        const text = (persisted as { text?: unknown } | null | undefined)?.text
        return { ...current, text: typeof text === 'string' ? text : current.text }
      },
    },
  ),
)

const defaultStorage = (): Pick<Storage, 'getItem'> | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/**
 * Peek at the saved state without loading the tool, e.g. for a "continue" hint
 * on the hub. Returns null when nothing usable is stored.
 */
export function readJobDecoderSummary(
  storage: Pick<Storage, 'getItem'> | null = defaultStorage(),
): { decoded: boolean } | null {
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const state = (parsed as { state?: unknown }).state
    if (!state || typeof state !== 'object') return null
    const text = (state as { text?: unknown }).text
    if (typeof text !== 'string') return null
    return { decoded: text.trim().length > 0 }
  } catch {
    return null
  }
}
