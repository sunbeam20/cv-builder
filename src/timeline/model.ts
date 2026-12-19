import type { Education, Experience, Resume } from '../types'
import { uid } from '../lib/helpers'

// ---------------------------------------------------------------------------
// Entries
// ---------------------------------------------------------------------------

export type EntryKind = 'work' | 'study' | 'milestone'

/** A calendar month written as 'YYYY-MM'. */
export type YearMonth = string

export interface TimelineEntry {
  id: string
  kind: EntryKind
  title: string
  org: string
  start: YearMonth
  /** An empty end means the entry is ongoing. Milestones never have an end. */
  end: YearMonth | ''
}

export const KIND_LABELS: Record<EntryKind, string> = {
  work: 'Work',
  study: 'Study',
  milestone: 'Milestone',
}

const MIN_YEAR = 1900
const MAX_YEAR = 2100

const pad2 = (value: number): string => String(value).padStart(2, '0')

const makeYearMonth = (year: number, month: number): YearMonth | null => {
  if (!Number.isInteger(year) || !Number.isInteger(month)) return null
  if (year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > 12) return null
  return `${year}-${pad2(month)}`
}

/** True for a well-formed 'YYYY-MM' between 1900 and 2100. */
export const isYearMonth = (value: unknown): value is YearMonth => {
  if (typeof value !== 'string') return false
  const match = /^(\d{4})-(\d{2})$/.exec(value)
  if (!match) return false
  return makeYearMonth(Number(match[1]), Number(match[2])) !== null
}

/** Months since year 0, so ranges can be compared and measured. */
export const monthIndex = (value: YearMonth): number => {
  const [year, month] = value.split('-').map(Number)
  return (year ?? 0) * 12 + ((month ?? 1) - 1)
}

export const fromMonthIndex = (index: number): YearMonth =>
  `${Math.floor(index / 12)}-${pad2((((index % 12) + 12) % 12) + 1)}`

