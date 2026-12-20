import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { CoverLetterApp } from './CoverLetterApp'
import { useCoverStore } from './store'
import { SAMPLE_BODY, emptyLetter, emptySender } from './model'
import { Toaster } from '../components/ui/Toaster'
import { useToastStore } from '../lib/toast'
import { useResumeStore } from '../store/resumeStore'
import { sampleResume } from '../lib/sampleData'

beforeEach(() => {
  localStorage.clear()
  useToastStore.setState({ toasts: [] })
  useResumeStore.getState().reset()
  useCoverStore.setState({ letters: [emptyLetter()], sender: emptySender() })
})

const renderWithToasts = () =>
  render(
    <>
      <CoverLetterApp />
      <Toaster />
    </>,
  )

describe('CoverLetterApp', () => {
  it('renders a letter preview', () => {
    render(<CoverLetterApp />)
    expect(screen.getByText(/Dear Hiring Manager,/)).toBeInTheDocument()
  })

  it('reflects the job title in the preview', () => {
    render(<CoverLetterApp />)
    fireEvent.change(screen.getByLabelText('Job title'), { target: { value: 'Frontend Engineer' } })
    expect(screen.getAllByText(/Frontend Engineer/).length).toBeGreaterThan(0)
  })

  it('applies a tone snippet to the opening', () => {
    render(<CoverLetterApp />)
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Acme' } })
    fireEvent.click(screen.getByRole('button', { name: 'Direct' }))
    expect(screen.getByLabelText('Opening')).toHaveValue(
      "I'm applying for the {jobTitle} role at {company}. Here's why I think I'm a strong fit.",
    )
  })

  it('changes font style via toggle', () => {
    render(<CoverLetterApp />)
    const fontSelect = screen.getByLabelText('Font')
    expect(fontSelect).toHaveValue('sans')
    fireEvent.change(fontSelect, { target: { value: 'serif' } })
    expect(fontSelect).toHaveValue('serif')
  })

  it('shows Improve AI button', () => {
    render(<CoverLetterApp />)
    expect(screen.getAllByRole('button', { name: /Improve/i }).length).toBeGreaterThan(0)
  })

  it('offers Undo when a tone snippet replaces typed text', () => {
    renderWithToasts()
    const opening = screen.getByLabelText('Opening')
    fireEvent.change(opening, { target: { value: 'My own opening line.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Direct' }))
    expect(opening).not.toHaveValue('My own opening line.')
    expect(screen.getByText('Opening replaced')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(opening).toHaveValue('My own opening line.')
    expect(screen.queryByText('Opening replaced')).not.toBeInTheDocument()
  })

  it('swaps one tone snippet for another without a toast', () => {
    renderWithToasts()
    fireEvent.click(screen.getByRole('button', { name: 'Direct' }))
    fireEvent.click(screen.getByRole('button', { name: 'Warm' }))
    expect((screen.getByLabelText('Opening') as HTMLTextAreaElement).value).toMatch(/^Hello!/)
    expect(screen.queryByText('Opening replaced')).not.toBeInTheDocument()
  })

  it('offers Undo when the sample body replaces typed text', () => {
    renderWithToasts()
    const body = screen.getByLabelText('Body')
    fireEvent.change(body, { target: { value: 'Two years of hard-won lessons.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sample body' }))
    expect(body).toHaveValue(SAMPLE_BODY)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(body).toHaveValue('Two years of hard-won lessons.')
  })

  it('signs the starter letter from the CV Builder profile', () => {
    useResumeStore.getState().replace(sampleResume())
    render(<CoverLetterApp />)
    expect(screen.getByLabelText('Your name')).toHaveValue('Jordan Avery')
    expect(screen.getByLabelText('Sender email')).toHaveValue('jordan.avery@email.com')
    expect(screen.getByLabelText('Sender location')).toHaveValue('Austin, TX')
  })

  it('leaves a letter that already has text alone', () => {
    useResumeStore.getState().replace(sampleResume())
    useCoverStore.setState({ letters: [{ ...emptyLetter(), body: 'Started already.' }] })
    render(<CoverLetterApp />)
    expect(screen.getByLabelText('Your name')).toHaveValue('')
  })

  it('signs a new letter like the last one', () => {
    useResumeStore.getState().replace(sampleResume())
    render(<CoverLetterApp />)
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'J. Avery' } })
    fireEvent.click(screen.getByRole('button', { name: /New letter/ }))
    expect(useCoverStore.getState().letters).toHaveLength(2)
    expect(screen.getByLabelText('Your name')).toHaveValue('J. Avery')
    expect(screen.getByLabelText('Sender email')).toHaveValue('jordan.avery@email.com')
  })

  it('prints only the letter', () => {
    const { container } = render(<CoverLetterApp />)
    const printed = (element: Element) => !element.closest('.no-print')
    const letter = container.querySelector('pre')!
    expect(letter).toHaveTextContent('Dear Hiring Manager,')
    expect(printed(letter)).toBe(true)
    expect(printed(screen.getByRole('banner'))).toBe(false)
    expect(printed(screen.getByRole('button', { name: /New letter/ }))).toBe(false)
    expect(printed(screen.getByLabelText('Job title'))).toBe(false)
    expect(printed(screen.getByRole('button', { name: /Print/ }))).toBe(false)
    // Nothing printable is left beside the letter.
    const printable = [...container.querySelectorAll('*')].filter(
      (element) => printed(element) && !element.contains(letter) && !letter.contains(element),
    )
    expect(printable).toEqual([])
  })
})
