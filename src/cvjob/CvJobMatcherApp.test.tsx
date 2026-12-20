import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { CvJobMatcherApp } from './CvJobMatcherApp'
import { useMatcherStore } from './store'
import { useResumeStore } from '../store/resumeStore'

beforeEach(() => {
  localStorage.clear()
  useMatcherStore.setState({ jobDescription: '', history: [] })
  useResumeStore.getState().reset()
})

describe('CvJobMatcherApp', () => {
  it('analyses a job description', () => {
    render(<CvJobMatcherApp />)
    fireEvent.change(screen.getByLabelText('Job description'), {
      target: { value: 'We need react typescript graphql experience' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Analyse match/i }))
    expect(screen.getByLabelText('Match score')).toBeInTheDocument()
  })

  it('saves an analysis to history', () => {
    render(<CvJobMatcherApp />)
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: 'react typescript' } })
    fireEvent.click(screen.getByRole('button', { name: /Analyse match/i }))
    fireEvent.change(screen.getByLabelText('Analysis label'), { target: { value: 'Acme role' } })
    fireEvent.click(screen.getByRole('button', { name: /Save/i }))
    expect(screen.getByText('Acme role')).toBeInTheDocument()
  })

  it('tries the sample CV without touching the saved CV', () => {
    useResumeStore.getState().update((draft) => {
      draft.profile.fullName = 'Sam Visitor'
    })
    const saved = useResumeStore.getState().resume
    const pastLength = useResumeStore.getState().past.length
    render(<CvJobMatcherApp />)
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: 'react typescript' } })
    fireEvent.click(screen.getByRole('button', { name: /Analyse match/i }))
    expect(screen.getByLabelText('Match score')).toHaveTextContent('0%')

    fireEvent.click(screen.getByRole('button', { name: 'Try the sample CV' }))
    expect(screen.getByText('Using the sample CV')).toBeInTheDocument()
    // The open report is re-run against the sample, which lists both keywords.
    expect(screen.getByLabelText('Match score')).not.toHaveTextContent(/^0%$/)
    expect(useResumeStore.getState().resume).toBe(saved)
    expect(useResumeStore.getState().past).toHaveLength(pastLength)

    fireEvent.click(screen.getByRole('button', { name: 'Use my CV' }))
    expect(screen.queryByText('Using the sample CV')).not.toBeInTheDocument()
    expect(screen.getByText(/Analysing: Sam Visitor/)).toBeInTheDocument()
    expect(screen.getByLabelText('Match score')).toHaveTextContent('0%')
  })
})
