import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  IDLE_TIMER,
  MAX_CATCH_UP,
  advanceTimer,
  clockSeconds,
  createSession,
  formatClock,
  nextPhase,
  normaliseTimer,
  pauseTimer,
  phaseSeconds,
  resetTimer,
  startTimer,
  summarise,
  timeLeftMs,
  timerStatus,
  type FocusSession,
  type TimerState,
} from './model'

const work = (date: string, minutes: number): FocusSession => ({
  ...createSession('work', minutes, new Date(2026, 2, 10, 12)),
  date,
})

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12)

describe('phaseSeconds / formatClock', () => {
  it('uses the configured durations', () => {
    expect(phaseSeconds('work', DEFAULT_SETTINGS)).toBe(1500)
    expect(phaseSeconds('short', { ...DEFAULT_SETTINGS, shortBreakMin: 7 })).toBe(420)
  })

  it('formats seconds as mm:ss', () => {
    expect(formatClock(1500)).toBe('25:00')
    expect(formatClock(5)).toBe('00:05')
    expect(formatClock(-1)).toBe('00:00')
  })
})

describe('nextPhase', () => {
  it('returns a short break after a focus block', () => {
    expect(nextPhase('work', 1, DEFAULT_SETTINGS)).toBe('short')
  })

  it('returns a long break every Nth focus block', () => {
    expect(nextPhase('work', 4, DEFAULT_SETTINGS)).toBe('long')
  })

  it('always returns focus after a break', () => {
    expect(nextPhase('short', 2, DEFAULT_SETTINGS)).toBe('work')
    expect(nextPhase('long', 4, DEFAULT_SETTINGS)).toBe('work')
  })
})

describe('summarise', () => {
  it('totals focus today and overall', () => {
    const summary = summarise([work('2026-03-10', 25), work('2026-03-10', 25), work('2026-03-09', 50)], day(2026, 3, 10))
    expect(summary.todayMinutes).toBe(50)
    expect(summary.todaySessions).toBe(2)
    expect(summary.totalSessions).toBe(3)
    expect(summary.totalHours).toBe(1.7)
    expect(summary.streak).toBe(2)
  })
})

const MIN = 60_000
const T0 = 1_000_000

describe('timer state', () => {
  it('starts from idle with the full phase and keeps the time left when paused', () => {
    const running = startTimer(IDLE_TIMER, DEFAULT_SETTINGS, T0)
    expect(timerStatus(running)).toBe('running')
    expect(running.endsAt).toBe(T0 + 25 * MIN)
    const paused = pauseTimer(running, T0 + 3000)
    expect(timerStatus(paused)).toBe('paused')
    expect(timeLeftMs(paused, DEFAULT_SETTINGS, T0 + 60 * MIN)).toBe(25 * MIN - 3000)
    // Changing the settings does not touch a paused phase…
    expect(timeLeftMs(paused, { ...DEFAULT_SETTINGS, workMin: 50 }, T0)).toBe(25 * MIN - 3000)
    // …and it continues from where it stopped.
    expect(startTimer(paused, DEFAULT_SETTINGS, T0 + 10_000).endsAt).toBe(T0 + 10_000 + 25 * MIN - 3000)
  })

  it('follows the settings only while idle', () => {
    expect(timeLeftMs(IDLE_TIMER, { ...DEFAULT_SETTINGS, workMin: 50 }, T0)).toBe(50 * MIN)
  })

  it('derives the time left from the wall clock', () => {
    const running = startTimer(IDLE_TIMER, DEFAULT_SETTINGS, T0)
    expect(timeLeftMs(running, DEFAULT_SETTINGS, T0 + 3000)).toBe(25 * MIN - 3000)
    expect(timeLeftMs(running, DEFAULT_SETTINGS, T0 + 99 * MIN)).toBe(0)
  })

  it('rounds the clock up to whole seconds', () => {
    expect(clockSeconds(25 * MIN)).toBe(1500)
    expect(clockSeconds(25 * MIN - 1)).toBe(1500)
    expect(clockSeconds(25 * MIN - 1000)).toBe(1499)
    expect(clockSeconds(-5)).toBe(0)
  })

  it('resets a phase in progress, then the whole cycle', () => {
    const midCycle: TimerState = { ...IDLE_TIMER, phase: 'short', completedWork: 2 }
    const paused = pauseTimer(startTimer(midCycle, DEFAULT_SETTINGS, T0), T0 + 5000)
    const once = resetTimer(paused)
    expect(once).toMatchObject({ phase: 'short', completedWork: 2, endsAt: null, remainingMs: null })
    expect(resetTimer(once)).toEqual(IDLE_TIMER)
  })
})

