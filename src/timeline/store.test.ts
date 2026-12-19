import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEY, initialTimelineData, useTimelineStore } from './store'
import { SAMPLE_HEADLINE, SAMPLE_NAME, currentYearMonth, type TimelineEntry } from './model'

const job = (title: string, start: string, end = ''): TimelineEntry => ({ id: title, kind: 'work', title, org: '', start, end })

const titles = () => useTimelineStore.getState().entries.map((entry) => entry.title)

beforeEach(() => {
  localStorage.clear()
  useTimelineStore.setState(initialTimelineData())
})

describe('useTimelineStore', () => {
  it('adds entries starting this month, in date order', () => {
    useTimelineStore.setState({ entries: [job('Old', '2001-01')] })
    const id = useTimelineStore.getState().addEntry('study')
    const added = useTimelineStore.getState().entries.find((entry) => entry.id === id)
    expect(added).toMatchObject({ kind: 'study', title: '', org: '', start: currentYearMonth(), end: '' })
    expect(useTimelineStore.getState().entries.at(-1)?.id).toBe(id)
  })

  it('updates in place and sorts only when asked', () => {
    useTimelineStore.setState({ entries: [job('A', '2001-01'), job('B', '2005-01')] })
    useTimelineStore.getState().updateEntry('A', { start: '2010-01', title: 'A2' })
    expect(titles()).toEqual(['A2', 'B'])
    useTimelineStore.getState().sortEntries()
    expect(titles()).toEqual(['B', 'A2'])
  })

  it('clears the end date of milestones', () => {
    useTimelineStore.setState({ entries: [job('A', '2001-01', '2003-01')] })
    useTimelineStore.getState().updateEntry('A', { kind: 'milestone' })
    expect(useTimelineStore.getState().entries[0]).toMatchObject({ kind: 'milestone', end: '' })
    useTimelineStore.getState().updateEntry('A', { end: '2004-01' })
    expect(useTimelineStore.getState().entries[0]!.end).toBe('')
  })

  it('removes and clears entries', () => {
    useTimelineStore.setState({ entries: [job('A', '2001-01'), job('B', '2002-01')] })
    useTimelineStore.getState().removeEntry('A')
    useTimelineStore.getState().removeEntry('missing')
    expect(titles()).toEqual(['B'])
    useTimelineStore.getState().clearEntries()
    expect(titles()).toEqual([])
  })

  it('replaces entries and keeps the header unless new values are given', () => {
    useTimelineStore.setState({ name: 'Ada', headline: 'Analyst', entries: [job('Old', '2001-01')] })
    useTimelineStore.getState().replaceAll({ name: '', headline: '  ', entries: [job('Z', '2010-01'), job('Y', '2005-01')] })
    expect(useTimelineStore.getState()).toMatchObject({ name: 'Ada', headline: 'Analyst' })
    expect(titles()).toEqual(['Y', 'Z'])
    useTimelineStore.getState().replaceAll({ name: ' Grace ', headline: 'Admiral', entries: [] })
    expect(useTimelineStore.getState()).toMatchObject({ name: 'Grace', headline: 'Admiral', entries: [] })
  })

  it('loads the sample without overwriting a name the user typed', () => {
    useTimelineStore.getState().loadSample()
    expect(useTimelineStore.getState()).toMatchObject({ name: SAMPLE_NAME, headline: SAMPLE_HEADLINE })
    expect(useTimelineStore.getState().entries.length).toBeGreaterThan(3)

    useTimelineStore.setState({ name: 'Ada', headline: '' })
    useTimelineStore.getState().loadSample()
    expect(useTimelineStore.getState()).toMatchObject({ name: 'Ada', headline: SAMPLE_HEADLINE })
  })

  it('persists entries, header, theme and size under its storage key', () => {
    const store = useTimelineStore.getState()
    store.setName('Ada')
    store.setHeadline('Analyst')
    store.setTheme('sunset')
    store.setSize('portrait')
    store.replaceAll({ entries: [job('A', '2001-01')] })

    expect(STORAGE_KEY).toBe('career-timeline-v1')
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(saved.version).toBe(1)
    expect(saved.state).toEqual({
      name: 'Ada',
      headline: 'Analyst',
      theme: 'sunset',
      size: 'portrait',
      entries: [job('A', '2001-01')],
    })
  })
})