export const currentYearMonth = (date: Date = new Date()): YearMonth =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`

const MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

const SHORT_MONTHS = MONTH_NAMES.map((name) => name.charAt(0).toUpperCase() + name.slice(1, 3))

const SEASONS: Record<string, number> = { winter: 1, spring: 3, summer: 6, fall: 9, autumn: 9 }

const PRESENT_WORDS = new Set(['present', 'current', 'currently', 'now', 'today', 'ongoing', 'to date', 'date'])

const normalise = (text: string): string => text.trim().toLowerCase().replace(/\s+/g, ' ')

/** True for words like "Present", "Current" or "now" that mean an ongoing entry. */
export const isPresentText = (text: string | null | undefined): boolean =>
  typeof text === 'string' && PRESENT_WORDS.has(normalise(text))

const monthFromWord = (word: string): number | null => {
  if (word in SEASONS) return SEASONS[word] ?? null
  if (word === 'sept') return 9
  if (word.length < 3) return null
  const index = MONTH_NAMES.findIndex((name) => name.startsWith(word))
  return index === -1 ? null : index + 1
}

/**
 * Parse free-text CV dates into 'YYYY-MM'. Accepts "Mar 2021", "March 2021",
 * "2021-03", "03/2021", "2021" (January) and seasons like "Fall 2019".
 * Returns null for empty text, words meaning "present" and anything it can't read.
 */
export function parseLooseDate(text: string | null | undefined): YearMonth | null {
  if (typeof text !== 'string') return null
  const value = normalise(text)
  if (!value || PRESENT_WORDS.has(value)) return null

  const isoLike = /^(\d{4})[-/.](\d{1,2})(?:[-/.]\d{1,2})?$/.exec(value)
  if (isoLike) return makeYearMonth(Number(isoLike[1]), Number(isoLike[2]))

  const monthFirst = /^(\d{1,2})[-/.](\d{4})$/.exec(value)
  if (monthFirst) return makeYearMonth(Number(monthFirst[2]), Number(monthFirst[1]))

  const named = /^([a-z]+)\.?[\s,-]+(\d{4})$/.exec(value)
  if (named) {
    const month = monthFromWord(named[1] ?? '')
    return month === null ? null : makeYearMonth(Number(named[2]), month)
  }

  const yearOnly = /^(\d{4})$/.exec(value)
  if (yearOnly) return makeYearMonth(Number(yearOnly[1]), 1)

  return null
}

/** "Mar 2021" for display. */
export const formatYearMonth = (value: YearMonth): string => {
  if (!isYearMonth(value)) return ''
  const [year, month] = value.split('-').map(Number)
  return `${SHORT_MONTHS[(month ?? 1) - 1]} ${year}`
}

/** "Mar 2021 – Present", "2019", or "" when the start is missing. */
export const formatEntryRange = (entry: TimelineEntry): string => {
  if (!isYearMonth(entry.start)) return ''
  const start = formatYearMonth(entry.start)
  if (entry.kind === 'milestone') return start
  const end = isYearMonth(entry.end) ? formatYearMonth(entry.end) : 'Present'
  return `${start} – ${end}`
}

export const newEntry = (kind: EntryKind, start: YearMonth = currentYearMonth()): TimelineEntry => ({
  id: uid(),
  kind,
  title: '',
  org: '',
  start,
  end: '',
})

const startKey = (entry: TimelineEntry): string => (isYearMonth(entry.start) ? entry.start : '9999-99')

const endKey = (entry: TimelineEntry): string => {
  if (entry.kind === 'milestone') return startKey(entry)
  return isYearMonth(entry.end) ? entry.end : '9999-98'
}

/** Oldest first; entries without a valid start go last. Returns a new array. */
export const sortEntries = (entries: readonly TimelineEntry[]): TimelineEntry[] =>
  [...entries].sort(
    (a, b) =>
      startKey(a).localeCompare(startKey(b)) ||
      endKey(a).localeCompare(endKey(b)) ||
      a.title.localeCompare(b.title),
  )

// ---------------------------------------------------------------------------
// CV Builder import
// ---------------------------------------------------------------------------

export interface ImportResult {
  name: string
  headline: string
  entries: TimelineEntry[]
  /** CV items left out because they had no readable date or no text. */
  skipped: number
}

const parseRange = (
  startText: string,
  endText: string,
  current: boolean,
): { start: YearMonth; end: YearMonth | '' } | null => {
  const end = current ? null : parseLooseDate(endText)
  const start = parseLooseDate(startText) ?? end
  if (!start) return null
  if (current || !end) return { start, end: '' }
  return end < start ? { start: end, end: start } : { start, end }
}

export const experienceToEntry = (experience: Experience): TimelineEntry | null => {
  const role = experience.role.trim()
  const company = experience.company.trim()
  const title = role || company
  const range = parseRange(experience.start, experience.end, experience.current)
  if (!title || !range) return null
  return { id: uid(), kind: 'work', title, org: role ? company : '', ...range }
}

export const educationToEntry = (education: Education): TimelineEntry | null => {
  const school = education.school.trim()
  const degree = [education.degree.trim(), education.field.trim()].filter(Boolean).join(' in ')
  const title = degree || school
  const range = parseRange(education.start, education.end, false)
  if (!title || !range) return null
  return { id: uid(), kind: 'study', title, org: degree ? school : '', ...range }
}

/** True when the CV has anything this tool can use. */
export const resumeHasTimelineData = (resume: Resume): boolean =>
  Boolean(
    resume.experience.length ||
      resume.education.length ||
      resume.profile.fullName.trim() ||
      resume.profile.headline.trim(),
  )

/** Map CV experience to work entries, education to study entries, and the profile to the header. */
export function importFromResume(resume: Resume): ImportResult {
  const mapped = [
    ...resume.experience.map(experienceToEntry),
    ...resume.education.map(educationToEntry),
  ]
  const entries = mapped.filter((entry): entry is TimelineEntry => entry !== null)
  return {
    name: resume.profile.fullName.trim(),
    headline: resume.profile.headline.trim(),
    entries: sortEntries(entries),
    skipped: mapped.length - entries.length,
  }
}

// ---------------------------------------------------------------------------
// Sample data
// ---------------------------------------------------------------------------

export const SAMPLE_NAME = 'Alex Rivera'
export const SAMPLE_HEADLINE = 'Senior Product Designer'

export const sampleEntries = (): TimelineEntry[] =>
  sortEntries([
    { id: uid(), kind: 'study', title: 'BA in Graphic Design', org: 'Lakeside University', start: '2012-09', end: '2016-06' },
    { id: uid(), kind: 'work', title: 'Junior Designer', org: 'Pixel & Co', start: '2016-07', end: '2018-12' },
    { id: uid(), kind: 'work', title: 'Product Designer', org: 'Northwind', start: '2019-01', end: '2022-03' },
    { id: uid(), kind: 'study', title: 'UX Research Certificate', org: 'Online', start: '2020-02', end: '2020-10' },
    { id: uid(), kind: 'milestone', title: 'First conference talk', org: '', start: '2021-05', end: '' },
    { id: uid(), kind: 'work', title: 'Senior Product Designer', org: 'Brightlayer', start: '2022-04', end: '' },
    { id: uid(), kind: 'milestone', title: 'Led the design system', org: 'Brightlayer', start: '2024-02', end: '' },
  ])

// ---------------------------------------------------------------------------
// Sizes and themes
// ---------------------------------------------------------------------------

export type SizeId = 'square' | 'landscape' | 'portrait'

export interface PosterSize {
  id: SizeId
  label: string
  hint: string
  width: number
  height: number
}

export const POSTER_SIZES: PosterSize[] = [
  { id: 'square', label: 'Square', hint: 'LinkedIn post', width: 1200, height: 1200 },
  { id: 'landscape', label: 'Landscape', hint: 'Link preview', width: 1200, height: 627 },
  { id: 'portrait', label: 'Portrait', hint: 'Mobile feed', width: 1080, height: 1350 },
]

export const findSize = (id: string): PosterSize =>
  POSTER_SIZES.find((size) => size.id === id) ?? POSTER_SIZES[0]!

export type ThemeId = 'indigo' | 'midnight' | 'sunset' | 'mono' | 'forest'

export interface PosterTheme {
  id: ThemeId
  name: string
  /** One colour for a flat background, two or more for a diagonal gradient. */
  background: string[]
  text: string
  muted: string
  faint: string
  grid: string
  axis: string
  work: string
  study: string
  milestone: string
  accent: string
  badgeText: string
  /** Ring around milestone dots; usually the background colour. */
  ring: string
  /** The "still going" dot drawn at the end of ongoing bars. */
  pulse: string
}

export const POSTER_THEMES: PosterTheme[] = [
  {
    id: 'indigo',
    name: 'Indigo',
    background: ['#ffffff', '#eef2ff'],
    text: '#1e1b4b',
    muted: '#475569',
    faint: '#64748b',
    grid: '#e0e7ff',
    axis: '#a5b4fc',
    work: '#4f46e5',
    study: '#0ea5e9',
    milestone: '#f59e0b',
    accent: '#4f46e5',
    badgeText: '#ffffff',
    ring: '#ffffff',
    pulse: '#ffffff',
  },
  {
    id: 'midnight',
    name: 'Midnight',
    background: ['#0f172a', '#1e1b4b'],
    text: '#f8fafc',
    muted: '#cbd5e1',
    faint: '#94a3b8',
    grid: '#1e293b',
    axis: '#475569',
    work: '#818cf8',
    study: '#22d3ee',
    milestone: '#fbbf24',
    accent: '#a78bfa',
    badgeText: '#0f172a',
    ring: '#0f172a',
    pulse: '#0f172a',
  },
  {
    id: 'sunset',
    name: 'Sunset',
    background: ['#fb923c', '#f43f5e', '#be185d'],
    text: '#ffffff',
    muted: '#ffe4e6',
    faint: '#fecdd3',
    grid: '#fda4af',
    axis: '#ffe4e6',
    work: '#ffffff',
    study: '#fde68a',
    milestone: '#312e81',
    accent: '#fff7ed',
    badgeText: '#be185d',
    ring: '#ffffff',
    pulse: '#f43f5e',
  },
  {
    id: 'mono',
    name: 'Mono',
    background: ['#ffffff'],
    text: '#111111',
    muted: '#4b5563',
    faint: '#6b7280',
    grid: '#e5e7eb',
    axis: '#111111',
    work: '#111111',
    study: '#9ca3af',
    milestone: '#111111',
    accent: '#111111',
    badgeText: '#ffffff',
    ring: '#ffffff',
    pulse: '#ffffff',
  },
  {
    id: 'forest',
    name: 'Forest',
    background: ['#f0fdf4', '#dcfce7'],
    text: '#052e16',
    muted: '#166534',
    faint: '#15803d',
    grid: '#bbf7d0',
    axis: '#4ade80',
    work: '#15803d',
    study: '#0d9488',
    milestone: '#ea580c',
    accent: '#15803d',
    badgeText: '#ffffff',
    ring: '#f0fdf4',
    pulse: '#ffffff',
  },
]

export const findTheme = (id: string): PosterTheme =>
  POSTER_THEMES.find((theme) => theme.id === id) ?? POSTER_THEMES[0]!

/** System fonts only, so the exported image needs no web fonts. */
export const FONT_STACK =
  "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"

// ---------------------------------------------------------------------------
// Text measuring (an estimate; the layout has no access to a real font)
// ---------------------------------------------------------------------------

const NARROW = new Set([...'ijlI.,:;!|\'`()[]{} ftr'])
const WIDE = new Set([...'mwMW@%&'])

