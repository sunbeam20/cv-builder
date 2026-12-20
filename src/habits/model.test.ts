import { afterEach, describe, expect, it } from 'vitest'
import {
  addDays,
  bestStreak,
  bestWeekStreak,
  calendarWeeks,
  createHabit,
  currentStreak,
  currentWeekStreak,
  dateKey,
  formatStreak,
  habitBestStreak,
  habitStreak,
  recentDays,
  startOfWeek,
  weeklyStats,
  type Habit,
} from './model'

const ORIGINAL_TZ = process.env.TZ
afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ
  else process.env.TZ = ORIGINAL_TZ
})

const habit = (done: string[] = [], frozen: string[] = [], targetPerWeek = 7): Habit => ({
  ...createHabit({ name: 'Test', targetPerWeek }),
  done: Object.fromEntries(done.map((key) => [key, true])),
  frozen: Object.fromEntries(frozen.map((key) => [key, true])),
})

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12)

describe('date helpers', () => {
  it('formats a date key', () => {
    expect(dateKey(day(2026, 3, 5))).toBe('2026-03-05')
  })

  it('shifts days across month boundaries', () => {
    expect(dateKey(addDays(day(2026, 3, 1), -1))).toBe('2026-02-28')
  })

  it('finds a Monday-based week start', () => {
    expect(dateKey(startOfWeek(day(2026, 3, 11)))).toBe('2026-03-09')
  })
})

describe('currentStreak', () => {
  it('counts consecutive completed days up to today', () => {
    expect(currentStreak(habit(['2026-03-08', '2026-03-09', '2026-03-10']), day(2026, 3, 10))).toBe(3)
  })

  it('does not break when today is still open', () => {
    expect(currentStreak(habit(['2026-03-08', '2026-03-09']), day(2026, 3, 10))).toBe(2)
  })

  it('treats frozen days as satisfied', () => {
    expect(currentStreak(habit(['2026-03-10'], ['2026-03-09'], ), day(2026, 3, 10))).toBe(2)
  })

  it('stops at a gap', () => {
    expect(currentStreak(habit(['2026-03-10', '2026-03-08']), day(2026, 3, 10))).toBe(1)
  })
})

describe('bestStreak', () => {
  it('finds the longest historical run', () => {
    expect(bestStreak(habit(['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-05', '2026-03-06']))).toBe(3)
  })

  it('is zero with no history', () => {
    expect(bestStreak(habit())).toBe(0)
  })

  it('keeps a run going across a daylight-saving change', () => {
    process.env.TZ = 'America/New_York' // clocks went forward on 2026-03-08
    expect(bestStreak(habit(['2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10']))).toBe(4)
    expect(currentStreak(habit(['2026-03-07', '2026-03-08', '2026-03-09']), day(2026, 3, 9))).toBe(3)
  })
})

describe('weeklyStats', () => {
  it('summarises the current week against the target', () => {
    const stats = weeklyStats(habit(['2026-03-09', '2026-03-10', '2026-03-11'], [], 3), day(2026, 3, 11))
    expect(stats.days).toHaveLength(7)
    expect(stats.days[0]?.key).toBe('2026-03-09')
    expect(stats.completed).toBe(3)
    expect(stats.met).toBe(true)
    expect(stats.percent).toBe(100)
  })
})

describe('recentDays', () => {
  it('returns a window ending today', () => {
    const days = recentDays(habit(), 5, day(2026, 3, 10))
    expect(days).toHaveLength(5)
    expect(days[4]?.key).toBe('2026-03-10')
    expect(days[4]?.today).toBe(true)
  })
})

describe('weekly streaks (target under 7×/week)', () => {
  // March 2026: Mon 2, Mon 9, Mon 16, Mon 23.
  const monWedFri = ['2026-03-09', '2026-03-11', '2026-03-13']

  it('counts a week that met 3×/week through the weekend', () => {
    const h = habit(monWedFri, [], 3)
    expect(currentWeekStreak(h, day(2026, 3, 14))).toBe(1) // Saturday
    expect(currentWeekStreak(h, day(2026, 3, 15))).toBe(1) // Sunday
    expect(habitStreak(h, day(2026, 3, 15))).toEqual({ count: 1, unit: 'week' })
  })

  it('keeps the streak alive while this week can still be met', () => {
    const h = habit(['2026-03-02', '2026-03-04', '2026-03-06', ...monWedFri], [], 3)
    // Monday of the next week, nothing done yet: last two weeks still count.
    expect(currentWeekStreak(h, day(2026, 3, 16))).toBe(2)
    // Friday with nothing done: 3 days left (Fri, Sat, Sun) can still make 3.
    expect(currentWeekStreak(h, day(2026, 3, 20))).toBe(2)
    // Saturday with nothing done: only 2 days left, so the streak is broken.
    expect(currentWeekStreak(h, day(2026, 3, 21))).toBe(0)
  })

  it('counts frozen days towards the weekly target', () => {
    const h = habit(['2026-03-09', '2026-03-11'], ['2026-03-13'], 3)
    expect(currentWeekStreak(h, day(2026, 3, 15))).toBe(1)
  })

  it('stops at a week that missed the target', () => {
    const h = habit(
      ['2026-03-02', '2026-03-04', '2026-03-06', '2026-03-10', '2026-03-16', '2026-03-17', '2026-03-18'],
      [],
      3,
    )
    // Week of the 9th has only one day, so only the current week counts.
    expect(currentWeekStreak(h, day(2026, 3, 18))).toBe(1)
    expect(bestWeekStreak(h)).toBe(1)
  })

  it('finds the best run of met weeks', () => {
    const h = habit(['2026-03-02', '2026-03-03', '2026-03-09', '2026-03-10', '2026-03-23', '2026-03-24'], [], 2)
    expect(bestWeekStreak(h)).toBe(2)
    expect(habitBestStreak(h)).toEqual({ count: 2, unit: 'week' })
  })

  it('keeps daily habits in days', () => {
    const h = habit(['2026-03-08', '2026-03-09', '2026-03-10'])
    expect(habitStreak(h, day(2026, 3, 10))).toEqual({ count: 3, unit: 'day' })
    expect(formatStreak(habitStreak(h, day(2026, 3, 10)))).toBe('3')
    expect(formatStreak({ count: 3, unit: 'week' })).toBe('3 wk')
  })
})

describe('calendarWeeks', () => {
  it('lays out Monday-first weeks ending with the current week', () => {
    const days = calendarWeeks(habit(['2026-03-10']), 5, day(2026, 3, 11)) // Wednesday
    expect(days).toHaveLength(35)
    expect(days[0]?.key).toBe('2026-02-09') // a Monday, four weeks before this one
    expect(days[28]?.key).toBe('2026-03-09') // last row starts this Monday
    expect(days[29]).toMatchObject({ key: '2026-03-10', done: true })
    expect(days[30]).toMatchObject({ key: '2026-03-11', today: true, future: false })
    expect(days[34]).toMatchObject({ key: '2026-03-15', future: true })
  })
})