describe('advanceTimer', () => {
  const runningWork = (completedWork = 0): TimerState =>
    startTimer({ ...IDLE_TIMER, completedWork }, DEFAULT_SETTINGS, T0)

  it('does nothing before the phase ends', () => {
    const timer = runningWork()
    expect(advanceTimer(timer, DEFAULT_SETTINGS, T0 + 25 * MIN - 1)).toEqual({ timer, completed: [] })
  })

  it('completes a focus block and waits at the break when auto-start is off', () => {
    const { timer, completed } = advanceTimer(runningWork(), DEFAULT_SETTINGS, T0 + 90 * MIN)
    expect(completed).toEqual([{ phase: 'work', minutes: 25, endedAt: T0 + 25 * MIN }])
    expect(timer).toEqual({ phase: 'short', endsAt: null, remainingMs: null, durationMs: null, completedWork: 1 })
  })

  it('logs the length the block started with, even if the settings changed since', () => {
    const { completed } = advanceTimer(runningWork(), { ...DEFAULT_SETTINGS, workMin: 50 }, T0 + 25 * MIN)
    expect(completed[0]?.minutes).toBe(25)
  })

  it('chains phases from when each one ended when auto-start is on', () => {
    const settings = { ...DEFAULT_SETTINGS, autoStart: true }
    // 25 work + 5 break + 25 work = 55 minutes; at 58 the next break has 2 minutes left.
    const { timer, completed } = advanceTimer(runningWork(), settings, T0 + 58 * MIN)
    expect(completed.map((done) => [done.phase, done.endedAt])).toEqual([
      ['work', T0 + 25 * MIN],
      ['short', T0 + 30 * MIN],
      ['work', T0 + 55 * MIN],
    ])
    expect(timer).toMatchObject({ phase: 'short', completedWork: 2, endsAt: T0 + 60 * MIN })
  })

  it('takes a long break after the last block of a cycle, then starts a new cycle', () => {
    const afterLast = advanceTimer(runningWork(3), DEFAULT_SETTINGS, T0 + 25 * MIN).timer
    expect(afterLast).toMatchObject({ phase: 'long', completedWork: 4 })
    const longBreak = startTimer(afterLast, DEFAULT_SETTINGS, T0 + 30 * MIN)
    const next = advanceTimer(longBreak, DEFAULT_SETTINGS, T0 + 45 * MIN).timer
    expect(next).toMatchObject({ phase: 'work', completedWork: 0 })
  })

  it('stops catching up after a bounded number of phases', () => {
    const settings = { ...DEFAULT_SETTINGS, autoStart: true, workMin: 1, shortBreakMin: 1, longBreakMin: 1 }
    const { timer, completed } = advanceTimer(startTimer(IDLE_TIMER, settings, T0), settings, T0 + 10_000 * MIN)
    expect(completed).toHaveLength(MAX_CATCH_UP)
    expect(timerStatus(timer)).toBe('idle')
  })
})

describe('normaliseTimer', () => {
  it('falls back to an idle focus block for missing or broken data', () => {
    expect(normaliseTimer(undefined)).toEqual(IDLE_TIMER)
    expect(normaliseTimer({ phase: 'nap', endsAt: 'soon', completedWork: -3 })).toEqual(IDLE_TIMER)
  })

  it('keeps a valid running or paused timer', () => {
    const running = startTimer(IDLE_TIMER, DEFAULT_SETTINGS, T0)
    expect(normaliseTimer(JSON.parse(JSON.stringify(running)))).toEqual(running)
    const paused = pauseTimer(running, T0 + 1000)
    expect(normaliseTimer(paused)).toEqual(paused)
  })
})