const charWidth = (char: string): number => {
  if (NARROW.has(char)) return 0.32
  if (WIDE.has(char)) return 0.92
  if (/[A-Z]/.test(char)) return 0.7
  if (/[0-9]/.test(char)) return 0.58
  if (/[a-z]/.test(char)) return 0.56
  if ((char.codePointAt(0) ?? 0) >= 0x2e80) return 1.02
  return 0.62
}

/** Generous width estimate for system sans-serif text, in px. */
export const estimateTextWidth = (text: string, fontSize: number, weight = 400): number => {
  let units = 0
  for (const char of text) units += charWidth(char)
  return units * fontSize * (weight >= 600 ? 1.07 : 1)
}

/** Truncate with an ellipsis so the estimated width fits `maxWidth`. */
export const fitText = (text: string, maxWidth: number, fontSize: number, weight = 400): string => {
  const clean = text.trim()
  if (estimateTextWidth(clean, fontSize, weight) <= maxWidth) return clean
  const chars = [...clean]
  for (let length = chars.length - 1; length > 0; length -= 1) {
    const candidate = `${chars.slice(0, length).join('').trimEnd()}…`
    if (estimateTextWidth(candidate, fontSize, weight) <= maxWidth) return candidate
  }
  return estimateTextWidth('…', fontSize, weight) <= maxWidth ? '…' : ''
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

/**
 * Greedy first-fit lane assignment. Spans that touch (one ends where the next
 * starts) share a lane; overlapping spans stack. Returns lanes in input order.
 */
export function assignLanes(spans: readonly { start: number; end: number }[], gap = 0): number[] {
  const order = spans.map((_, index) => index).sort((a, b) => spans[a]!.start - spans[b]!.start || a - b)
  const laneEnds: number[] = []
  const lanes = new Array<number>(spans.length).fill(0)
  for (const index of order) {
    const span = spans[index]!
    let lane = laneEnds.findIndex((end) => end + gap <= span.start + 1e-6)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(span.end)
    } else {
      laneEnds[lane] = span.end
    }
    lanes[index] = lane
  }
  return lanes
}

