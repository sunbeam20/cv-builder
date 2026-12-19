import { describe, expect, it } from 'vitest'
import type { Resume } from '../types'
import { emptyResume } from '../lib/helpers'
import { sampleResume } from '../lib/sampleData'
import {
  POSTER_SIZES,
  POSTER_THEMES,
  assignLanes,
  axisTicks,
  currentYearMonth,
  educationToEntry,
  estimateTextWidth,
  experienceToEntry,
  findSize,
  findTheme,
  fitText,
  formatEntryRange,
  formatYearMonth,
  fromMonthIndex,
  importFromResume,
  isPresentText,
  isYearMonth,
  layoutTimeline,
  monthIndex,
  parseLooseDate,
  resumeHasTimelineData,
  sampleEntries,
  sortEntries,
  textBounds,
  type EntryKind,
  type TimelineEntry,
  type TimelineLayout,
} from './model'

let seq = 0
const entry = (kind: EntryKind, start: string, end = '', title = `Entry ${++seq}`, org = 'Org'): TimelineEntry => ({
  id: `e${++seq}`,
  kind,
  title,
  org,
  start,
  end,
})

const SQUARE = findSize('square')
const NOW = '2026-12'

describe('parseLooseDate', () => {
  it.each([
    ['Mar 2021', '2021-03'],
    ['mar 2021', '2021-03'],
    ['Mar. 2021', '2021-03'],
    ['March 2021', '2021-03'],
    ['March, 2021', '2021-03'],
    ['Sept 2019', '2019-09'],
    ['sep-2019', '2019-09'],
    ['December 1999', '1999-12'],
    ['May 2020', '2020-05'],
    ['2021-03', '2021-03'],
    ['2021-3', '2021-03'],
    ['2021/03', '2021-03'],
    ['2021.11', '2021-11'],
    ['2021-03-15', '2021-03'],
    ['03/2021', '2021-03'],
    ['3/2021', '2021-03'],
    ['12-2020', '2020-12'],
    ['2021', '2021-01'],
    ['  2021  ', '2021-01'],
    ['Fall 2019', '2019-09'],
    ['spring 2020', '2020-03'],
  ])('reads %j as %s', (input, expected) => {
    expect(parseLooseDate(input)).toBe(expected)
  })

  it.each(['Present', 'present', 'Current', 'CURRENT', 'now', 'Now ', 'today', 'Ongoing'])(
    'returns null for the ongoing word %j',
    (input) => {
      expect(parseLooseDate(input)).toBeNull()
      expect(isPresentText(input)).toBe(true)
    },
  )

  it.each(['', '   '])('returns null for empty text %j', (input) => {
    expect(parseLooseDate(input)).toBeNull()
    expect(isPresentText(input)).toBe(false)
  })

  it.each([
    'abc',
    'TBD',
    '2021-13',
    '2021-00',
    '13/2021',
    '0/2021',
    'Foo 2021',
    'Ma 2021',
    'Marchy 2021',
    '20211',
    '21',
    'Mar 21',
    '1850',
    '2150',
    '2021-03-15T10:00',
    'March',
    '31/12/2021',
  ])('returns null for junk %j', (input) => {
    expect(parseLooseDate(input)).toBeNull()
    expect(isPresentText(input)).toBe(false)
  })

  it('returns null for non-strings', () => {
    expect(parseLooseDate(undefined)).toBeNull()
    expect(parseLooseDate(null)).toBeNull()
    expect(parseLooseDate(2021 as unknown as string)).toBeNull()
  })
})

describe('month helpers', () => {
  it('validates YYYY-MM strings', () => {
    expect(isYearMonth('2021-03')).toBe(true)
    expect(isYearMonth('2021-3')).toBe(false)
    expect(isYearMonth('2021-13')).toBe(false)
    expect(isYearMonth('0002-03')).toBe(false)
    expect(isYearMonth('')).toBe(false)
    expect(isYearMonth(undefined)).toBe(false)
  })

  it('round-trips month indices', () => {
    expect(monthIndex('2021-01')).toBe(2021 * 12)
    expect(monthIndex('2021-12') - monthIndex('2021-01')).toBe(11)
    expect(fromMonthIndex(monthIndex('1999-07'))).toBe('1999-07')
  })

  it('formats months and ranges for display', () => {
    expect(currentYearMonth(new Date(2024, 1, 15))).toBe('2024-02')
    expect(formatYearMonth('2021-03')).toBe('Mar 2021')
    expect(formatYearMonth('nope')).toBe('')
    expect(formatEntryRange(entry('work', '2018-06', '2021-02'))).toBe('Jun 2018 – Feb 2021')
    expect(formatEntryRange(entry('work', '2021-03', ''))).toBe('Mar 2021 – Present')
    expect(formatEntryRange(entry('milestone', '2019-05'))).toBe('May 2019')
    expect(formatEntryRange(entry('work', ''))).toBe('')
  })
})

