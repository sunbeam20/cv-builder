import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { NegotiationApp } from './NegotiationApp'
import { STORAGE_KEY, useNegotiationStore } from './store'
import { defaultSetup } from './model'

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

const startCall = (style: RegExp) => {
  fireEvent.click(screen.getByRole('radio', { name: style }))
  click(/Take the call/)
}

beforeEach(() => {
  localStorage.clear()
  useNegotiationStore.setState({ setup: defaultSetup(), results: [], game: null })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('NegotiationApp', () => {
  it('plays the best line through to the end screen', () => {
    render(<NegotiationApp typingDelayMs={0} />)
    fireEvent.change(screen.getByLabelText(/Role title/), { target: { value: 'Product Designer' } })
    startCall(/Flexible/)

    expect(screen.getByText(/excited to offer you the Product Designer position/)).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: 'Goodwill' })).toHaveAttribute('aria-valuenow', '70')

    click('Thank them and ask for a day to review')
    expect(screen.getByText(/Have a proper look/)).toBeInTheDocument()
    click('Ask about the whole package first')
    click('Ask for $72,000 (+20%) and explain why')
    expect(screen.getByText(/market data for Product Designer roles/)).toBeInTheDocument()
    click('Ask for a signing bonus plus a remote day')

    const panel = screen.getByRole('region', { name: 'Offer so far' })
    expect(within(panel).getByText('$66,300')).toBeInTheDocument()
    expect(within(panel).getByText('$3,000')).toBeInTheDocument()
    expect(within(panel).getByText('1 day/wk')).toBeInTheDocument()

    click('Accept and ask for it in writing')

    expect(screen.getByRole('heading', { name: '+$9,963 (16.6%)' })).toBeInTheDocument()
    expect(screen.getByLabelText('Grade A')).toBeInTheDocument()
    expect(screen.getByText(/Nothing left on the table/)).toBeInTheDocument()
    const lessons = within(screen.getByRole('list', { name: 'Tactic lessons' })).getAllByRole('listitem')
    expect(lessons).toHaveLength(7)
    expect(lessons.every((item) => item.textContent?.startsWith('Used:'))).toBe(true)
    expect(screen.queryByRole('button', { name: 'Push once more' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Play again/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Try another recruiter style/ })).toBeInTheDocument()

    // The history card picks up the result.
    expect(screen.getAllByText('+$9,963 (16.6%)')).toHaveLength(2)
    expect(screen.getByText('1 game')).toBeInTheDocument()
  })

  it('shows what accepting on the spot left on the table', () => {
    render(<NegotiationApp typingDelayMs={0} />)
    startCall(/Flexible/)
    click('Accept on the spot')

    expect(screen.getByRole('heading', { name: '+$0 (0%)' })).toBeInTheDocument()
    expect(screen.getByText(/on the table/)).toHaveTextContent('You left $9,963 on the table.')
    expect(screen.getByLabelText('Grade D')).toBeInTheDocument()
    expect(screen.getByText(/Key lesson: Don't accept on the spot/)).toBeInTheDocument()
  })

  it('pulls the offer after aggressive play with a hardball recruiter', () => {
    render(<NegotiationApp typingDelayMs={0} />)
    startCall(/Hardball/)
    click('Counter right away')
    click('Ask for $72,000 (+20%)')
    click(/Say you'll walk away/)

    expect(screen.getByRole('heading', { name: 'Offer pulled' })).toBeInTheDocument()
    expect(screen.getByLabelText('Grade F')).toBeInTheDocument()
    expect(screen.getByText(/withdrawing the offer/)).toBeInTheDocument()
    expect(screen.getByText(/You walked away with nothing/)).toBeInTheDocument()
    expect(screen.getAllByText('Offer pulled')).toHaveLength(2)
  })

  it('plays again with the same setup', () => {
    render(<NegotiationApp typingDelayMs={0} />)
    startCall(/Tight budget/)
    click('Accept on the spot')
    click(/Play again/)
    expect(screen.queryByRole('heading', { name: /\+\$0/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Accept on the spot' })).toBeInTheDocument()
    expect(screen.getByText('Recruiter: Tight budget')).toBeInTheDocument()
  })

  it('goes back to setup with the next style selected', () => {
    render(<NegotiationApp typingDelayMs={0} />)
    startCall(/Flexible/)
    click('Accept on the spot')
    click(/Try another recruiter style/)
    expect(screen.getByRole('radio', { name: /Tight budget/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('button', { name: /Take the call/ })).toBeInTheDocument()
  })

  it('hides a surprise recruiter until the end', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    render(<NegotiationApp typingDelayMs={0} />)
    startCall(/Surprise me/)
    expect(screen.getByText('Recruiter: Mystery')).toBeInTheDocument()
    click('Accept on the spot')
    expect(screen.getByText(/Surprise!/)).toHaveTextContent('Surprise! Your recruiter was Hardball')
  })

  it('shows the recruiter typing before each reply', () => {
    vi.useFakeTimers()
    render(<NegotiationApp typingDelayMs={500} />)
    startCall(/Flexible/)
    expect(screen.getByLabelText('Sam is typing')).toBeInTheDocument()
    expect(screen.queryByText(/excited to offer you/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Accept on the spot' })).not.toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(screen.getByText(/excited to offer you/)).toBeInTheDocument()
    click('Counter right away')
    expect(screen.getByText(/hoping the base would be a bit higher/)).toBeInTheDocument()
    expect(screen.queryByText(/What number did you have in mind/)).not.toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(screen.getByText(/What number did you have in mind/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ask about the whole package first' })).toBeInTheDocument()
  })

  it('needs a salary before the call starts, and can start over', () => {
    render(<NegotiationApp typingDelayMs={0} />)
    const salary = screen.getByLabelText(/Offered base salary/)
    fireEvent.change(salary, { target: { value: '' } })
    expect(screen.getByRole('button', { name: /Take the call/ })).toBeDisabled()
    fireEvent.change(salary, { target: { value: '85000' } })
    click(/Take the call/)
    expect(screen.getByText(/\$85,000 a year/)).toBeInTheDocument()
    click(/Start over/)
    expect(screen.getByRole('button', { name: /Take the call/ })).toBeInTheDocument()
  })

  it('saves results but not the conversation', () => {
    render(<NegotiationApp typingDelayMs={0} />)
    startCall(/Flexible/)
    click('Accept on the spot')
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!)
    expect(saved.state.results).toHaveLength(1)
    expect(saved.state.game).toBeUndefined()
  })
})
