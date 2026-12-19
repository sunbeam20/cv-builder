/**
 * Date maths, streaks and history helpers for the Daily Bullet Challenge.
 * Pure and free of the bullet list, so the homepage can import it cheaply.
 */

/** Puzzle #1 is the local calendar day 2026-12-21. */
export const EPOCH_DATE = '2026-12-21'

const DAY_MS = 86_400_000

export interface DailyEntry {
  /** Local calendar day, YYYY-MM-DD. */
  date: string
  number: number
  score: number
  text: string
}

export interface HistorySummary {
  played: number
  average: number
  streak: number
  best: number
  /** Up to the 10 most recent entries, oldest first. */
  recent: DailyEntry[]
}

const pad = (value: number): string => String(value).padStart(2, '0')

/** Local calendar day for a moment in time, as YYYY-MM-DD. */
export const dateKey = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

const KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

export const isDateKey = (value: unknown): value is string => {
  if (typeof value !== 'string') return false
  const match = KEY_PATTERN.exec(value)
  if (!match) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const check = new Date(Date.UTC(year, month - 1, day))
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day
}

/** Whole calendar days since 1970-01-01. Calendar-only, so DST and time zones can't skew it. */
export const dayIndex = (key: string): number => {
  const [year = 1970, month = 1, day = 1] = key.split('-').map(Number)
  return Math.round(Date.UTC(year, month - 1, day) / DAY_MS)
}

export const keyFromDayIndex = (index: number): string => {
  const date = new Date(index * DAY_MS)
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

export const addDaysToKey = (key: string, days: number): string => keyFromDayIndex(dayIndex(key) + days)

/** Puzzle number for the local day containing `date`: #1 on 2026-12-21, 0 or less before launch. */
export const puzzleNumber = (date: Date = new Date()): number => dayIndex(dateKey(date)) - dayIndex(EPOCH_DATE) + 1

/** "#12", or "Preview" for days before puzzle #1. */
export const puzzleLabel = (number: number): string => (number >= 1 ? `#${number}` : 'Preview')

/** The next local midnight, when a new bullet unlocks. */
export const nextPuzzleAt = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0)

export const msUntilNextPuzzle = (date: Date): number => Math.max(0, nextPuzzleAt(date).getTime() - date.getTime())

/** HH:MM:SS, rounding seconds up so the clock never shows 00:00:00 early. */
export const formatCountdown = (ms: number): string => {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
}

/** Consecutive played days ending today, or yesterday if today isn't played yet. */
export const currentStreak = (dates: Iterable<string>, today: Date = new Date()): number => {
  const played = new Set(dates)
  let cursor = dateKey(today)
  if (!played.has(cursor)) cursor = addDaysToKey(cursor, -1)
  let streak = 0
  while (played.has(cursor)) {
    streak += 1
    cursor = addDaysToKey(cursor, -1)
  }
  return streak
}

/** Longest run of consecutive played days anywhere in the history. */
export const bestStreak = (dates: Iterable<string>): number => {
  const days = [...new Set([...dates].filter(isDateKey).map(dayIndex))].sort((a, b) => a - b)
  let best = 0
  let run = 0
  let previous = Number.NaN
  for (const day of days) {
    run = day === previous + 1 ? run + 1 : 1
    best = Math.max(best, run)
    previous = day
  }
  return best
}

const clampScore = (value: number): number => Math.min(100, Math.max(0, Math.round(value)))

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Keeps well-formed entries only, one per day, sorted oldest first. */
export const sanitizeHistory = (value: unknown): DailyEntry[] => {
  if (!Array.isArray(value)) return []
  const byDate = new Map<string, DailyEntry>()
  for (const item of value) {
    if (!isRecord(item) || !isDateKey(item.date) || byDate.has(item.date)) continue
    const score = typeof item.score === 'number' && Number.isFinite(item.score) ? clampScore(item.score) : null
    if (score === null) continue
    const number = typeof item.number === 'number' && Number.isFinite(item.number) ? Math.round(item.number) : dayIndex(item.date) - dayIndex(EPOCH_DATE) + 1
    byDate.set(item.date, { date: item.date, number, score, text: typeof item.text === 'string' ? item.text : '' })
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export const summariseHistory = (history: DailyEntry[], today: Date = new Date()): HistorySummary => {
  const dates = history.map((entry) => entry.date)
  const total = history.reduce((sum, entry) => sum + entry.score, 0)
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date))
  return {
    played: history.length,
    average: history.length > 0 ? Math.round(total / history.length) : 0,
    streak: currentStreak(dates, today),
    best: bestStreak(dates),
    recent: sorted.slice(-10),
  }
}
