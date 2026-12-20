import { describe, expect, it, beforeEach } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { HomePage } from './HomePage'
import { BRAND } from './config'
import { useHubStore } from './hubStore'
import { LIVE_TOOLS } from './tools'

describe('HomePage', () => {
  beforeEach(() => {
    window.location.hash = '#/'
    localStorage.clear()
    useHubStore.setState({ recents: [], favourites: [], visited: [], journey: null })
  })

  it('renders the brand, hero, and a card for every tool', () => {
    render(<HomePage />)
    expect(screen.getAllByText(BRAND).length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Free tools for your next career move.')
    expect(screen.getAllByRole('button', { name: /^Open / })).toHaveLength(LIVE_TOOLS.length)
    expect(screen.getByLabelText(`${BRAND} home`)).toBeInTheDocument()
  })

  it('opens a tool from anywhere on its card, and pins it without opening it', () => {
    render(<HomePage />)
    fireEvent.click(screen.getByRole('button', { name: 'Pin CV Builder' }))
    expect(window.location.hash).toBe('#/')
    expect(useHubStore.getState().favourites).toContain('cv')
    fireEvent.click(screen.getByRole('button', { name: 'Open CV Builder' }))
    expect(window.location.hash).toBe('#/cv-builder')
  })

  it('flags the newest tools', () => {
    render(<HomePage />)
    const card = screen.getByRole('button', { name: 'Open Job Ad Decoder' }).closest('h3')!
    expect(within(card).getByText('New')).toBeInTheDocument()
  })

  it('filters the directory by category, and back to all', () => {
    render(<HomePage />)
    const filters = screen.getByRole('group', { name: 'Show tools by category' })
    fireEvent.click(within(filters).getByRole('button', { name: /Finance/ }))
    expect(screen.getAllByRole('button', { name: /^Open / }).map((button) => button.textContent)).toEqual([
      'Invoice Generator',
      'Expense Splitter',
    ])
    fireEvent.click(within(filters).getByRole('button', { name: /Finance/ }))
    expect(screen.getAllByRole('button', { name: /^Open / })).toHaveLength(LIVE_TOOLS.length)
  })

  it('shows the privacy banner', () => {
    render(<HomePage />)
    expect(screen.getByText('Your data never leaves your browser')).toBeInTheDocument()
  })

  describe('free CV check', () => {
    it('scores the sample CV with its top fixes', async () => {
      render(<HomePage />)
      expect(screen.getByRole('heading', { name: 'How does your CV score?' })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Try a sample CV' }))
      expect(await screen.findByRole('img', { name: /^Score \d+ out of 100, grade/ }, { timeout: 5000 })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /See the full report/ })).toBeInTheDocument()
    })

    it('scores pasted text and opens the full report on it', async () => {
      render(<HomePage />)
      fireEvent.click(screen.getByRole('button', { name: 'Paste text instead' }))
      const scoreIt = screen.getByRole('button', { name: 'Score it' })
      expect(scoreIt).toBeDisabled()
      localStorage.setItem('ats-scanner-draft-v1', JSON.stringify({ text: 'old', jobDescription: 'Kept JD' }))
      fireEvent.change(screen.getByLabelText('Paste your CV text'), {
        target: { value: 'Jane Doe\nExperience\n- Led a team of 5 and cut costs by 20%' },
      })
      fireEvent.click(scoreIt)
      fireEvent.click(await screen.findByRole('button', { name: /See the full report/ }))
      expect(window.location.hash).toBe('#/ats-scanner')
      expect(JSON.parse(localStorage.getItem('ats-scanner-draft-v1')!)).toEqual({
        text: 'Jane Doe\nExperience\n- Led a team of 5 and cut costs by 20%',
        jobDescription: 'Kept JD',
      })
    })

    it('explains a file it cannot read', async () => {
      render(<HomePage />)
      const image = new File(['x'], 'photo.png', { type: 'image/png' })
      fireEvent.change(screen.getByLabelText('CV file to score'), { target: { files: [image] } })
      expect(await screen.findByRole('alert')).toHaveTextContent("That file type isn't supported")
    })
  })

  describe('What brings you here?', () => {
    it('turns a goal into a plan that starts at step one', () => {
      render(<HomePage />)
      fireEvent.click(screen.getByRole('button', { name: 'Looking for a job' }))
      expect(screen.getByRole('button', { name: 'Looking for a job' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByText('Your plan · 0 of 4 done')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /Start here/ }))
      expect(window.location.hash).toBe('#/cv-builder')
    })

    it('ticks off tools already opened and moves "Start here" to the next one', () => {
      useHubStore.setState({ journey: 'job-hunt', visited: ['cv', 'ats'] })
      render(<HomePage />)
      expect(screen.getByText('Your plan · 2 of 4 done')).toBeInTheDocument()
      const steps = screen.getAllByRole('listitem').filter((item) => within(item).queryByText(/Job Ad Decoder/))
      expect(within(steps[0]).getByRole('button', { name: /Start here/ })).toBeInTheDocument()
    })

    it('clears the plan', () => {
      useHubStore.setState({ journey: 'offer' })
      render(<HomePage />)
      fireEvent.click(screen.getByRole('button', { name: /Clear plan/ }))
      expect(useHubStore.getState().journey).toBeNull()
      expect(screen.queryByText(/Your plan/)).not.toBeInTheDocument()
    })
  })

  describe('Welcome back', () => {
    it('stays hidden on a first visit', () => {
      render(<HomePage />)
      expect(screen.queryByText('Welcome back')).not.toBeInTheDocument()
    })

    it("shows a returning visitor's numbers and opens the tool behind each", async () => {
      const applications = [{ status: 'applied' }, { status: 'interview' }]
      localStorage.setItem('job-tracker-v1', JSON.stringify({ state: { applications }, version: 1 }))
      render(<HomePage />)
      expect(await screen.findByText('Welcome back')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /applications · 1 interviewing/ }))
      expect(window.location.hash).toBe('#/job-tracker')
    })
  })

  it("shows today's Daily Bullet and the new tools in the bento", async () => {
    render(<HomePage />)
    expect(await screen.findByText(/^Daily Bullet (#\d+|Preview)$/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Play today's challenge/ }))
    expect(window.location.hash).toBe('#/daily')

    expect(screen.getByText('By the numbers')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Negotiation Simulator' }))
    expect(window.location.hash).toBe('#/negotiate')
  })
})
