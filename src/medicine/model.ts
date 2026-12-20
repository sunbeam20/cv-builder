export interface Medicine {
  id: string
  name: string
  dosage: string
  /** Daily dose times as HH:MM, sorted. */
  times: string[]
  /** Doses remaining before a refill is needed. */
  remaining: number
  createdAt: string
}

export const REFILL_THRESHOLD = 5

export const dateKey = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/

export const normalizeTime = (value: string): string | null => {
  const trimmed = value.trim()
  if (!TIME_RE.test(trimmed)) return null
  const [hours = '0', minutes = '00'] = trimmed.split(':')
  return `${hours.padStart(2, '0')}:${minutes}`
}

export const parseTimes = (value: string): string[] =>
  [...new Set(value.split(/[,\s]+/).map(normalizeTime).filter((time): time is string => time !== null))].sort()

export const doseKey = (medicineId: string, date: string, time: string): string =>
  `${medicineId}|${date}|${time}`

export interface ScheduledDose {
  time: string
  key: string
  taken: boolean
  overdue: boolean
  future: boolean
}

/** Today's schedule for a medicine, with taken/overdue flags. */
export function scheduledDoses(
  medicine: Medicine,
  taken: Record<string, boolean>,
  now: Date = new Date(),
): ScheduledDose[] {
  const date = dateKey(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  return medicine.times.map((time) => {
    const [hours = 0, minutes = 0] = time.split(':').map(Number)
    const at = hours * 60 + minutes
    const key = doseKey(medicine.id, date, time)
    return {
      time,
      key,
      taken: Boolean(taken[key]),
      overdue: !taken[key] && at < nowMinutes,
      future: at > nowMinutes,
    }
  })
}

export const needsRefill = (medicine: Medicine): boolean => medicine.remaining <= REFILL_THRESHOLD

export const createMedicine = (input: {
  name: string
  dosage?: string
  times?: string[]
  remaining?: number
}): Medicine => ({
  id: Math.random().toString(36).slice(2, 11),
  name: input.name.trim(),
  dosage: input.dosage?.trim() ?? '',
  times: input.times && input.times.length > 0 ? [...input.times].sort() : ['09:00'],
  remaining: Math.max(0, Math.round(input.remaining ?? 30)),
  createdAt: new Date().toISOString(),
})

export interface DayProgress {
  total: number
  taken: number
  percent: number
}

export function dayProgress(
  medicines: Medicine[],
  taken: Record<string, boolean>,
  now: Date = new Date(),
): DayProgress {
  let total = 0
  let done = 0
  for (const medicine of medicines) {
    for (const dose of scheduledDoses(medicine, taken, now)) {
      total += 1
      if (dose.taken) done += 1
    }
  }
  return { total, taken: done, percent: total ? Math.round((done / total) * 100) : 0 }
}

const timeToMinutes = (time: string): number => {
  const [hours = 0, minutes = 0] = time.split(':').map(Number)
  return hours * 60 + minutes
}

/** Local date key of the day a medicine was added (doses before that were never scheduled). */
const createdKey = (medicine: Medicine): string => {
  const created = new Date(medicine.createdAt)
  return Number.isNaN(created.getTime()) ? '0000-00-00' : dateKey(created)
}

export interface AdherenceDay {
  key: string
  /** Short weekday name, e.g. "Mon". */
  label: string
  today: boolean
  /** Doses scheduled that day. */
  scheduled: number
  /** Doses due so far: all of them for past days, those whose time has come (or were ticked) today. */
  due: number
  taken: number
}

/** Last `days` days (oldest → newest, ending today) of taken vs. due doses. */
export function adherenceHistory(
  medicines: Medicine[],
  taken: Record<string, boolean>,
  now: Date,
  days = 7,
): AdherenceDay[] {
  const todayKey = dateKey(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const result: AdherenceDay[] = []
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset)
    const key = dateKey(day)
    const isToday = key === todayKey
    let scheduled = 0
    let due = 0
    let done = 0
    for (const medicine of medicines) {
      if (createdKey(medicine) > key) continue
      for (const time of medicine.times) {
        const wasTaken = Boolean(taken[doseKey(medicine.id, key, time)])
        scheduled += 1
        if (wasTaken) done += 1
        if (!isToday || wasTaken || timeToMinutes(time) <= nowMinutes) due += 1
      }
    }
    result.push({
      key,
      label: day.toLocaleDateString('en', { weekday: 'short' }),
      today: isToday,
      scheduled,
      due,
      taken: done,
    })
  }
  return result
}