describe('sortEntries', () => {
  it('orders by start, then end, and puts undated entries last', () => {
    const undated = entry('work', '', '', 'Undated')
    const ongoing = entry('work', '2020-01', '', 'Ongoing')
    const ended = entry('work', '2020-01', '2020-06', 'Ended')
    const early = entry('study', '2015-09', '2019-06', 'Early')
    const sorted = sortEntries([undated, ongoing, ended, early])
    expect(sorted.map((item) => item.title)).toEqual(['Early', 'Ended', 'Ongoing', 'Undated'])
  })

  it('does not mutate its input', () => {
    const list = [entry('work', '2020-01'), entry('work', '2010-01')]
    const copy = [...list]
    sortEntries(list)
    expect(list).toEqual(copy)
  })
})

describe('CV import mapping', () => {
  it('maps experience to work entries, education to study entries and the profile to the header', () => {
    const result = importFromResume(sampleResume())
    expect(result.name).toBe('Jordan Avery')
    expect(result.headline).toBe('Senior Frontend Engineer')
    expect(result.skipped).toBe(0)
    expect(result.entries.map(({ kind, title, org, start, end }) => ({ kind, title, org, start, end }))).toEqual([
      { kind: 'study', title: 'B.S. in Computer Science', org: 'University of Texas at Austin', start: '2014-01', end: '2018-01' },
      { kind: 'work', title: 'Frontend Engineer', org: 'BrightLayer', start: '2018-06', end: '2021-02' },
      { kind: 'work', title: 'Senior Frontend Engineer', org: 'Northwind Analytics', start: '2021-03', end: '' },
    ])
    expect(new Set(result.entries.map((item) => item.id)).size).toBe(3)
  })

  const experience = (patch: Partial<Resume['experience'][number]>): Resume['experience'][number] => ({
    id: 'x',
    company: 'Acme',
    role: 'Engineer',
    location: '',
    start: 'Jan 2020',
    end: 'Dec 2021',
    current: false,
    bullets: [],
    ...patch,
  })

  const education = (patch: Partial<Resume['education'][number]>): Resume['education'][number] => ({
    id: 'y',
    school: 'State University',
    degree: 'BSc',
    field: 'Physics',
    location: '',
    start: '2010',
    end: '2014',
    details: '',
    ...patch,
  })

  it('treats current, "Present" and a missing end as ongoing', () => {
    expect(experienceToEntry(experience({ end: 'Dec 2021', current: true }))?.end).toBe('')
    expect(experienceToEntry(experience({ end: 'Present' }))?.end).toBe('')
    expect(experienceToEntry(experience({ end: 'now' }))?.end).toBe('')
    expect(experienceToEntry(experience({ end: '' }))?.end).toBe('')
  })

  it('uses the end date when the start is missing, and swaps reversed ranges', () => {
    expect(experienceToEntry(experience({ start: '', end: '2019' }))).toMatchObject({ start: '2019-01', end: '2019-01' })
    expect(experienceToEntry(experience({ start: '2022-05', end: '2020-01' }))).toMatchObject({ start: '2020-01', end: '2022-05' })
  })

  it('falls back to the company when the role is blank', () => {
    expect(experienceToEntry(experience({ role: '  ' }))).toMatchObject({ title: 'Acme', org: '' })
  })

  it('skips items with no readable date or no text', () => {
    expect(experienceToEntry(experience({ start: '', end: '' }))).toBeNull()
    expect(experienceToEntry(experience({ start: 'sometime', end: 'later' }))).toBeNull()
    expect(experienceToEntry(experience({ role: '', company: '' }))).toBeNull()
    expect(educationToEntry(education({ degree: '', field: '', school: '' }))).toBeNull()
  })

  it('builds study titles from degree and field', () => {
    expect(educationToEntry(education({}))).toMatchObject({ kind: 'study', title: 'BSc in Physics', org: 'State University', start: '2010-01', end: '2014-01' })
    expect(educationToEntry(education({ degree: '' }))).toMatchObject({ title: 'Physics', org: 'State University' })
    expect(educationToEntry(education({ degree: '', field: '' }))).toMatchObject({ title: 'State University', org: '' })
  })

  it('counts skipped items and reports empty CVs', () => {
    const resume = emptyResume() as Resume
    expect(resumeHasTimelineData(resume)).toBe(false)
    expect(importFromResume(resume)).toEqual({ name: '', headline: '', entries: [], skipped: 0 })

    resume.experience = [experience({}), experience({ start: '', end: '' })]
    expect(resumeHasTimelineData(resume)).toBe(true)
    const result = importFromResume(resume)
    expect(result.entries).toHaveLength(1)
    expect(result.skipped).toBe(1)
  })
})

