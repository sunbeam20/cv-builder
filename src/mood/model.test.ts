import { describe, expect, it } from 'vitest'
import {
  createEntry,
  formFromEntry,
  formToFields,
  moodMeta,
  parseDateKey,
  summarise,
  trend,
  type MoodEntry,
} from './model'
import { useMoodStore } from './store'

const entry = (date: string, mood: number, tags: string[] = []): MoodEntry => ({
  ...createEntry({ date, mood, tags }),
  id: date,
})

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12)

describe('moodMeta', () => {
  it('maps a value to its emoji and label', () => {
    expect(moodMeta(5).label).toBe('Great')
    expect(moodMeta(1).emoji).toBe('😔')
  })
})

describe('createEntry', () => {
  it('clamps mood and trims gratitude lines', () => {
    const created = createEntry({ date: '2026-03-10', mood: 9, gratitude: [' a ', '', 'b'] })
    expect(created.mood).toBe(5)
    expect(created.gratitude).toEqual(['a', 'b'])
  })
})

describe('summarise', () => {
  it('is null when empty', () => {
    expect(summarise([])).toBeNull()
  })

  it('averages mood and ranks tags', () => {
    const summary = summarise([
      entry('2026-03-10', 5, ['work', 'rest']),
      entry('2026-03-09', 3, ['work']),
    ])
    expect(summary?.average).toBe(4)
    expect(summary?.best).toBe(5)
    expect(summary?.topTags[0]).toEqual({ tag: 'work', count: 2 })
    expect(summary?.distribution[5]).toBe(1)
  })

  it('counts a logging streak', () => {
    const summary = summarise(
      [entry('2026-03-10', 4), entry('2026-03-09', 4)],
      day(2026, 3, 10),
    )
    expect(summary?.streak).toBe(2)
  })

  it('accepts today as a local date key', () => {
    const entries = [entry('2026-03-10', 4), entry('2026-03-09', 4)]
    expect(summarise(entries, '2026-03-10')?.streak).toBe(2)
    expect(summarise(entries, '2026-03-11')?.streak).toBe(2)
    expect(summarise(entries, '2026-03-12')?.streak).toBe(0)
  })
})

describe('parseDateKey', () => {
  it('is local midnight, not UTC', () => {
    const date = parseDateKey('2026-12-21')
    expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([2026, 11, 21, 0])
  })
})

describe('form round trip', () => {
  it('loads an entry into the form and back', () => {
    const original = createEntry({ date: '2026-03-10', mood: 2, tags: ['work'], gratitude: ['a', 'b'], note: 'x' })
    const form = formFromEntry(original)
    expect(form.gratitude).toBe('a\nb')
    expect(formToFields(form)).toEqual({ mood: 2, tags: ['work'], gratitude: ['a', 'b'], note: 'x' })
    expect(formFromEntry(undefined)).toEqual({ mood: 4, tags: [], gratitude: '', note: '' })
  })
})

describe('store', () => {
  it('cleans updates and will not restore over a newer entry for the same day', () => {
    useMoodStore.setState({ entries: [] })
    useMoodStore.getState().addEntry({ date: '2026-03-10', mood: 3 })
    const saved = useMoodStore.getState().entries[0]!
    useMoodStore.getState().updateEntry(saved.id, { mood: 9, gratitude: [' tea ', ''], note: ' hi ' })
    const updated = useMoodStore.getState().entries[0]!
    expect([updated.mood, updated.gratitude, updated.note]).toEqual([5, ['tea'], 'hi'])

    useMoodStore.getState().removeEntry(saved.id)
    useMoodStore.getState().addEntry({ date: '2026-03-10', mood: 1 })
    expect(useMoodStore.getState().restoreEntry(updated)).toBe(false)
    useMoodStore.getState().clearAll()
    expect(useMoodStore.getState().restoreEntry(updated)).toBe(true)
    expect(useMoodStore.getState().entries).toEqual([updated])
  })
})

describe('trend', () => {
  it('returns oldest to newest', () => {
    const series = trend([entry('2026-03-10', 4), entry('2026-03-08', 2)], 5)
    expect(series.map((item) => item.date)).toEqual(['2026-03-08', '2026-03-10'])
  })
})