/** Share of due doses taken over the window, or null when nothing was due. */
export const adherencePercent = (history: AdherenceDay[]): number | null => {
  const due = history.reduce((sum, day) => sum + day.due, 0)
  if (due === 0) return null
  const taken = history.reduce((sum, day) => sum + Math.min(day.taken, day.due), 0)
  return Math.round((taken / due) * 100)
}

export interface DueReminder {
  key: string
  medicine: Medicine
  time: string
}

/** How long after its time a missed dose still triggers a notification. */
export const NOTIFY_WINDOW_MINUTES = 60

/**
 * Doses that should notify now: their time has come within the last
 * `windowMinutes`, they aren't ticked, and they haven't notified already.
 */
export function dueReminders(
  medicines: Medicine[],
  taken: Record<string, boolean>,
  notified: Record<string, boolean>,
  now: Date,
  windowMinutes = NOTIFY_WINDOW_MINUTES,
): DueReminder[] {
  const today = dateKey(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const due: DueReminder[] = []
  for (const medicine of medicines) {
    for (const time of medicine.times) {
      const key = doseKey(medicine.id, today, time)
      const late = nowMinutes - timeToMinutes(time)
      if (late >= 0 && late < windowMinutes && !taken[key] && !notified[key]) {
        due.push({ key, medicine, time })
      }
    }
  }
  return due
}

/* --- Calendar export (.ics) ------------------------------------------------ */

const icsText = (value: string): string =>
  value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

const utf8Length = (char: string): number => {
  const code = char.codePointAt(0) ?? 0
  if (code < 0x80) return 1
  if (code < 0x800) return 2
  if (code < 0x10000) return 3
  return 4
}

/** Fold a content line at 75 octets (RFC 5545 §3.1) without splitting a character. */
const foldLine = (line: string): string => {
  const parts: string[] = []
  let current = ''
  let bytes = 0
  let limit = 75
  for (const char of line) {
    const size = utf8Length(char)
    if (bytes + size > limit) {
      parts.push(current)
      current = ''
      bytes = 0
      limit = 74 // continuation lines start with a space
    }
    current += char
    bytes += size
  }
  parts.push(current)
  return parts.join('\r\n ')
}

const pad2 = (value: number): string => String(value).padStart(2, '0')

const utcStamp = (date: Date): string =>
  `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(
    date.getUTCHours(),
  )}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`

export const doseSummary = (medicine: Medicine): string =>
  medicine.dosage ? `Take ${medicine.name} (${medicine.dosage})` : `Take ${medicine.name}`

/**
 * An iCalendar file with one daily repeating event per dose time, each with a
 * display alarm at the dose time. Times are "floating" (no time zone), so the
 * alarm rings at that local time wherever the calendar is.
 */
export function buildIcs(medicines: Medicine[], now: Date): string {
  const startDate = dateKey(now).replace(/-/g, '')
  const stamp = utcStamp(now)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tinker Tools//Medicine Reminder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Medicine reminders',
  ]
  for (const medicine of medicines) {
    const summary = icsText(doseSummary(medicine))
    for (const time of medicine.times) {
      const hhmm = time.replace(':', '')
      lines.push(
        'BEGIN:VEVENT',
        `UID:${medicine.id}-${hhmm}@medicine-reminder.tinker-tools`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${startDate}T${hhmm}00`,
        'DURATION:PT10M',
        'RRULE:FREQ=DAILY',
        `SUMMARY:${summary}`,
        `DESCRIPTION:${icsText(`Daily dose at ${time}. Exported from Medicine Reminder.`)}`,
        'TRANSP:TRANSPARENT',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${summary}`,
        'TRIGGER:PT0S',
        'END:VALARM',
        'END:VEVENT',
      )
    }
  }
  lines.push('END:VCALENDAR')
  return `${lines.map(foldLine).join('\r\n')}\r\n`
}