export interface AxisTick {
  /** Month index (see `monthIndex`). */
  month: number
  label: string
}

const TICK_STEPS = [1, 3, 6, 12, 24, 60, 120, 240, 600]

/** Ticks on round month or year boundaries, using the smallest step that fits `maxTicks`. */
export function axisTicks(startMonth: number, endMonth: number, maxTicks: number): { step: number; ticks: AxisTick[] } {
  const limit = Math.max(2, Math.floor(maxTicks))
  for (const step of TICK_STEPS) {
    const first = Math.ceil(startMonth / step) * step
    const count = Math.floor((endMonth - first) / step) + 1
    if (count <= limit || step === TICK_STEPS[TICK_STEPS.length - 1]) {
      const ticks: AxisTick[] = []
      for (let month = first; month <= endMonth; month += step) {
        const year = Math.floor(month / 12)
        const monthOfYear = month - year * 12
        ticks.push({ month, label: monthOfYear === 0 ? String(year) : (SHORT_MONTHS[monthOfYear] ?? '') })
      }
      return { step, ticks }
    }
  }
  return { step: 12, ticks: [] }
}

export type TextTone = 'strong' | 'muted' | 'faint' | 'accent' | 'badge'
export type TextRole = 'name' | 'headline' | 'stat' | 'title' | 'org' | 'tick' | 'legend' | 'footer' | 'badge'
export type RectFill = 'work' | 'study' | 'accent' | 'badge'

