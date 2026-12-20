import { useSyncExternalStore } from 'react'

/** Local calendar date as YYYY-MM-DD (not UTC, which is a different day for part of every evening). */
export const localDateKey = (date: Date = new Date()): string => {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

const TICK_MS = 30_000

/** Current time, refreshed every 30s and whenever the tab comes back into view. */
let current = Date.now()
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | null = null

const refresh = () => {
  current = Date.now()
  for (const listener of listeners) listener()
}

const onVisible = () => {
  if (document.visibilityState === 'visible') refresh()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) {
    current = Date.now()
    timer = setInterval(refresh, TICK_MS)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', refresh)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      if (timer) clearInterval(timer)
      timer = null
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', refresh)
    }
  }
}

/**
 * The current time in ms, as React state. Re-renders on a 30s tick and when the
 * tab regains focus, so a page left open overnight moves on to the new day.
 * Read Date.now() directly inside event handlers: this value is for rendering.
 */
export function useNow(): number {
  return useSyncExternalStore(subscribe, () => current, () => current)
}

/** Today's local date key (YYYY-MM-DD); changes at midnight while the page is open. */
export function useToday(): string {
  return localDateKey(new Date(useNow()))
}