describe('assignLanes', () => {
  it('stacks overlapping spans', () => {
    expect(assignLanes([{ start: 0, end: 10 }, { start: 5, end: 15 }, { start: 8, end: 12 }])).toEqual([0, 1, 2])
  })

  it('keeps non-overlapping and touching spans in one lane', () => {
    expect(assignLanes([{ start: 0, end: 10 }, { start: 10, end: 20 }, { start: 25, end: 30 }])).toEqual([0, 0, 0])
  })

  it('reuses the first free lane and returns lanes in input order', () => {
    const lanes = assignLanes([
      { start: 20, end: 30 },
      { start: 0, end: 10 },
      { start: 5, end: 25 },
    ])
    expect(lanes).toEqual([0, 0, 1])
  })

  it('honours a gap between spans', () => {
    expect(assignLanes([{ start: 0, end: 10 }, { start: 12, end: 20 }], 5)).toEqual([0, 1])
  })
})

describe('axisTicks', () => {
  it('uses the smallest round step that fits', () => {
    const start = monthIndex('2021-01')
    expect(axisTicks(start, start + 12, 20).step).toBe(1)
    expect(axisTicks(start, start + 12, 8).step).toBe(3)
    expect(axisTicks(start, start + 120, 11).step).toBe(12)
    expect(axisTicks(start, start + 120, 6).step).toBe(24)
  })

  it('labels January with the year and other months by name', () => {
    const start = monthIndex('2021-01')
    expect(axisTicks(start, start + 12, 8).ticks.map((tick) => tick.label)).toEqual(['2021', 'Apr', 'Jul', 'Oct', '2022'])
  })
})

const inside = (layout: TimelineLayout) => {
  const problems: string[] = []
  const check = (what: string, x1: number, y1: number, x2: number, y2: number) => {
    if (x1 < 0 || y1 < 0 || x2 > layout.width || y2 > layout.height || x1 > x2 || y1 > y2) {
      problems.push(`${what}: ${x1.toFixed(1)},${y1.toFixed(1)} → ${x2.toFixed(1)},${y2.toFixed(1)}`)
    }
  }
  for (const text of layout.texts) {
    const box = textBounds(text)
    check(`text "${text.text}"`, box.x1, box.y1, box.x2, box.y2)
  }
  for (const rect of layout.rects) check(`rect ${rect.key}`, rect.x, rect.y, rect.x + rect.width, rect.y + rect.height)
  for (const dot of layout.dots) {
    const r = dot.r + dot.ring / 2
    check(`dot ${dot.key}`, dot.cx - r, dot.cy - r, dot.cx + r, dot.cy + r)
  }
  for (const line of layout.lines) {
    check(`line ${line.key}`, Math.min(line.x1, line.x2), Math.min(line.y1, line.y2), Math.max(line.x1, line.x2), Math.max(line.y1, line.y2))
  }
  return problems
}

const overlaps = (a: ReturnType<typeof textBounds>, b: ReturnType<typeof textBounds>) =>
  a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2

const LONG = 'Principal Staff Engineering Manager for Developer Platforms and Infrastructure'

const stressEntries = (): TimelineEntry[] => [
  entry('study', '1994-09', '1998-06', 'BSc in Computer Science and Mathematics', 'University of Somewhere Very Far Away'),
  entry('work', '1998-07', '2003-02', LONG, 'Initech Global Consulting Partners'),
  entry('work', '2001-01', '2001-03', 'Short contract', 'Tiny Co'),
  entry('milestone', '1994-01', '', 'Started coding', ''),
  entry('work', '2003-03', '2012-12', 'Engineering Manager', 'Globex'),
  entry('study', '2008-01', '2010-06', 'MBA', 'Night School'),
  entry('milestone', '2010-06', '', 'Promoted twice in one year, which is quite a lot', 'Globex'),
  entry('work', '2013-01', '', 'VP Engineering', 'Umbrella'),
  entry('work', '2015-01', '2015-02', 'Advisor', 'Startup'),
  entry('work', '2016-01', '', 'Board member', 'Nonprofit'),
  entry('milestone', '2026-12', '', 'Wrote a book', ''),
  entry('work', '2024-06', '', 'Mentor', ''),
]

