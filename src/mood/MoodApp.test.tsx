import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MoodApp } from './MoodApp'
import { useMoodStore } from './store'
import { createEntry, type MoodEntry } from './model'
import { useToastStore } from '../lib/toast'

const seed = (entry: Partial<MoodEntry> & { date: string }): MoodEntry => {
  const created = { ...createEntry({ date: entry.date, mood: 3 }), ...entry }
  useMoodStore.setState({ entries: [...useMoodStore.getState().entries, created] })
  return created
}

const clickUndo = () => {
  const undo = useToastStore.getState().toasts.at(-1)!.actions.find((action) => action.label === 'Undo')!
  act(() => undo.onClick!())
}

beforeEach(() => {
  localStorage.clear()
  useMoodStore.setState({ entries: [] })
  useToastStore.setState({ toasts: [] })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('MoodApp', () => {
  it('shows an empty state', () => {
    render(<MoodApp />)
    expect(screen.getByText(/Nothing journaled yet/i)).toBeInTheDocument()
  })

  it('saves an entry with mood, tag, and gratitude', () => {
    render(<MoodApp />)
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-03-10' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Great' }))
    fireEvent.click(screen.getByRole('button', { name: 'rest' }))
    fireEvent.change(screen.getByLabelText('Grateful for'), { target: { value: 'Sunshine' } })
    fireEvent.click(screen.getByRole('button', { name: /Save entry/i }))
    expect(screen.getByText('2026-03-10')).toBeInTheDocument()
    expect(screen.getByRole('listitem')).toHaveTextContent('Sunshine')
  })

  it('saving the same day again updates the entry instead of duplicating it', () => {
    render(<MoodApp />)
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-03-10' } })
    fireEvent.click(screen.getByRole('button', { name: /Save entry/i }))
    expect(screen.getByText('Editing the entry for 2026-03-10')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Low' }))
    fireEvent.click(screen.getByRole('button', { name: /Update entry/i }))
    expect(screen.getAllByText('2026-03-10')).toHaveLength(1)
    expect(useMoodStore.getState().entries).toHaveLength(1)
    expect(useMoodStore.getState().entries[0]!.mood).toBe(1)
  })

  it('moves the form to the new day at midnight so the next save works', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 50))
    render(<MoodApp />)
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-20')
    fireEvent.click(screen.getByRole('button', { name: /Save entry/i }))
    expect(screen.getByText('Editing today’s entry')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-21')
    expect(screen.queryByText(/Editing/)).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'New day' } })
    fireEvent.click(screen.getByRole('button', { name: /Save entry/i }))
    expect(useMoodStore.getState().entries.map((entry) => entry.date)).toEqual(['2026-12-21', '2026-12-20'])
    expect(useToastStore.getState().toasts.some((t) => t.variant === 'error')).toBe(false)
  })

  it('keeps a date the user picked when the day rolls over', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 50))
    render(<MoodApp />)
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-18' } })
    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-18')
  })

  it('saves under the current day even before the clock tick catches up', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 50))
    render(<MoodApp />)
    vi.setSystemTime(new Date(2026, 11, 21, 0, 0, 5))
    fireEvent.click(screen.getByRole('button', { name: /Save entry/i }))
    expect(useMoodStore.getState().entries.map((entry) => entry.date)).toEqual(['2026-12-21'])
  })

  it('loads today’s entry for editing when coming back later', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 20, 0))
    seed({ date: '2026-12-20', mood: 5, gratitude: ['Coffee', 'Sun'], note: 'Morning' })
    render(<MoodApp />)
    expect(screen.getByText('Editing today’s entry')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Great' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByLabelText('Grateful for')).toHaveValue('Coffee\nSun')
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Morning, and a calm evening' } })
    fireEvent.click(screen.getByRole('button', { name: /Update entry/i }))
    const [entry] = useMoodStore.getState().entries
    expect(useMoodStore.getState().entries).toHaveLength(1)
    expect(entry!.note).toBe('Morning, and a calm evening')
    expect(entry!.gratitude).toEqual(['Coffee', 'Sun'])
  })

  it('edits a listed entry from its Edit action', () => {
    seed({ date: '2026-03-10', mood: 2, note: 'Rough' })
    render(<MoodApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit 2026-03-10' }))
    expect(screen.getByLabelText('Date')).toHaveValue('2026-03-10')
    expect(screen.getByText('Editing the entry for 2026-03-10')).toBeInTheDocument()
    expect(screen.getByLabelText('Notes')).toHaveValue('Rough')
    fireEvent.click(screen.getByRole('radio', { name: 'Okay' }))
    fireEvent.click(screen.getByRole('button', { name: /Update entry/i }))
    expect(useMoodStore.getState().entries[0]!.mood).toBe(3)

    fireEvent.click(screen.getByRole('button', { name: 'Back to today' }))
    expect(screen.queryByText(/Editing/)).not.toBeInTheDocument()
  })

  it('undoes a delete, gratitude included', () => {
    const original = seed({ date: '2026-03-10', mood: 4, tags: ['rest'], gratitude: ['Friends'], note: 'Nice' })
    render(<MoodApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete 2026-03-10' }))
    expect(useMoodStore.getState().entries).toHaveLength(0)
    expect(screen.queryByText('Friends')).not.toBeInTheDocument()
    clickUndo()
    expect(useMoodStore.getState().entries).toEqual([original])
    expect(screen.getByRole('listitem')).toHaveTextContent('Friends')
    expect(useToastStore.getState().toasts.some((t) => t.message.startsWith('Deleted'))).toBe(false)
  })
})