export interface PosterText {
  key: string
  role: TextRole
  text: string
  x: number
  /** Alphabetic baseline. */
  y: number
  size: number
  weight: number
  anchor: 'start' | 'middle' | 'end'
  tone: TextTone
  /** Estimated rendered width. */
  width: number
  entryId?: string
}

export interface PosterRect {
  key: string
  x: number
  y: number
  width: number
  height: number
  rx: number
  fill: RectFill
  entryId?: string
}

export interface PosterDot {
  key: string
  cx: number
  cy: number
  r: number
  fill: 'milestone' | 'pulse'
  /** Stroke width of a ring in the theme's ring colour; 0 for none. */
  ring: number
  entryId?: string
}

export interface PosterLine {
  key: string
  x1: number
  y1: number
  x2: number
  y2: number
  tone: 'grid' | 'axis' | 'stem'
  width: number
  dashed: boolean
}

export interface LaidOutEntry {
  id: string
  kind: EntryKind
  lane: number
  ongoing: boolean
  /** Horizontal extent of the bar, or the dot for milestones. */
  x1: number
  x2: number
}

export interface TimelineLayout {
  width: number
  height: number
  /** Month indices; `end` is exclusive and always a January. */
  domain: { start: number; end: number }
  tickStep: number
  ticks: (AxisTick & { x: number })[]
  lanes: number
  entries: LaidOutEntry[]
  lines: PosterLine[]
  rects: PosterRect[]
  dots: PosterDot[]
  texts: PosterText[]
}

export interface LayoutOptions {
  name?: string
  headline?: string
  /** The current month; defaults to today. Ongoing entries run to the end of it. */
  now?: YearMonth
  /** Marks the poster as an example. */
  example?: boolean
}

