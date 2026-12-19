import { afterEach, describe, expect, it } from 'vitest'
import {
  addDaysToKey,
  bestStreak,
  currentStreak,
  dateKey,
  dayIndex,
  EPOCH_DATE,
  formatCountdown,
  isDateKey,
  msUntilNextPuzzle,
  nextPuzzleAt,
  puzzleLabel,
  puzzleNumber,
  sanitizeHistory,
  summariseHistory,
  type DailyEntry,
} from './progress'
import { todaysChallenge } from './model'

const ORIGINAL_TZ = process.env.TZ

/** Node re-reads TZ when it changes, so Date's local getters follow it. */
const inZone = <T,>(zone: string, run: () => T): T => {
  process.env.TZ = zone
  return run()
}

afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ
  else process.env.TZ = ORIGINAL_TZ
})

describe('dateKey and key maths', () => {
  it('formats the local calendar day', () => {
    expect(dateKey(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05')
    expect(dateKey(new Date(2026, 11, 21, 0, 0))).toBe('2026-12-21')
  })

  it('validates keys, including impossible dates', () => {
    expect(isDateKey('2027-02-28')).toBe(true)
    expect(isDateKey('2028-02-29')).toBe(true)
    expect(isDateKey('2027-02-29')).toBe(false)
    expect(isDateKey('2027-13-01')).toBe(false)
    expect(isDateKey('27-1-1')).toBe(false)
    expect(isDateKey(20270101)).toBe(false)
  })

  it('adds days across month and year ends', () => {
    expect(addDaysToKey('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysToKey('2027-03-01', -1)).toBe('2027-02-28')
    expect(addDaysToKey('2028-03-01', -1)).toBe('2028-02-29')
    expect(dayIndex('2026-12-22') - dayIndex(EPOCH_DATE)).toBe(1)
  })
})

describe('puzzleNumber', () => {
  it('is #1 for the whole of 2026-12-21, local time', () => {
    expect(puzzleNumber(new Date(2026, 11, 21, 0, 0, 0, 0))).toBe(1)
    expect(puzzleNumber(new Date(2026, 11, 21, 12, 0))).toBe(1)
    expect(puzzleNumber(new Date(2026, 11, 21, 23, 59, 59, 999))).toBe(1)
  })

  it('ticks over exactly at local midnight', () => {
    expect(puzzleNumber(new Date(2026, 11, 22, 0, 0, 0, 0))).toBe(2)
    expect(puzzleNumber(new Date(2027, 0, 1, 9))).toBe(12)
    expect(puzzleNumber(new Date(2027, 11, 21, 9))).toBe(366)
  })

  it('is 0 or less before launch', () => {
    expect(puzzleNumber(new Date(2026, 11, 20, 23, 59, 59))).toBe(0)
    expect(puzzleNumber(new Date(2026, 11, 10, 12))).toBe(-10)
    expect(puzzleLabel(0)).toBe('Preview')
    expect(puzzleLabel(7)).toBe('#7')
  })

  it('follows the local day, so one instant can be different puzzles in different zones', () => {
    const instant = '2026-12-21T05:00:00Z'
    expect(inZone('Asia/Tokyo', () => puzzleNumber(new Date(instant)))).toBe(1) // 14:00 on the 21st
    expect(inZone('UTC', () => puzzleNumber(new Date(instant)))).toBe(1) // 05:00 on the 21st
    expect(inZone('America/Los_Angeles', () => puzzleNumber(new Date(instant)))).toBe(0) // 21:00 on the 20th
    expect(inZone('Pacific/Kiritimati', () => puzzleNumber(new Date('2026-12-20T10:00:00Z')))).toBe(1) // UTC+14
    expect(inZone('Pacific/Pago_Pago', () => puzzleNumber(new Date('2026-12-21T10:00:00Z')))).toBe(0) // UTC-11
  })

  it('counts whole days through DST changes', () => {
    for (const zone of ['America/New_York', 'Europe/London', 'Australia/Sydney', 'Asia/Kolkata']) {
      inZone(zone, () => {
        for (let offset = 0; offset < 400; offset += 1) {
          expect(puzzleNumber(new Date(2026, 11, 21 + offset, 0, 0, 0)), `${zone} +${offset}d`).toBe(offset + 1)
          expect(puzzleNumber(new Date(2026, 11, 21 + offset, 23, 59, 59))).toBe(offset + 1)
        }
      })
    }
  })

  it('gives the same bullet to a morning and a late-night player in the same zone', () => {
    inZone('America/New_York', () => {
      const early = todaysChallenge(new Date(2027, 2, 14, 0, 30)) // DST starts at 02:00 this day
      const late = todaysChallenge(new Date(2027, 2, 14, 23, 30))
      expect(late).toEqual(early)
    })
  })
})

describe('countdown to the next bullet', () => {
  it('targets the next local midnight', () => {
    const at = nextPuzzleAt(new Date(2027, 0, 1, 15, 30))
    expect([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes()]).toEqual([2027, 0, 2, 0, 0])
  })

  it('measures the time left', () => {
    expect(inZone('UTC', () => msUntilNextPuzzle(new Date(2027, 0, 1, 23, 59, 59)))).toBe(1000)
    expect(inZone('UTC', () => msUntilNextPuzzle(new Date(2027, 0, 1, 0, 0, 0)))).toBe(86_400_000)
  })

  it('handles short and long DST days', () => {
    inZone('America/New_York', () => {
      expect(msUntilNextPuzzle(new Date(2027, 2, 14, 0, 0))).toBe(23 * 3_600_000)
      expect(msUntilNextPuzzle(new Date(2027, 10, 7, 0, 0))).toBe(25 * 3_600_000)
    })
  })

  it('formats as HH:MM:SS, rounding seconds up', () => {
    expect(formatCountdown(3_723_000)).toBe('01:02:03')
    expect(formatCountdown(999)).toBe('00:00:01')
    expect(formatCountdown(0)).toBe('00:00:00')
    expect(formatCountdown(-5)).toBe('00:00:00')
    expect(formatCountdown(25 * 3_600_000)).toBe('25:00:00')
  })
})

describe('streaks', () => {
  const today = new Date(2027, 0, 10, 18)

  it('counts consecutive days ending today', () => {
    expect(currentStreak(['2027-01-08', '2027-01-09', '2027-01-10'], today)).toBe(3)
  })

  it('keeps the streak alive until today is played', () => {
    expect(currentStreak(['2027-01-08', '2027-01-09'], today)).toBe(2)
  })

  it('breaks on a missed day', () => {
    expect(currentStreak(['2027-01-07', '2027-01-09', '2027-01-10'], today)).toBe(2)
    expect(currentStreak(['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'], today)).toBe(0)
    expect(currentStreak([], today)).toBe(0)
  })

  it('crosses month and year boundaries', () => {
    const dates = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']
    expect(currentStreak(dates, new Date(2027, 0, 2, 8))).toBe(4)
    expect(currentStreak(dates, new Date(2027, 0, 3, 8))).toBe(4)
    expect(currentStreak(dates, new Date(2027, 0, 4, 8))).toBe(0)
  })

  it('ignores future entries and order', () => {
    expect(currentStreak(['2027-01-10', '2027-01-12', '2027-01-09'], today)).toBe(2)
  })

  it('uses the local day of the injected date', () => {
    const dates = ['2026-12-21', '2026-12-22']
    const instant = new Date('2026-12-23T03:00:00Z')
    expect(inZone('America/Los_Angeles', () => currentStreak(dates, instant))).toBe(2) // still the 22nd
    expect(inZone('Asia/Tokyo', () => currentStreak(dates, instant))).toBe(2) // the 23rd, yesterday counts
    expect(inZone('Pacific/Kiritimati', () => currentStreak(dates, new Date('2026-12-23T12:00:00Z')))).toBe(0) // the 24th
  })

  it('finds the best run across gaps', () => {
    const dates = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-05', '2027-01-06', '2027-01-08', '2027-01-09', '2027-01-10', '2027-01-11']
    expect(bestStreak(dates)).toBe(4)
    expect(bestStreak([...dates].reverse())).toBe(4)
    expect(bestStreak(['2027-01-01', '2027-01-01', 'nope', '2027-01-02'])).toBe(2)
    expect(bestStreak([])).toBe(0)
  })
})

describe('sanitizeHistory', () => {
  it('returns an empty list for anything but an array', () => {
    expect(sanitizeHistory(null)).toEqual([])
    expect(sanitizeHistory({ date: '2027-01-01' })).toEqual([])
    expect(sanitizeHistory('[]')).toEqual([])
  })

  it('drops malformed entries, clamps scores, dedupes days and sorts', () => {
    const result = sanitizeHistory([
      { date: '2027-01-03', number: 14, score: 140, text: 'c' },
      { date: '2027-01-01', number: 12, score: 71.6, text: 'a' },
      { date: '2027-01-01', number: 12, score: 10, text: 'duplicate' },
      { date: 'yesterday', number: 1, score: 50, text: 'bad date' },
      { date: '2027-01-02', score: 'high', text: 'bad score' },
      { date: '2027-01-04', score: -3 },
      null,
      'junk',
    ])
    expect(result).toEqual([
      { date: '2027-01-01', number: 12, score: 72, text: 'a' },
      { date: '2027-01-03', number: 14, score: 100, text: 'c' },
      { date: '2027-01-04', number: 15, score: 0, text: '' },
    ])
  })
})

describe('summariseHistory', () => {
  const entry = (date: string, score: number): DailyEntry => ({ date, number: dayIndex(date) - dayIndex(EPOCH_DATE) + 1, score, text: '' })

  it('reports played, rounded average, streaks and the last 10 scores', () => {
    const history = Array.from({ length: 12 }, (_, index) => entry(addDaysToKey('2027-01-01', index), 50 + index))
    const summary = summariseHistory([...history].reverse(), new Date(2027, 0, 12, 20))
    expect(summary.played).toBe(12)
    expect(summary.average).toBe(56)
    expect(summary.streak).toBe(12)
    expect(summary.best).toBe(12)
    expect(summary.recent.map((item) => item.score)).toEqual([52, 53, 54, 55, 56, 57, 58, 59, 60, 61])
  })

  it('handles an empty history', () => {
    expect(summariseHistory([], new Date())).toEqual({ played: 0, average: 0, streak: 0, best: 0, recent: [] })
  })
})