describe('layoutTimeline', () => {
  it('spans the axis from the earliest start to the present for ongoing entries', () => {
    const layout = layoutTimeline([entry('work', '2018-06', '')], SQUARE, { now: '2024-03' })
    expect(fromMonthIndex(layout.domain.start)).toBe('2018-01')
    expect(fromMonthIndex(layout.domain.end)).toBe('2025-01')
    const bar = layout.rects.find((rect) => rect.key.startsWith('bar-'))!
    const axis = layout.lines.find((line) => line.key === 'axis')!
    const fraction = (monthIndex('2024-04') - layout.domain.start) / (layout.domain.end - layout.domain.start)
    const endOfNow = axis.x1 + fraction * (axis.x2 - axis.x1)
    expect(bar.x + bar.width).toBeLessThanOrEqual(endOfNow + 0.5)
    expect(bar.x + bar.width).toBeGreaterThan(endOfNow - 10)
    expect(layout.entries[0]!.ongoing).toBe(true)
  })

  it('moves the end of ongoing entries with the injected "now"', () => {
    const list = [entry('work', '2018-06', '')]
    const early = layoutTimeline(list, SQUARE, { now: '2020-01' })
    const late = layoutTimeline(list, SQUARE, { now: '2030-06' })
    expect(fromMonthIndex(early.domain.end)).toBe('2021-01')
    expect(fromMonthIndex(late.domain.end)).toBe('2031-01')
    expect(early.texts.find((text) => text.role === 'stat')?.text).toContain('2018 – Present')
  })

  it('ends at the latest end when nothing is ongoing', () => {
    const layout = layoutTimeline([entry('work', '2010-02', '2014-05'), entry('study', '2006-09', '2010-01')], SQUARE, { now: NOW })
    expect(fromMonthIndex(layout.domain.start)).toBe('2006-01')
    expect(fromMonthIndex(layout.domain.end)).toBe('2015-01')
    expect(layout.texts.find((text) => text.role === 'stat')?.text).toContain('2006 – 2014')
  })

  it('uses frequent ticks for a 1-year span', () => {
    const layout = layoutTimeline([entry('work', '2021-01', '2021-12')], SQUARE, { now: NOW })
    expect(layout.domain.end - layout.domain.start).toBe(12)
    expect(layout.tickStep).toBe(3)
    expect(layout.ticks.map((tick) => tick.label)).toEqual(['2021', 'Apr', 'Jul', 'Oct', '2022'])
  })

  it('uses fewer, wider ticks for a 30-year span', () => {
    const layout = layoutTimeline([entry('work', '1995-01', '2024-12')], SQUARE, { now: NOW })
    expect(layout.domain.end - layout.domain.start).toBe(30 * 12)
    expect(layout.tickStep).toBeGreaterThanOrEqual(60)
    expect(layout.ticks.length).toBeLessThanOrEqual(8)
    expect(layout.ticks.map((tick) => tick.label)).toEqual(['1995', '2000', '2005', '2010', '2015', '2020', '2025'])
  })

  it('never crowds tick labels', () => {
    for (const size of POSTER_SIZES) {
      for (const span of [1, 3, 7, 15, 30, 45]) {
        const layout = layoutTimeline([entry('work', '1980-01', `${1980 + span - 1}-12`)], size, { now: NOW })
        const labels = layout.texts.filter((text) => text.role === 'tick').map(textBounds)
        for (let i = 1; i < labels.length; i += 1) expect(labels[i]!.x1).toBeGreaterThan(labels[i - 1]!.x2)
      }
    }
  })

  it('puts overlapping entries in separate lanes', () => {
    const a = entry('work', '2015-01', '2020-12')
    const b = entry('study', '2017-01', '2018-12')
    const layout = layoutTimeline([a, b], SQUARE, { now: NOW })
    expect(layout.lanes).toBe(2)
    const lanes = new Map(layout.entries.map((item) => [item.id, item.lane]))
    expect(lanes.get(a.id)).not.toBe(lanes.get(b.id))
  })

  it('keeps back-to-back entries in one lane', () => {
    const a = entry('study', '2010-01', '2013-12', 'BSc', 'Uni')
    const b = entry('work', '2014-01', '2018-12', 'Engineer', 'Acme')
    const c = entry('work', '2019-01', '', 'Lead', 'Globex')
    const layout = layoutTimeline([a, b, c], SQUARE, { now: '2023-06' })
    expect(layout.lanes).toBe(1)
    expect(layout.entries.map((item) => item.lane)).toEqual([0, 0, 0])
  })

  it('moves a short entry to a new lane when its label would collide', () => {
    const a = entry('work', '2000-01', '2000-02', 'A very long job title that needs room')
    const b = entry('work', '2000-04', '2000-06', 'Next job')
    const c = entry('work', '2010-01', '2012-12', 'Later job')
    const layout = layoutTimeline([a, b, c], SQUARE, { now: '2024-01' })
    expect(layout.lanes).toBe(2)
    expect(layout.entries.map((item) => item.lane)).toEqual([0, 1, 0])
  })

  it('draws milestones as dots with a stem and no bar', () => {
    const m = entry('milestone', '2019-05', '', 'Launched', '')
    const layout = layoutTimeline([entry('work', '2015-01', '2022-01'), m], SQUARE, { now: NOW })
    expect(layout.dots.some((dot) => dot.entryId === m.id && dot.fill === 'milestone')).toBe(true)
    expect(layout.lines.some((line) => line.key === `stem-${m.id}`)).toBe(true)
    expect(layout.rects.some((rect) => rect.entryId === m.id)).toBe(false)
  })

  it('adds the name, headline, footer and an example badge', () => {
    const layout = layoutTimeline(sampleEntries(), SQUARE, { name: 'Ada Lovelace', headline: 'Analyst', example: true, now: NOW })
    const byRole = (role: string) => layout.texts.filter((text) => text.role === role).map((text) => text.text)
    expect(byRole('name')).toEqual(['Ada Lovelace'])
    expect(byRole('headline')).toEqual(['Analyst'])
    expect(byRole('footer')).toEqual(['Made with Tinker Tools'])
    expect(byRole('badge')).toEqual(['EXAMPLE'])
    expect(byRole('legend')).toEqual(['Work', 'Study', 'Milestone'])
    expect(layoutTimeline(sampleEntries(), SQUARE, { now: NOW }).texts.some((text) => text.role === 'badge')).toBe(false)
  })

  it('falls back to a default title and skips undated entries', () => {
    const layout = layoutTimeline([entry('work', '2020-01', '', ''), entry('work', '', '', 'No date')], SQUARE, { now: NOW })
    expect(layout.texts.find((text) => text.role === 'title')?.text).toBe('Untitled role')
    expect(layout.texts.some((text) => text.text === 'No date')).toBe(false)
    expect(layout.texts.find((text) => text.role === 'name')?.text).toBe('My career')
  })

  it('grows labels when there is spare room and shrinks them when lanes are crowded', () => {
    const titleSize = (layout: TimelineLayout) => layout.texts.find((text) => text.role === 'title')!.size
    const roomy = layoutTimeline([entry('work', '2015-01', '2020-12')], SQUARE, { now: NOW })
    expect(titleSize(roomy)).toBeGreaterThan(22)

    const crowded = layoutTimeline(
      Array.from({ length: 20 }, (_, i) => entry('work', `${2000 + i}-01`, '')),
      findSize('landscape'),
      { now: NOW },
    )
    expect(crowded.lanes).toBe(20)
    expect(titleSize(crowded)).toBeLessThan(22 * (Math.sqrt(1200 * 627) / 1200))
    expect(inside(crowded)).toEqual([])
  })

  it('handles no entries at all', () => {
    const layout = layoutTimeline([], SQUARE, { now: NOW })
    expect(layout.lanes).toBe(0)
    expect(layout.ticks.length).toBeGreaterThan(1)
    expect(inside(layout)).toEqual([])
  })

  it('truncates long text with an ellipsis', () => {
    const layout = layoutTimeline([entry('work', '2020-01', '2020-03', LONG)], SQUARE, { name: 'X'.repeat(80), now: NOW })
    const title = layout.texts.find((text) => text.role === 'title')!
    expect(title.text.endsWith('…')).toBe(true)
    expect(layout.texts.find((text) => text.role === 'name')!.text.endsWith('…')).toBe(true)
  })

  for (const size of POSTER_SIZES) {
    describe(`${size.label} ${size.width}×${size.height}`, () => {
      const cases: [string, TimelineEntry[]][] = [
        ['sample', sampleEntries()],
        ['stress', stressEntries()],
        ['single milestone', [entry('milestone', '2020-01', '', LONG, LONG)]],
        ['many overlapping', Array.from({ length: 18 }, (_, i) => entry(i % 3 === 0 ? 'study' : 'work', `${2000 + i}-01`, '', `${LONG} ${i}`, LONG))],
      ]

      for (const [label, list] of cases) {
        it(`keeps every element inside the canvas (${label})`, () => {
          const layout = layoutTimeline(list, size, { name: 'Alexandra Catherine Montgomery-Smythe', headline: LONG, example: true, now: NOW })
          expect(layout.width).toBe(size.width)
          expect(layout.height).toBe(size.height)
          expect(inside(layout)).toEqual([])
        })

        it(`keeps entry labels from overlapping each other or the axis (${label})`, () => {
          const layout = layoutTimeline(list, size, { name: 'Sam', headline: 'Builder', now: NOW })
          const labels = layout.texts.filter((text) => text.role === 'title' || text.role === 'org')
          const boxes = labels.map(textBounds)
          for (let i = 0; i < boxes.length; i += 1) {
            for (let j = i + 1; j < boxes.length; j += 1) {
              expect(overlaps(boxes[i]!, boxes[j]!), `${labels[i]!.text} / ${labels[j]!.text}`).toBe(false)
            }
          }
          const axisY = layout.lines.find((line) => line.key === 'axis')!.y1
          const header = layout.texts.filter((text) => ['name', 'headline', 'stat'].includes(text.role)).map(textBounds)
          const headerBottom = Math.max(...header.map((box) => box.y2))
          for (const box of boxes) {
            expect(box.y2).toBeLessThan(axisY)
            expect(box.y1).toBeGreaterThan(headerBottom)
          }
          for (const rect of layout.rects.filter((item) => item.entryId)) {
            expect(rect.y + rect.height).toBeLessThan(axisY)
            for (const box of boxes) {
              const bar = { x1: rect.x, y1: rect.y, x2: rect.x + rect.width, y2: rect.y + rect.height }
              expect(overlaps(bar, box)).toBe(false)
            }
          }
        })
      }
    })
  }
})