const round = (value: number): number => Math.round(value * 10) / 10

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`

const UNTITLED: Record<EntryKind, string> = {
  work: 'Untitled role',
  study: 'Untitled study',
  milestone: 'Untitled milestone',
}

/** Space for each lane at full size. */
const BASE_PITCH = 100
/** Label scales tried, largest first, when the lanes leave spare room. */
const GROWTH_STEPS = [1.4, 1.25, 1.1]
/** Extra spacing allowed between rows, as a multiple of the row size. */
const MAX_PITCH_SPREAD = 1.25

/**
 * Everything needed to draw the poster, in canvas pixels. Pure: no DOM, no
 * fonts. Text widths are estimates, kept generous so labels stay in bounds.
 */
export function layoutTimeline(
  entries: readonly TimelineEntry[],
  size: { width: number; height: number },
  options: LayoutOptions = {},
): TimelineLayout {
  const W = size.width
  const H = size.height
  const s = Math.sqrt(W * H) / 1200
  const pad = Math.round(72 * s)
  const plotLeft = pad
  const plotRight = W - pad
  const plotW = plotRight - plotLeft
  const now = monthIndex(options.now && isYearMonth(options.now) ? options.now : currentYearMonth())

  const texts: PosterText[] = []
  const rects: PosterRect[] = []
  const dots: PosterDot[] = []
  const lines: PosterLine[] = []

  const addText = (text: Omit<PosterText, 'width'>) => {
    if (!text.text) return
    texts.push({
      ...text,
      x: round(text.x),
      y: round(text.y),
      size: round(text.size),
      width: round(estimateTextWidth(text.text, round(text.size), text.weight)),
    })
  }

  // Spans in month indices, end exclusive.
  const spans = sortEntries(entries)
    .filter((entry) => isYearMonth(entry.start))
    .map((entry) => {
      const start = monthIndex(entry.start)
      if (entry.kind === 'milestone') return { entry, start, end: start + 1, ongoing: false }
      const ongoing = !isYearMonth(entry.end)
      const end = Math.max(ongoing ? now + 1 : monthIndex(entry.end) + 1, start + 1)
      return { entry, start, end, ongoing }
    })

  const minStart = spans.length ? Math.min(...spans.map((span) => span.start)) : now
  const maxEnd = spans.length ? Math.max(...spans.map((span) => span.end)) : now + 1
  const domainStart = Math.floor(minStart / 12) * 12
  const domainEnd = Math.max(Math.ceil(maxEnd / 12) * 12, domainStart + 12)
  const xOf = (month: number): number => plotLeft + ((month - domainStart) / (domainEnd - domainStart)) * plotW

  // --- Header --------------------------------------------------------------
  rects.push({ key: 'accent', x: pad, y: pad, width: round(56 * s), height: round(8 * s), rx: round(4 * s), fill: 'accent' })

  if (options.example) {
    const badgeSize = 15 * s
    const label = 'EXAMPLE'
    const badgeW = estimateTextWidth(label, round(badgeSize), 700) + 28 * s
    const badgeH = badgeSize + 16 * s
    rects.push({ key: 'badge', x: round(plotRight - badgeW), y: pad, width: round(badgeW), height: round(badgeH), rx: round(badgeH / 2), fill: 'badge' })
    addText({ key: 'badge', role: 'badge', text: label, x: plotRight - badgeW / 2, y: pad + 8 * s + badgeSize * 0.78, size: badgeSize, weight: 700, anchor: 'middle', tone: 'badge' })
  }

  let cursor = pad + 36 * s
  const nameText = options.name?.trim() || 'My career'
  let nameSize = 64 * s
  while (nameSize > 40 * s && estimateTextWidth(nameText, nameSize, 700) > plotW) nameSize -= 2 * s
  const nameY = cursor + nameSize * 0.8
  addText({ key: 'name', role: 'name', text: fitText(nameText, plotW, nameSize, 700), x: plotLeft, y: nameY, size: nameSize, weight: 700, anchor: 'start', tone: 'strong' })
  cursor = nameY + nameSize * 0.25

  const headline = options.headline?.trim() ?? ''
  if (headline) {
    const headlineSize = 28 * s
    const y = cursor + 12 * s + headlineSize * 0.8
    addText({ key: 'headline', role: 'headline', text: fitText(headline, plotW, headlineSize), x: plotLeft, y, size: headlineSize, weight: 400, anchor: 'start', tone: 'muted' })
    cursor = y + headlineSize * 0.25
  }

  const counts = { work: 0, study: 0, milestone: 0 }
  for (const span of spans) counts[span.entry.kind] += 1
  if (spans.length) {
    const lastEnd = Math.max(...spans.map((span) => span.end - 1))
    const range = `${Math.floor(minStart / 12)} – ${spans.some((span) => span.ongoing) ? 'Present' : Math.floor(lastEnd / 12)}`
    const parts = [
      range,
      counts.work ? plural(counts.work, 'role', 'roles') : '',
      counts.study ? plural(counts.study, 'study', 'studies') : '',
      counts.milestone ? plural(counts.milestone, 'milestone', 'milestones') : '',
    ].filter(Boolean)
    const statSize = 21 * s
    const y = cursor + 14 * s + statSize * 0.8
    addText({ key: 'stat', role: 'stat', text: fitText(parts.join('  ·  '), plotW, statSize, 600), x: plotLeft, y, size: statSize, weight: 600, anchor: 'start', tone: 'accent' })
    cursor = y + statSize * 0.25
  }
  const gridTop = cursor + 44 * s

  // --- Footer and legend ---------------------------------------------------
  const footerSize = 16 * s
  const footerY = H - pad - footerSize * 0.25
  addText({ key: 'footer', role: 'footer', text: 'Made with Tinker Tools', x: plotRight, y: footerY, size: footerSize, weight: 400, anchor: 'end', tone: 'faint' })

  const legendKinds = (['work', 'study', 'milestone'] as const).filter((kind) => counts[kind] > 0 || spans.length === 0)
  let legendX = plotLeft
  const swatchMid = footerY - footerSize * 0.32
  for (const kind of legendKinds) {
    if (kind === 'milestone') {
      const r = 6 * s
      dots.push({ key: 'legend-milestone', cx: round(legendX + r), cy: round(swatchMid), r: round(r), fill: 'milestone', ring: 0 })
      legendX += 2 * r + 8 * s
    } else {
      const w = 22 * s
      const h = 10 * s
      rects.push({ key: `legend-${kind}`, x: round(legendX), y: round(swatchMid - h / 2), width: round(w), height: round(h), rx: round(h / 2), fill: kind })
      legendX += w + 8 * s
    }
    const label = KIND_LABELS[kind]
    addText({ key: `legend-${kind}`, role: 'legend', text: label, x: legendX, y: footerY, size: footerSize, weight: 400, anchor: 'start', tone: 'muted' })
    legendX += estimateTextWidth(label, round(footerSize)) + 22 * s
  }

  // --- Axis ----------------------------------------------------------------
  const tickSize = 20 * s
  const tickLabelY = footerY - footerSize * 0.8 - 40 * s - tickSize * 0.25
  const axisY = tickLabelY - tickSize * 0.8 - 14 * s
  const { step, ticks } = axisTicks(domainStart, domainEnd, plotW / (95 * s))
  const placedTicks = ticks.map((tick) => ({ ...tick, x: round(xOf(tick.month)) }))
  for (const tick of placedTicks) {
    lines.push({ key: `grid-${tick.month}`, x1: tick.x, y1: round(gridTop), x2: tick.x, y2: round(axisY), tone: 'grid', width: round(Math.max(1, 1.5 * s)), dashed: false })
    lines.push({ key: `tick-${tick.month}`, x1: tick.x, y1: round(axisY), x2: tick.x, y2: round(axisY + 8 * s), tone: 'axis', width: round(Math.max(1, 2 * s)), dashed: false })
    addText({ key: `tick-${tick.month}`, role: 'tick', text: tick.label, x: tick.x, y: tickLabelY, size: tickSize, weight: tick.month % 12 === 0 ? 600 : 400, anchor: 'middle', tone: 'faint' })
  }
  lines.push({ key: 'axis', x1: plotLeft, y1: round(axisY), x2: plotRight, y2: round(axisY), tone: 'axis', width: round(Math.max(1, 2 * s)), dashed: false })

  // --- Entries: horizontal placement and lanes -----------------------------
  const gap = 14 * s
  const minBarW = 12 * s
  const fullTitle = 22 * s
  const fullOrg = 17 * s

  const geometry = spans.map((span) => {
    const isMilestone = span.entry.kind === 'milestone'
    let x1: number
    let x2: number
    if (isMilestone) {
      x1 = Math.min(Math.max(xOf(span.start + 0.5), plotLeft + 12 * s), plotRight - 12 * s)
      x2 = x1
    } else {
      x1 = xOf(span.start)
      x2 = Math.max(xOf(span.end), x1 + minBarW)
      if (x2 > plotRight) {
        x2 = plotRight
        x1 = Math.min(x1, plotRight - minBarW)
      }
    }
    return {
      span,
      isMilestone,
      x1,
      x2,
      title: span.entry.title.trim() || UNTITLED[span.entry.kind],
      org: span.entry.org.trim(),
    }
  })

  /** Label room and lanes when labels are drawn at `scale` times full size. */
  const place = (scale: number) => {
    const minLabelW = Math.min(plotW, 300 * s * scale)
    const items = geometry.map((item) => {
      const labelStart = item.isMilestone ? item.x1 - 12 * s : item.x1
      const available = Math.min(plotW, item.isMilestone ? minLabelW : Math.max(item.x2 - item.x1 - gap, minLabelW))
      // Drawn at `drawScale` <= `scale`, a label only gets narrower, so lanes stay valid.
      const labelWidth = (drawScale: number): number =>
        Math.min(
          available,
          Math.max(
            estimateTextWidth(item.title, fullTitle * drawScale, 700),
            item.org ? estimateTextWidth(item.org, fullOrg * drawScale) : 0,
          ),
        )
      const labelX = (drawScale: number): number =>
        Math.max(plotLeft, Math.min(labelStart, plotRight - labelWidth(drawScale)))
      const extentStart = Math.min(item.isMilestone ? item.x1 - 12 * s : item.x1, labelX(scale))
      const extentEnd = Math.max(item.isMilestone ? item.x1 + 12 * s : item.x2, labelX(scale) + labelWidth(scale) + gap)
      return { ...item, available, labelX, extentStart, extentEnd }
    })
    const lanes = assignLanes(items.map((item) => ({ start: item.extentStart, end: item.extentEnd })))
    return { items, lanes, laneCount: lanes.length ? Math.max(...lanes) + 1 : 0 }
  }

  // --- Entries: vertical placement ----------------------------------------
  const areaTop = gridTop + 12 * s
  const areaBottom = axisY - 18 * s
  const areaH = Math.max(0, areaBottom - areaTop)
  const basePitch = BASE_PITCH * s

  // Grow rows and text when there is room (the feed shows posters small);
  // otherwise shrink them until every lane fits.
  let placement = place(1)
  let k = 1
  for (const scale of GROWTH_STEPS) {
    const attempt = place(scale)
    if (attempt.laneCount * basePitch * scale <= areaH) {
      placement = attempt
      k = scale
      break
    }
  }
  const { items: placed, lanes, laneCount } = placement
  if (laneCount && laneCount * basePitch * k > areaH) k = areaH / (laneCount * basePitch)
  const pitch = laneCount ? Math.min(basePitch * k * MAX_PITCH_SPREAD, areaH / laneCount) : 0
  const blockTop = areaTop + (areaH - laneCount * pitch) / 2

  const titleSize = fullTitle * k
  const orgSize = fullOrg * k
  const barH = 16 * s * k
  const contentH = titleSize * 0.8 + titleSize * 0.25 + 4 * s * k + orgSize * 1.05 + 8 * s * k + barH
  const laidOut: LaidOutEntry[] = []

  placed.forEach((item, index) => {
    const lane = lanes[index] ?? 0
    const { entry, ongoing } = item.span
    const rowTop = blockTop + lane * pitch + Math.max(0, (pitch - contentH) / 2)
    const barY = rowTop + contentH - barH
    const orgY = barY - 8 * s * k - orgSize * 0.25
    const titleY = item.org ? orgY - orgSize * 0.8 - 4 * s * k - titleSize * 0.25 : orgY

    const x = item.labelX(k)
    const titleText = fitText(item.title, item.available, titleSize, 700)
    addText({ key: `title-${entry.id}`, role: 'title', text: titleText, x, y: titleY, size: titleSize, weight: 700, anchor: 'start', tone: 'strong', entryId: entry.id })
    if (item.org) {
      addText({ key: `org-${entry.id}`, role: 'org', text: fitText(item.org, item.available, orgSize), x, y: orgY, size: orgSize, weight: 400, anchor: 'start', tone: 'muted', entryId: entry.id })
    }

    if (item.isMilestone) {
      const r = 10 * s * k
      const ring = 3 * s * k
      const cy = barY + barH / 2
      lines.push({ key: `stem-${entry.id}`, x1: round(item.x1), y1: round(cy + r), x2: round(item.x1), y2: round(axisY), tone: 'stem', width: round(Math.max(1, 1.5 * s)), dashed: true })
      dots.push({ key: `milestone-${entry.id}`, cx: round(item.x1), cy: round(cy), r: round(r), fill: 'milestone', ring: round(ring), entryId: entry.id })
    } else {
      const inset = Math.min(3 * s, (item.x2 - item.x1) / 4)
      const barX = item.x1 + inset
      const barW = item.x2 - item.x1 - inset * 2
      rects.push({ key: `bar-${entry.id}`, x: round(barX), y: round(barY), width: round(barW), height: round(barH), rx: round(barH / 2), fill: entry.kind === 'study' ? 'study' : 'work', entryId: entry.id })
      if (ongoing) {
        dots.push({ key: `pulse-${entry.id}`, cx: round(barX + barW - barH / 2), cy: round(barY + barH / 2), r: round(barH * 0.22), fill: 'pulse', ring: 0, entryId: entry.id })
      }
    }
    laidOut.push({ id: entry.id, kind: entry.kind, lane, ongoing, x1: round(item.x1), x2: round(item.x2) })
  })

  return {
    width: W,
    height: H,
    domain: { start: domainStart, end: domainEnd },
    tickStep: step,
    ticks: placedTicks,
    lanes: laneCount,
    entries: laidOut,
    lines,
    rects,
    dots,
    texts,
  }
}

/** Bounding box of a laid-out text, from its anchor, estimated width and font size. */
export const textBounds = (text: PosterText): { x1: number; y1: number; x2: number; y2: number } => {
  const left = text.anchor === 'start' ? text.x : text.anchor === 'middle' ? text.x - text.width / 2 : text.x - text.width
  return { x1: left, y1: text.y - text.size * 0.8, x2: left + text.width, y2: text.y + text.size * 0.25 }
}
