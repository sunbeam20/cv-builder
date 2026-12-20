export type Phase = 'work' | 'short' | 'long'

export interface FocusSettings {
  workMin: number
  shortBreakMin: number
  longBreakMin: number
  /** Work sessions before a long break. */
  cyclesBeforeLong: number
  autoStart: boolean
  /** Resume the Focus Soundscapes mix during focus blocks and pause it for breaks. */
  playSound: boolean
}

export const DEFAULT_SETTINGS: FocusSettings = {
  workMin: 25,
  shortBreakMin: 5,
  longBreakMin: 15,
  cyclesBeforeLong: 4,
  autoStart: false,
  playSound: false,
}

export interface FocusSession {
  id: string
  /** YYYY-MM-DD of completion. */
  date: string
  phase: Phase
  minutes: number
  completedAt: string
}

export const PHASE_LABELS: Record<Phase, string> = {
  work: 'Focus',
  short: 'Short break',
  long: 'Long break',
}

export const phaseSeconds = (phase: Phase, settings: FocusSettings): number =>
  (phase === 'work' ? settings.workMin : phase === 'short' ? settings.shortBreakMin : settings.longBreakMin) * 60

export const phaseMs = (phase: Phase, settings: FocusSettings): number => phaseSeconds(phase, settings) * 1000

export const formatClock = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

/**
 * The phase that follows a completed one. `completedWork` counts work sessions
 * finished so far (including the one just finished).
 */
export function nextPhase(phase: Phase, completedWork: number, settings: FocusSettings): Phase {
  if (phase !== 'work') return 'work'
  return completedWork % settings.cyclesBeforeLong === 0 ? 'long' : 'short'
}

/**
 * The countdown, persisted so it survives reloads, navigation and background
 * tabs. Time is derived from the wall clock, never counted tick by tick.
 * - idle: `endsAt` and `remainingMs` are null; the clock shows the full phase.
 * - running: `endsAt` is when the phase ends.
 * - paused: `remainingMs` is the time that was left.
 */
export interface TimerState {
  phase: Phase
  endsAt: number | null
  remainingMs: number | null
  /** Length of the phase in progress, fixed when it starts; null while idle. */
  durationMs: number | null
  /** Focus blocks finished in the current cycle; finishing a long break starts a new cycle. */
  completedWork: number
}

export const IDLE_TIMER: TimerState = {
  phase: 'work',
  endsAt: null,
  remainingMs: null,
  durationMs: null,
  completedWork: 0,
}

export type TimerStatus = 'idle' | 'running' | 'paused'

export const timerStatus = (timer: TimerState): TimerStatus =>
  timer.endsAt !== null ? 'running' : timer.remainingMs !== null ? 'paused' : 'idle'

/** Length of the current phase: fixed once started, otherwise from the settings. */
export const phaseLengthMs = (timer: TimerState, settings: FocusSettings): number =>
  timer.durationMs ?? phaseMs(timer.phase, settings)

export const timeLeftMs = (timer: TimerState, settings: FocusSettings, now: number): number =>
  timer.endsAt !== null ? Math.max(0, timer.endsAt - now) : (timer.remainingMs ?? phaseMs(timer.phase, settings))

/** Whole seconds shown on the clock (rounded up, so a fresh phase reads 25:00). */
export const clockSeconds = (ms: number): number => Math.ceil(Math.max(0, ms) / 1000)

/** Start from idle, or continue a paused phase. A running timer is returned as is. */
export function startTimer(timer: TimerState, settings: FocusSettings, now: number): TimerState {
  if (timer.endsAt !== null) return timer
  const durationMs = phaseLengthMs(timer, settings)
  return { ...timer, endsAt: now + (timer.remainingMs ?? durationMs), remainingMs: null, durationMs }
}

export function pauseTimer(timer: TimerState, now: number): TimerState {
  if (timer.endsAt === null) return timer
  return { ...timer, endsAt: null, remainingMs: Math.max(0, timer.endsAt - now) }
}

