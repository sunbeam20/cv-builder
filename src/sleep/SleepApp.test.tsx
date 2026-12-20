import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { SleepApp } from './SleepApp'
import { useSleepStore } from './store'
import { createEntry, type SleepEntry } from './model'
import { useToastStore } from '../lib/toast'

const seed = (input: { date: string; bed?: string; wake?: string; quality?: number; note?: string }): SleepEntry => {
  const created = createEntry({ bed: '23:00', wake: '07:00', quality: 3, ...input })
  useSleepStore.setState({ entries: [...useSleepStore.getState().entries, created] })
  return created
}

beforeEach(() => {
  localStorage.clear()
  useSleepStore.setState({ entries: [] })
  useToastStore.setState({ toasts: [] })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('SleepApp', () => {
  it('prompts when there is nothing logged', () => {
    render(<SleepApp />)
    expect(screen.getByText(/No sleep logged yet/i)).toBeInTheDocument()
  })

  it('logs a night and shows the summary', () => {
    render(<SleepApp />)
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-03-10' } })
    fireEvent.click(screen.getByRole('button', { name: /Log sleep/i }))
    expect(screen.getByText('2026-03-10')).toBeInTheDocument()
    expect(screen.getByText('Avg sleep')).toBeInTheDocument()
  })

  it('saving a date twice updates that night instead of duplicating it', () => {
    render(<SleepApp />)
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-03-10' } })
    fireEvent.click(screen.getByRole('button', { name: /Log sleep/i }))
    fireEvent.change(screen.getByLabelText('Wake time'), { target: { value: '08:15' } })
    fireEvent.click(screen.getByRole('button', { name: /Update entry/i }))
    expect(screen.getAllByText('2026-03-10')).toHaveLength(1)
    expect(useSleepStore.getState().entries.map((entry) => entry.wake)).toEqual(['08:15'])
  })

  it('moves the form to the new day at midnight so the next log works', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 50))
    render(<SleepApp />)
    fireEvent.click(screen.getByRole('button', { name: /Log sleep/i }))
    expect(screen.getByText('Editing today’s entry')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-21')
    fireEvent.click(screen.getByRole('button', { name: /Log sleep/i }))
    expect(useSleepStore.getState().entries.map((entry) => entry.date)).toEqual(['2026-12-21', '2026-12-20'])
    expect(useToastStore.getState().toasts.some((t) => t.variant === 'error')).toBe(false)
  })

  it('keeps a date the user picked when the day rolls over', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 50))
    render(<SleepApp />)
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-19' } })
    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-19')
  })

  it('loads today’s entry for editing', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 21, 0))
    seed({ date: '2026-12-20', bed: '00:30', wake: '06:45', quality: 2, note: 'Noisy' })
    render(<SleepApp />)
    expect(screen.getByText('Editing today’s entry')).toBeInTheDocument()
    expect(screen.getByLabelText('Bed time')).toHaveValue('00:30')
    expect(screen.getByLabelText('Note')).toHaveValue('Noisy')
    fireEvent.change(screen.getByLabelText('Quality'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /Update entry/i }))
    expect(useSleepStore.getState().entries).toHaveLength(1)
    expect(useSleepStore.getState().entries[0]!.quality).toBe(4)
  })

  it('edits a listed night from its Edit action', () => {
    seed({ date: '2026-03-10', bed: '22:00', wake: '06:00' })
    render(<SleepApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Edit 2026-03-10' }))
    expect(screen.getByLabelText('Date')).toHaveValue('2026-03-10')
    expect(screen.getByLabelText('Bed time')).toHaveValue('22:00')
    fireEvent.change(screen.getByLabelText('Bed time'), { target: { value: '22:30' } })
    fireEvent.click(screen.getByRole('button', { name: /Update entry/i }))
    expect(useSleepStore.getState().entries[0]!.bed).toBe('22:30')
  })

  it('undoes a delete', () => {
    const original = seed({ date: '2026-03-10', note: 'Deep sleep' })
    render(<SleepApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete 2026-03-10' }))
    expect(useSleepStore.getState().entries).toHaveLength(0)
    const undo = useToastStore.getState().toasts.at(-1)!.actions.find((action) => action.label === 'Undo')!
    act(() => undo.onClick!())
    expect(useSleepStore.getState().entries).toEqual([original])
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })
})
