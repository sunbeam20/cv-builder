import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { JobDecoderApp } from './JobDecoderApp'
import DefaultExport from './JobDecoderApp'
import { useJobDecoderStore } from './store'
import { HEALTHY_AD } from './samples'
import { Toaster } from '../components/ui/Toaster'
import { useToastStore } from '../lib/toast'
import { useResumeStore } from '../store/resumeStore'
import { emptyResume } from '../lib/helpers'
import { openTool } from '../home/navigation'
import type { Resume } from '../types'

vi.mock('../home/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../home/navigation')>()),
  openTool: vi.fn(),
}))

beforeEach(() => {
  localStorage.clear()
  useJobDecoderStore.setState({ text: '' })
  useToastStore.setState({ toasts: [] })
  useResumeStore.setState({ resume: emptyResume() as Resume })
  vi.mocked(openTool).mockClear()
  Object.assign(navigator, {
    clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
  })
})

describe('JobDecoderApp', () => {
  it('exports the component as default too', () => {
    expect(DefaultExport).toBe(JobDecoderApp)
  })

  it('shows a friendly empty state before anything is pasted', () => {
    render(<JobDecoderApp />)
    expect(screen.getByLabelText('Job ad')).toHaveValue('')
    expect(screen.getByText(/translate the corporate speak/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Copy summary/ })).not.toBeInTheDocument()
  })

  it('decodes the red-flag example with a verdict, flags and highlights', () => {
    render(<JobDecoderApp />)
    fireEvent.click(screen.getByRole('button', { name: /Red-flag ad/ }))

    expect(screen.getByRole('heading', { name: /Read the small print/ })).toBeInTheDocument()
    expect(screen.getByTestId('jd-score')).toHaveTextContent('0')

    const red = screen.getByRole('region', { name: /Red flags/ })
    expect(within(red).getByText('Work hard, play hard')).toBeInTheDocument()
    expect(within(red).getAllByText('Why it matters').length).toBeGreaterThan(5)
    expect(within(red).getAllByText(/Ask them/).length).toBeGreaterThan(5)

    expect(screen.getByRole('note')).toHaveTextContent(/junior.*5\+ years/i)
    expect(document.querySelectorAll('mark[data-kind="red"]').length).toBeGreaterThan(10)
    expect(useJobDecoderStore.getState().text).toMatch(/Rockstar Ninja/)
  })

  it('decodes the healthy example with green flags and the salary', () => {
    render(<JobDecoderApp />)
    fireEvent.click(screen.getByRole('button', { name: /Healthy ad/ }))

    expect(screen.getByRole('heading', { name: /Looks healthy/ })).toBeInTheDocument()
    const green = screen.getByRole('region', { name: /Green flags/ })
    expect(within(green).getByText('Salary range stated')).toBeInTheDocument()
    expect(screen.getByText(/No red flags spotted/)).toBeInTheDocument()
    expect(screen.getAllByText('£70k – £85k a year').length).toBeGreaterThan(0)
    expect(screen.getByText('Must-haves')).toBeInTheDocument()
    expect(screen.getByText('Nice-to-haves')).toBeInTheDocument()
  })

  it('decodes a pasted ad after a short pause', async () => {
    render(<JobDecoderApp />)
    fireEvent.change(screen.getByLabelText('Job ad'), {
      target: { value: 'Junior Rockstar\nWe are a fast-paced family. Competitive salary, DOE.\nYou need 4+ years of experience.' },
    })
    expect(await screen.findByRole('heading', { name: /Read the small print/ })).toBeInTheDocument()
    expect(screen.getByText('Fast-paced environment')).toBeInTheDocument()
    expect(screen.getByText('Salary DOE')).toBeInTheDocument()
  })

  it('invites you to build a CV when yours is empty', () => {
    render(<JobDecoderApp />)
    fireEvent.click(screen.getByRole('button', { name: /Healthy ad/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Build your CV to see how you match' }))
    expect(openTool).toHaveBeenCalledWith('cv')
  })

  it('compares the ad with your CV when you have one', () => {
    useResumeStore.getState().loadSample()
    render(<JobDecoderApp />)
    fireEvent.click(screen.getByRole('button', { name: /Healthy ad/ }))
    expect(screen.getByText(/Your CV covers/)).toHaveTextContent(/Your CV covers \d+ of \d+ key skills/)
    expect(screen.getByRole('progressbar', { name: 'CV skill coverage' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Build your CV to see how you match' })).not.toBeInTheDocument()
  })

  it('copies a plain-text summary and confirms with a toast', async () => {
    render(
      <>
        <JobDecoderApp />
        <Toaster />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Healthy ad/ }))
    fireEvent.click(screen.getByRole('button', { name: /Copy summary/ }))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining('Ad health: 95/100 (Looks healthy)'))
    expect(await screen.findByText('Summary copied to clipboard')).toBeInTheDocument()
  })

  it('restores the saved ad and clears it', () => {
    useJobDecoderStore.setState({ text: HEALTHY_AD })
    render(<JobDecoderApp />)
    expect(screen.getByRole('heading', { name: /Looks healthy/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Clear/ }))
    expect(screen.getByLabelText('Job ad')).toHaveValue('')
    expect(screen.getByText(/translate the corporate speak/i)).toBeInTheDocument()
  })
})