/**
 * Mid-phase (running or paused): stop and put the phase back to full length.
 * Already idle: go back to the first focus block of a new cycle.
 */
export function resetTimer(timer: TimerState): TimerState {
  if (timerStatus(timer) !== 'idle') return { ...timer, endsAt: null, remainingMs: null, durationMs: null }
  return IDLE_TIMER
}

export interface CompletedPhase {
  phase: Phase
  minutes: number
  /** Wall-clock ms when the phase ended. */
  endedAt: number
}

/** Upper bound on phases completed in one catch-up, so a stale timer cannot spin. */
export const MAX_CATCH_UP = 200

/**
 * Complete every phase whose end time has passed. With auto-start each next
 * phase begins when the previous one ended (so a background tab or a reload
 * loses no time); without it the timer waits, idle, at the next phase.
 */
export function advanceTimer(
  timer: TimerState,
  settings: FocusSettings,
  now: number,
): { timer: TimerState; completed: CompletedPhase[] } {
  const completed: CompletedPhase[] = []
  let current = timer
  while (current.endsAt !== null && current.endsAt <= now) {
    if (completed.length >= MAX_CATCH_UP) {
      current = { ...current, endsAt: null, remainingMs: null, durationMs: null }
      break
    }
    const endedAt = current.endsAt
    completed.push({ phase: current.phase, minutes: phaseLengthMs(current, settings) / 60000, endedAt })
    const finishedWork = current.phase === 'work' ? current.completedWork + 1 : current.completedWork
    const upcoming = nextPhase(current.phase, finishedWork, settings)
    const completedWork = current.phase === 'long' ? 0 : finishedWork
    if (settings.autoStart) {
      const durationMs = phaseMs(upcoming, settings)
      current = { phase: upcoming, endsAt: endedAt + durationMs, remainingMs: null, durationMs, completedWork }
    } else {
      current = { phase: upcoming, endsAt: null, remainingMs: null, durationMs: null, completedWork }
    }
  }
  return { timer: current, completed }
}

const PHASES: readonly Phase[] = ['work', 'short', 'long']
const finiteOrNull = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null

/** Rebuild a valid timer from whatever was stored (old saves have none). */
export function normaliseTimer(value: unknown): TimerState {
  if (!value || typeof value !== 'object') return IDLE_TIMER
  const raw = value as Partial<Record<keyof TimerState, unknown>>
  const phase = PHASES.includes(raw.phase as Phase) ? (raw.phase as Phase) : 'work'
  const endsAt = finiteOrNull(raw.endsAt)
  const remainingMs = endsAt === null ? finiteOrNull(raw.remainingMs) : null
  const durationMs = endsAt === null && remainingMs === null ? null : finiteOrNull(raw.durationMs)
  const completedWork = finiteOrNull(raw.completedWork)
  return { phase, endsAt, remainingMs, durationMs, completedWork: completedWork === null ? 0 : Math.floor(completedWork) }
}

export const dateKey = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export const createSession = (phase: Phase, minutes: number, now: Date = new Date()): FocusSession => ({
  id: Math.random().toString(36).slice(2, 11),
  date: dateKey(now),
  phase,
  minutes: Math.round(minutes),
  completedAt: now.toISOString(),
})

export interface FocusSummary {
  todayMinutes: number
  todaySessions: number
  totalSessions: number
  totalHours: number
  streak: number
}

export function summarise(sessions: FocusSession[], now: Date = new Date()): FocusSummary {
  const today = dateKey(now)
  const work = sessions.filter((session) => session.phase === 'work')
  const todayWork = work.filter((session) => session.date === today)
  const days = new Set(work.map((session) => session.date))
  let cursor = new Date(now)
  if (!days.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1)
  let streak = 0
  while (days.has(dateKey(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  const totalMinutes = work.reduce((sum, session) => sum + session.minutes, 0)
  return {
    todayMinutes: todayWork.reduce((sum, session) => sum + session.minutes, 0),
    todaySessions: todayWork.length,
    totalSessions: work.length,
    totalHours: Number((totalMinutes / 60).toFixed(1)),
    streak,
  }
}
