import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { HabitApp } from './HabitApp'
import { useHabitsStore } from './store'
import { createHabit, dateKey, startOfDay, type Habit } from './model'

/** Move the clock and let the page notice (the tab regains focus). */
const travelTo = (date: Date) => {
  vi.setSystemTime(date)
  act(() => {
    window.dispatchEvent(new Event('focus'))
  })
}

const seed = (done: string[] = [], targetPerWeek = 7): Habit => {
  const habit: Habit = {
    ...createHabit({ name: 'Read', targetPerWeek }),
    id: 'read',
    done: Object.fromEntries(done.map((key) => [key, true])),
  }
  useHabitsStore.setState({ habits: [habit] })
  return habit
}

const stat = (label: string) => screen.getByText(label).previousElementSibling?.textContent

beforeEach(() => {
  localStorage.clear()
  useHabitsStore.setState({ habits: [] })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('HabitApp', () => {
  it('shows an empty state before any habits exist', () => {
    render(<HabitApp />)
    expect(screen.getByText(/Add your first habit/i)).toBeInTheDocument()
  })

  it('adds a habit and lists it', () => {
    render(<HabitApp />)
    fireEvent.change(screen.getByLabelText('Habit name'), { target: { value: 'Read' } })
    fireEvent.click(screen.getByRole('button', { name: /Add habit/i }))
    expect(screen.getByDisplayValue('Read')).toBeInTheDocument()
  })

  it('toggles today complete', () => {
    render(<HabitApp />)
    fireEvent.change(screen.getByLabelText('Habit name'), { target: { value: 'Read' } })
    fireEvent.click(screen.getByRole('button', { name: /Add habit/i }))
    const today = screen.getByRole('button', {
      name: new RegExp(`Read ${dateKey(startOfDay(new Date()))}`),
    })
    fireEvent.click(today)
    expect(today).toHaveAttribute('aria-pressed', 'true')
  })

  describe('with the page left open', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
    })

    it('moves the week grid into the new week after midnight on Sunday', () => {
      vi.setSystemTime(new Date(2026, 2, 15, 23, 59)) // Sunday
      seed()
      render(<HabitApp />)
      expect(screen.getByRole('button', { name: 'Read 2026-03-15' })).toBeEnabled()
      travelTo(new Date(2026, 2, 16, 0, 1)) // Monday
      expect(screen.queryByRole('button', { name: 'Read 2026-03-15' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Read 2026-03-16' })).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Read 2026-03-17' })).toBeDisabled()
    })

    it('rolls “Done today” over at midnight', () => {
      vi.setSystemTime(new Date(2026, 2, 10, 23, 0))
      seed(['2026-03-10'])
      render(<HabitApp />)
      expect(stat('Done today')).toBe('1')
      travelTo(new Date(2026, 2, 11, 0, 5))
      expect(stat('Done today')).toBe('0')
    })

    it('freezes the real today even if the page has not refreshed since yesterday', () => {
      vi.setSystemTime(new Date(2026, 2, 10, 23, 0))
      seed()
      render(<HabitApp />)
      vi.setSystemTime(new Date(2026, 2, 11, 7, 0)) // no tick or focus event
      fireEvent.click(screen.getByRole('button', { name: 'Freeze today' }))
      expect(useHabitsStore.getState().habits[0]?.frozen).toEqual({ '2026-03-11': true })
    })

    it('shows a weekly streak for a 3×/week habit met Mon/Wed/Fri', () => {
      vi.setSystemTime(new Date(2026, 2, 14, 10, 0)) // Saturday
      seed(['2026-03-09', '2026-03-11', '2026-03-13'], 3)
      render(<HabitApp />)
      expect(screen.getByLabelText('Current streak 1 week')).toHaveTextContent('1 wk')
      travelTo(new Date(2026, 2, 15, 10, 0)) // Sunday
      expect(screen.getByLabelText('Current streak 1 week')).toHaveTextContent('1 wk')
    })
  })

  it('lays the 5-week heatmap out as a 7-column calendar', () => {
    seed()
    render(<HabitApp />)
    const heatmap = screen.getByLabelText('Read last 5 weeks')
    expect(heatmap.className).toContain('grid-cols-7')
    expect(heatmap.children).toHaveLength(35)
    // Each cell is 16px with 4px gaps: 7 × 16 + 6 × 4 = 136px wide, well inside a phone.
    expect(heatmap.children[0]?.className).toContain('w-4')
    expect(heatmap.className).toContain('gap-1')
    const todayCell = [...heatmap.children].find((cell) =>
      cell.getAttribute('title')?.startsWith(dateKey(startOfDay(new Date()))),
    )
    expect([...heatmap.children].indexOf(todayCell!)).toBeGreaterThanOrEqual(28) // last row
  })
})
