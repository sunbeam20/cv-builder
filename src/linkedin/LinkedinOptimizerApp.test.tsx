import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { LinkedinOptimizerApp } from './LinkedinOptimizerApp'
import { STORAGE_KEY, useLinkedinStore } from './store'
import { emptyProfile } from './model'
import { Toaster } from '../components/ui/Toaster'
import { useToastStore } from '../lib/toast'
import { useResumeStore } from '../store/resumeStore'
import { sampleResume } from '../lib/sampleData'

beforeEach(() => {
  localStorage.clear()
  useToastStore.setState({ toasts: [] })
  useResumeStore.getState().reset()
  useLinkedinStore.setState({ profile: emptyProfile() })
})

const renderWithToasts = () =>
  render(
    <>
      <LinkedinOptimizerApp />
      <Toaster />
    </>,
  )

describe('LinkedinOptimizerApp', () => {
  it('updates the score as the profile is filled in', () => {
    render(<LinkedinOptimizerApp />)
    expect(screen.getByLabelText('Profile score')).toHaveTextContent('0%')
    fireEvent.change(screen.getByLabelText('Headline'), {
      target: { value: 'Senior Product Designer building fintech design systems' },
    })
    expect(screen.getByLabelText('Profile score')).not.toHaveTextContent('0%')
  })

  it('exposes AI improve and review actions', () => {
    render(<LinkedinOptimizerApp />)
    expect(screen.getAllByRole('button', { name: /Improve/i })).toHaveLength(2)
    expect(screen.getByRole('button', { name: /Review/i })).toBeInTheDocument()
  })

  it('suggests a headline', () => {
    render(<LinkedinOptimizerApp />)
    fireEvent.change(screen.getByLabelText('Skills'), { target: { value: 'Figma, Research, Prototyping' } })
    fireEvent.click(screen.getByRole('button', { name: /Suggest headline/i }))
    expect((screen.getByLabelText('Headline') as HTMLInputElement).value).toContain('I help teams ship')
  })

  it('offers Undo when a suggestion replaces a typed headline', () => {
    renderWithToasts()
    fireEvent.change(screen.getByLabelText('Headline'), { target: { value: 'My own words' } })
    fireEvent.click(screen.getByRole('button', { name: /Suggest headline/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByLabelText('Headline')).toHaveValue('My own words')
  })

  it('keeps the profile after leaving the tool', () => {
    const { unmount } = render(<LinkedinOptimizerApp />)
    fireEvent.change(screen.getByLabelText('Headline'), { target: { value: 'Data engineer · Spark · dbt' } })
    unmount()
    expect(localStorage.getItem(STORAGE_KEY)).toContain('Data engineer · Spark · dbt')

    render(<LinkedinOptimizerApp />)
    expect(screen.getByLabelText('Headline')).toHaveValue('Data engineer · Spark · dbt')
  })

  it('starts from the CV straight away when the fields are empty', () => {
    useResumeStore.getState().replace(sampleResume())
    renderWithToasts()
    fireEvent.click(screen.getByRole('button', { name: /Start from my CV/ }))
    expect(screen.getByLabelText('Headline')).toHaveValue('Senior Frontend Engineer')
    expect(screen.getByLabelText('About')).toHaveValue(sampleResume().profile.summary)
    expect((screen.getByLabelText('Skills') as HTMLTextAreaElement).value).toContain('TypeScript, JavaScript')
    expect(screen.queryByText('Replace your text with your CV?')).not.toBeInTheDocument()
  })

  it('asks before the CV replaces typed text', () => {
    useResumeStore.getState().replace(sampleResume())
    renderWithToasts()
    fireEvent.change(screen.getByLabelText('Headline'), { target: { value: 'My own headline' } })
    fireEvent.click(screen.getByRole('button', { name: /Start from my CV/ }))
    expect(screen.getByText('Replace your text with your CV?')).toBeInTheDocument()
    expect(screen.getByText('This replaces your headline.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByLabelText('Headline')).toHaveValue('My own headline')
    expect(screen.getByLabelText('About')).toHaveValue('')

    fireEvent.click(screen.getByRole('button', { name: /Start from my CV/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Use my CV' }))
    expect(screen.getByLabelText('Headline')).toHaveValue('Senior Frontend Engineer')
  })

  it('says so when the CV has nothing to bring over', () => {
    renderWithToasts()
    fireEvent.click(screen.getByRole('button', { name: /Start from my CV/ }))
    expect(screen.getByText('Nothing to bring over yet')).toBeInTheDocument()
  })
})