describe('text fitting', () => {
  it('estimates wider text for longer and bolder strings', () => {
    expect(estimateTextWidth('MMMM', 20)).toBeGreaterThan(estimateTextWidth('iiii', 20))
    expect(estimateTextWidth('Hello', 20, 700)).toBeGreaterThan(estimateTextWidth('Hello', 20))
  })

  it('leaves short text alone and trims long text to fit', () => {
    expect(fitText('Hello', 500, 20)).toBe('Hello')
    const fitted = fitText(LONG, 200, 20)
    expect(fitted.endsWith('…')).toBe(true)
    expect(estimateTextWidth(fitted, 20)).toBeLessThanOrEqual(200)
    expect(fitText('Hello', 1, 20)).toBe('')
  })
})

describe('sizes and themes', () => {
  it('offers the LinkedIn sizes', () => {
    expect(POSTER_SIZES.map(({ id, width, height }) => [id, width, height])).toEqual([
      ['square', 1200, 1200],
      ['landscape', 1200, 627],
      ['portrait', 1080, 1350],
    ])
    expect(findSize('nope').id).toBe('square')
  })

  it('offers at least four complete palettes', () => {
    expect(POSTER_THEMES.length).toBeGreaterThanOrEqual(4)
    expect(POSTER_THEMES.map((theme) => theme.id)).toEqual(expect.arrayContaining(['indigo', 'midnight', 'sunset', 'mono']))
    for (const theme of POSTER_THEMES) {
      expect(theme.background.length).toBeGreaterThan(0)
      for (const value of [...theme.background, theme.text, theme.muted, theme.faint, theme.grid, theme.axis, theme.work, theme.study, theme.milestone, theme.accent, theme.badgeText, theme.ring, theme.pulse]) {
        expect(value).toMatch(/^#[0-9a-f]{6}$/i)
      }
    }
    expect(findTheme('sunset').background.length).toBeGreaterThan(1)
    expect(findTheme('nope').id).toBe('indigo')
  })
})
