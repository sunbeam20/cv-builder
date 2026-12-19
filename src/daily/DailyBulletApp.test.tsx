import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import DefaultExport, { DailyBulletApp } from './DailyBulletApp'
import { challengeForNumber } from './model'
import { STORAGE_KEY, useDailyStore } from './store'
import { useToastStore } from '../lib/toast'

const GOOD = 'Resolved 60+ customer emails a day, cutting first-reply time from 9 hours to 2 and lifting CSAT to 94%.'

const writeText = vi.fn<(text: string) => Promise<void>>()

beforeEach(() => {
  // Only Date is faked, so the countdown interval and React keep real timers.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 1, 12, 0, 0)) // puzzle #12
  localStorage.clear()
  useDailyStore.setState({ history: [], draft: { date: '', text: '' }, practice: { played: 0, best: 0 } })
  useToastStore.setState({ toasts: [] })
  writeText.mockReset().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('DailyBulletApp', () => {
  it('exports the component as named and default', () => {
    expect(DefaultExport).toBe(DailyBulletApp)
  })

  it("shows today's puzzle, the countdown and a hint on request", () => {
    render(<DailyBulletApp />)
    const today = challengeForNumber(12)
    expect(screen.getByRole('heading', { name: /Puzzle #12/ })).toBeInTheDocument()
    expect(screen.getByText(`“${today.weak}”`)).toBeInTheDocument()
    expect(screen.getByText(today.role)).toBeInTheDocument()
    expect(screen.getByText(/Next bullet in 12:00:00/)).toBeInTheDocument()
    expect(screen.queryByText(today.hint)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Show hint/ }))
    expect(screen.getByText(today.hint)).toBeInTheDocument()
  })

  it('updates the live checklist as you type and keeps a draft', () => {
    render(<DailyBulletApp />)
    const submit = screen.getByRole('button', { name: /Submit/ })
    expect(submit).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Your rewrite'), { target: { value: 'Helped with emails' } })
    const checklist = screen.getByRole('list', { name: 'Live checklist' })
    expect(within(checklist).getByText('"Helped" is a weak opener')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Your rewrite'), { target: { value: GOOD } })
    expect(within(checklist).getByText('Opens with "Resolved"')).toBeInTheDocument()
    expect(screen.getByText(/live score 100/)).toBeInTheDocument()
    expect(submit).toBeEnabled()
    expect(useDailyStore.getState().draft).toEqual({ date: '2027-01-01', text: GOOD })
  })

  it('submits, shows the score and share button, and locks the day', async () => {
    const { unmount } = render(<DailyBulletApp />)
    fireEvent.change(screen.getByLabelText('Your rewrite'), { target: { value: GOOD } })
    fireEvent.click(screen.getByRole('button', { name: /Submit/ }))

    expect(screen.getByLabelText('Score: 100 out of 100')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Locked in for today/ })).toBeInTheDocument()
    expect(screen.queryByLabelText('Your rewrite')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Submit$/ })).not.toBeInTheDocument()
    expect(screen.getByText(challengeForNumber(12).strong)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Your breakdown' })).toBeInTheDocument()
    expect(useDailyStore.getState().history).toEqual([{ date: '2027-01-01', number: 12, score: 100, text: GOOD }])
    expect(useToastStore.getState().toasts.map((toast) => toast.message)).toContain('Locked in: 100/100')

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copy result/ }))
    })
    expect(writeText).toHaveBeenCalledWith(`Daily Bullet #12 · 100/100\n🟩🟩🟩🟩🟩 · 🔥 1-day streak\n${window.location.href}`)
    expect(useToastStore.getState().toasts.map((toast) => toast.message)).toContain('Result copied')

    // Still locked after a reload.
    unmount()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).state.history).toHaveLength(1)
    render(<DailyBulletApp />)
    expect(screen.getByLabelText('Score: 100 out of 100')).toBeInTheDocument()
    expect(screen.queryByLabelText('Your rewrite')).not.toBeInTheDocument()
  })

  it('shows an error toast when the clipboard is blocked', async () => {
    writeText.mockRejectedValue(new Error('denied'))
    useDailyStore.setState({ history: [{ date: '2027-01-01', number: 12, score: 40, text: 'Helped with stuff and things' }] })
    render(<DailyBulletApp />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copy result/ }))
    })
    expect(useToastStore.getState().toasts.map((toast) => toast.message)).toContain('Couldn’t copy')
  })

  it('offers unlimited practice that never touches the streak', () => {
    useDailyStore.setState({ history: [{ date: '2027-01-01', number: 12, score: 70, text: 'Cut costs 10% for 3 clients' }] })
    render(<DailyBulletApp />)
    fireEvent.click(screen.getByRole('button', { name: /Practice mode/ }))
    const panel = screen.getByRole('region', { name: 'Practice mode' })
    const practiceBox = within(panel).getByLabelText('Practice rewrite')
    fireEvent.change(practiceBox, { target: { value: GOOD } })
    fireEvent.click(within(panel).getByRole('button', { name: /Score it/ }))
    expect(within(panel).getByLabelText(/Score: \d+ out of 100/)).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: /Next bullet/ }))
    expect(within(panel).getByLabelText('Practice rewrite')).toHaveValue('')
    expect(useDailyStore.getState().practice.played).toBe(1)
    expect(useDailyStore.getState().history).toHaveLength(1)
  })

  it('shows progress stats and recent scores', () => {
    useDailyStore.setState({
      history: [
        { date: '2026-12-30', number: 10, score: 60, text: 'a' },
        { date: '2026-12-31', number: 11, score: 80, text: 'b' },
      ],
    })
    render(<DailyBulletApp />)
    const stats = screen.getByRole('region', { name: 'Your progress' })
    expect(within(stats).getByText('Played').nextSibling).toHaveTextContent('2')
    expect(within(stats).getByText('Average').nextSibling).toHaveTextContent('70')
    expect(within(stats).getByText('Streak').nextSibling).toHaveTextContent('2')
    expect(within(stats).getByRole('img', { name: 'Recent scores: 60, 80' })).toBeInTheDocument()
  })

  it('labels days before launch as a preview', () => {
    vi.setSystemTime(new Date(2026, 11, 20, 9, 0, 0))
    render(<DailyBulletApp />)
    expect(screen.getByRole('heading', { name: /Preview puzzle/ })).toBeInTheDocument()
  })
})
