import { describe, expect, it } from 'vitest'
import {
  adherenceHistory,
  adherencePercent,
  buildIcs,
  createMedicine,
  dayProgress,
  doseKey,
  dueReminders,
  needsRefill,
  normalizeTime,
  parseTimes,
  scheduledDoses,
} from './model'

const at = (h: number, m: number) => new Date(2026, 2, 10, h, m)

describe('time parsing', () => {
  it('normalises valid times', () => {
    expect(normalizeTime('9:05')).toBe('09:05')
    expect(normalizeTime('23:59')).toBe('23:59')
    expect(normalizeTime('24:00')).toBeNull()
  })

  it('parses, de-duplicates, and sorts a list', () => {
    expect(parseTimes('21:00, 09:00, 09:00')).toEqual(['09:00', '21:00'])
  })
})

describe('scheduledDoses', () => {
  const medicine = { ...createMedicine({ name: 'A', times: ['09:00', '21:00'] }), id: 'med' }

  it('flags taken, overdue, and future doses', () => {
    const doses = scheduledDoses(medicine, { [doseKey('med', '2026-03-10', '09:00')]: true }, at(12, 0))
    expect(doses[0]).toMatchObject({ time: '09:00', taken: true, overdue: false })
    expect(doses[1]).toMatchObject({ time: '21:00', taken: false, future: true })
  })

  it('marks a missed past dose overdue', () => {
    const doses = scheduledDoses(medicine, {}, at(12, 0))
    expect(doses[0]?.overdue).toBe(true)
  })
})

describe('dayProgress', () => {
  it('counts doses taken today', () => {
    const medicine = { ...createMedicine({ name: 'A', times: ['09:00'] }), id: 'med' }
    const progress = dayProgress([medicine], { [doseKey('med', '2026-03-10', '09:00')]: true }, at(10, 0))
    expect(progress).toEqual({ total: 1, taken: 1, percent: 100 })
  })
})

describe('needsRefill', () => {
  it('warns at or below the threshold', () => {
    expect(needsRefill(createMedicine({ name: 'A', remaining: 3 }))).toBe(true)
    expect(needsRefill(createMedicine({ name: 'A', remaining: 30 }))).toBe(false)
  })
})

describe('adherenceHistory', () => {
  const medicine = {
    ...createMedicine({ name: 'A', times: ['09:00', '21:00'] }),
    id: 'med',
    createdAt: new Date(2026, 2, 5, 8).toISOString(),
  }

  it('covers the last 7 days ending today, oldest first', () => {
    const history = adherenceHistory([medicine], {}, at(12, 0))
    expect(history.map((day) => day.key)).toEqual([
      '2026-03-04',
      '2026-03-05',
      '2026-03-06',
      '2026-03-07',
      '2026-03-08',
      '2026-03-09',
      '2026-03-10',
    ])
    expect(history[6]?.today).toBe(true)
  })

  it('ignores days before the medicine was added and doses not yet due today', () => {
    const taken = {
      [doseKey('med', '2026-03-09', '09:00')]: true,
      [doseKey('med', '2026-03-09', '21:00')]: true,
      [doseKey('med', '2026-03-08', '09:00')]: true,
    }
    const history = adherenceHistory([medicine], taken, at(12, 0))
    expect(history[0]).toMatchObject({ key: '2026-03-04', scheduled: 0, due: 0 })
    expect(history[4]).toMatchObject({ key: '2026-03-08', due: 2, taken: 1 })
    expect(history[5]).toMatchObject({ key: '2026-03-09', due: 2, taken: 2 })
    // Today at noon: 09:00 is due, 21:00 is not yet.
    expect(history[6]).toMatchObject({ scheduled: 2, due: 1, taken: 0 })
    // Days 5–9 (2 each) + today's 1 = 11 due, 3 taken.
    expect(adherencePercent(history)).toBe(Math.round((3 / 11) * 100))
  })

  it('has no percentage when nothing was due', () => {
    const fresh = { ...medicine, createdAt: at(8, 0).toISOString() }
    expect(adherencePercent(adherenceHistory([fresh], {}, at(8, 30)))).toBeNull()
  })
})

describe('dueReminders', () => {
  const medicine = { ...createMedicine({ name: 'A', times: ['09:00', '21:00'] }), id: 'med' }
  const key = doseKey('med', '2026-03-10', '09:00')

  it('is due from the dose time for an hour', () => {
    expect(dueReminders([medicine], {}, {}, at(8, 59))).toEqual([])
    expect(dueReminders([medicine], {}, {}, at(9, 0)).map((dose) => dose.key)).toEqual([key])
    expect(dueReminders([medicine], {}, {}, at(9, 59))).toHaveLength(1)
    expect(dueReminders([medicine], {}, {}, at(10, 0))).toEqual([])
  })

  it('skips doses already taken or notified', () => {
    expect(dueReminders([medicine], { [key]: true }, {}, at(9, 5))).toEqual([])
    expect(dueReminders([medicine], {}, { [key]: true }, at(9, 5))).toEqual([])
  })
})

describe('buildIcs', () => {
  const medicines = [
    { ...createMedicine({ name: 'Vitamin D', dosage: '1 tablet', times: ['09:00', '21:30'] }), id: 'vitd' },
    { ...createMedicine({ name: 'Iron; slow-release, 50mg', times: ['13:00'] }), id: 'iron' },
  ]
  const ics = buildIcs(medicines, new Date(Date.UTC(2026, 2, 10, 7, 4, 5)))
  const unfolded = ics.replace(/\r\n /g, '')

  it('wraps the events in a calendar with CRLF line endings', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/\n/)
  })

  it('has one daily event with an alarm per dose time', () => {
    expect(unfolded.match(/BEGIN:VEVENT/g)).toHaveLength(3)
    expect(unfolded.match(/RRULE:FREQ=DAILY/g)).toHaveLength(3)
    expect(unfolded.match(/BEGIN:VALARM\r\nACTION:DISPLAY/g)).toHaveLength(3)
    expect(unfolded.match(/TRIGGER:PT0S/g)).toHaveLength(3)
    expect(unfolded).toContain('UID:vitd-0900@medicine-reminder.tinker-tools')
    expect(unfolded).toContain('UID:vitd-2130@medicine-reminder.tinker-tools')
    expect(unfolded).toMatch(/DTSTART:\d{8}T213000\r\n/)
    expect(unfolded).toContain('DTSTAMP:20260310T070405Z')
  })

  it('puts the name and dose in the summary, escaped', () => {
    expect(unfolded).toContain('SUMMARY:Take Vitamin D (1 tablet)\r\n')
    expect(unfolded).toContain('SUMMARY:Take Iron\\; slow-release\\, 50mg\r\n')
  })

  it('folds long lines at 75 octets', () => {
    const long = buildIcs([{ ...medicines[0]!, name: 'Ü'.repeat(60) }], new Date(2026, 2, 10))
    for (const line of long.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    }
    expect(long.replace(/\r\n /g, '')).toContain(`SUMMARY:Take ${'Ü'.repeat(60)} (1 tablet)`)
  })
})
