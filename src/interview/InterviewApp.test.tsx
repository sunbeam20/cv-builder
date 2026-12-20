import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { InterviewApp } from './InterviewApp'
import { Toaster } from '../components/ui/Toaster'
import { useToastStore } from '../lib/toast'
import { STORAGE_KEY, useInterviewStore } from './store'
import { emptyAnswer, filterQuestions } from './model'

const renderWithToasts = () =>
  render(
    <>
      <InterviewApp />
      <Toaster />
    </>,
  )

const startDisagreeAnswer = () =>
  fireEvent.click(screen.getAllByRole('button', { name: /Tell me about a time you disagreed/i })[0]!)

beforeEach(() => {
  localStorage.clear()
  useInterviewStore.setState({ answers: [], practiced: [], notes: {}, draft: null })
  useToastStore.setState({ toasts: [] })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('InterviewApp', () => {
  it('shows the practice prompt and toggles the timer', () => {
    render(<InterviewApp />)
    expect(screen.getByText('Practice mode')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Start timer/i }))
    expect(screen.getByRole('button', { name: /Pause/i })).toBeInTheDocument()
  })

  it('builds and saves a STAR answer', () => {
    render(<InterviewApp />)
    fireEvent.click(screen.getAllByRole('button', { name: /Tell me about a time you disagreed/i })[0]!)
    fireEvent.change(screen.getByLabelText('situation'), { target: { value: 'At work' } })
    fireEvent.change(screen.getByLabelText('action'), { target: { value: 'I listened' } })
    fireEvent.click(screen.getByRole('button', { name: /Save answer/i }))
    expect(screen.getByLabelText('Delete answer')).toBeInTheDocument()
  })

  it('shows live feedback while building an answer', () => {
    render(<InterviewApp />)
    fireEvent.click(screen.getAllByRole('button', { name: /Tell me about a time you disagreed/i })[0]!)
    fireEvent.change(screen.getByLabelText('situation'), { target: { value: 'At work' } })
    expect(screen.getByLabelText('Feedback score')).toBeInTheDocument()
  })

  it('persists practice notes in the store', () => {
    render(<InterviewApp />)
    fireEvent.change(screen.getByLabelText('Practice notes'), { target: { value: 'Remember the metrics' } })
    expect(Object.values(useInterviewStore.getState().notes)).toContain('Remember the metrics')
  })

  it('updates the question list when the role pack changes', () => {
    render(<InterviewApp />)
    fireEvent.change(screen.getByLabelText('Role pack'), { target: { value: 'product' } })
    expect(screen.getByRole('button', { name: /prioritise a product roadmap/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /design a URL shortener/i })).not.toBeInTheDocument()
  })

  it('keeps a half-written answer after leaving the tool and in storage', () => {
    const { unmount } = render(<InterviewApp />)
    startDisagreeAnswer()
    fireEvent.change(screen.getByLabelText('situation'), { target: { value: 'Two leads disagreed on scope' } })
    unmount()

    expect(localStorage.getItem(STORAGE_KEY)).toContain('Two leads disagreed on scope')
    render(<InterviewApp />)
    expect(screen.getByLabelText('situation')).toHaveValue('Two leads disagreed on scope')
  })

  it('asks before replacing a non-empty draft with another question', () => {
    renderWithToasts()
    startDisagreeAnswer()
    fireEvent.change(screen.getByLabelText('situation'), { target: { value: 'Draft in progress' } })

    fireEvent.click(screen.getByRole('button', { name: /Describe a project you are most proud of/i }))
    expect(screen.getByText('Replace your unsaved answer?')).toBeInTheDocument()
    expect(screen.getByLabelText('situation')).toHaveValue('Draft in progress')

    fireEvent.click(screen.getByRole('button', { name: 'Replace' }))
    expect(screen.getByLabelText('Question')).toHaveValue('Describe a project you are most proud of.')
    expect(screen.getByLabelText('situation')).toHaveValue('')
  })

  it('switches questions without asking while the draft is empty', () => {
    renderWithToasts()
    startDisagreeAnswer()
    fireEvent.click(screen.getByRole('button', { name: /Describe a project you are most proud of/i }))
    expect(screen.queryByText('Replace your unsaved answer?')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Question')).toHaveValue('Describe a project you are most proud of.')
  })

  it('can undo cancelling a draft', () => {
    renderWithToasts()
    startDisagreeAnswer()
    fireEvent.change(screen.getByLabelText('action'), { target: { value: 'I set up a call' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByLabelText('action')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByLabelText('action')).toHaveValue('I set up a call')
  })

  it('deletes a saved answer with an undo', () => {
    const first = { ...emptyAnswer('First question'), situation: 'One' }
    const second = { ...emptyAnswer('Second question'), situation: 'Two' }
    useInterviewStore.setState({ answers: [first, second] })
    renderWithToasts()

    fireEvent.click(screen.getAllByLabelText('Delete answer')[0]!)
    expect(useInterviewStore.getState().answers.map((answer) => answer.id)).toEqual([second.id])

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(useInterviewStore.getState().answers.map((answer) => answer.id)).toEqual([first.id, second.id])
  })

  it('restarts the timer from full time once it reaches zero', () => {
    vi.useFakeTimers()
    render(<InterviewApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Start timer' }))
    act(() => {
      vi.advanceTimersByTime(90_000)
    })
    expect(screen.getByLabelText('Practice time remaining')).toHaveTextContent('0:00')

    fireEvent.click(screen.getByRole('button', { name: 'Restart timer' }))
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    expect(screen.getByLabelText('Practice time remaining')).toHaveTextContent('1:30')
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByLabelText('Practice time remaining')).toHaveTextContent('1:29')
  })

  it('draws practice prompts from the selected role pack', () => {
    render(<InterviewApp />)
    fireEvent.change(screen.getByLabelText('Role pack'), { target: { value: 'sales' } })
    const pool = filterQuestions('all', 'sales').map((question) => question.text)
    const promptText = () => screen.getByText('Practice mode').closest('section')!.querySelector('p')!.textContent
    expect(pool).toContain(promptText())
    for (let i = 0; i < 10; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: /Next question/i }))
      expect(pool).toContain(promptText())
    }
  })

  it('reveals STAR hints', () => {
    render(<InterviewApp />)
    fireEvent.click(screen.getByRole('button', { name: /Show hints/i }))
    expect(screen.getByRole('button', { name: /Hide hints/i })).toBeInTheDocument()
  })
})
