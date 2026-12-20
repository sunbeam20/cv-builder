import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { OfferCompareApp } from './OfferCompareApp'
import { useOfferStore } from './store'
import { Toaster } from '../components/ui/Toaster'
import { useToastStore } from '../lib/toast'
import { emptyOffer, type Offer } from './model'

const makeOffer = (company: string): Offer => ({
  ...emptyOffer(company),
  base: 0,
  targetBonusPct: 0,
  signOn: 0,
  equityTotal: 0,
  vestingYears: 4,
  cliffYears: 1,
  taxRate: 0,
  costOfLiving: 100,
  remoteDays: 0,
})

beforeEach(() => {
  localStorage.clear()
  useToastStore.setState({ toasts: [] })
  useOfferStore.setState({ offers: [makeOffer('Offer A'), makeOffer('Offer B')], currency: 'USD' })
})

describe('OfferCompareApp', () => {
  it('computes the total from the base salary', () => {
    render(<OfferCompareApp />)
    fireEvent.change(screen.getByLabelText('Base Offer A'), { target: { value: '100000' } })
    const cells = screen.getAllByText('$100,000')
    expect(cells.length).toBeGreaterThan(0)
  })

  it('adds an offer', () => {
    render(<OfferCompareApp />)
    fireEvent.click(screen.getByRole('button', { name: /Add offer/i }))
    expect(screen.getByLabelText('Base Offer C')).toBeInTheDocument()
  })

  it('removes an offer, with Undo putting it back in place', () => {
    render(
      <>
        <OfferCompareApp />
        <Toaster />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Delete Offer A' }))
    expect(screen.queryByLabelText('Base Offer A')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(useOfferStore.getState().offers.map((offer) => offer.company)).toEqual(['Offer A', 'Offer B'])
  })

  it('counts year-one equity and picks Best on the 4-year average', () => {
    useOfferStore.setState({
      offers: [
        { ...makeOffer('Cash Co'), base: 150000 },
        { ...makeOffer('Equity Co'), base: 130000, equityTotal: 200000 },
      ],
    })
    render(<OfferCompareApp />)
    const equityRow = screen.getByLabelText('Base Equity Co').closest('tr')!
    const cashRow = screen.getByLabelText('Base Cash Co').closest('tr')!
    expect(within(equityRow).getByText('Best')).toBeInTheDocument()
    expect(within(cashRow).queryByText('Best')).not.toBeInTheDocument()
    // Year 1 and the 4-year average both include the 50k/yr that vests from the 1-year cliff.
    expect(within(equityRow).getAllByText('$180,000').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText(/Best cost-adjusted offer/).textContent).toMatch(/Equity Co.*averaged over 4 years/)
    expect(screen.getByText(/\$180,000 year 1 · \$180,000 avg\/yr/)).toBeInTheDocument()
  })

  it('renders a 4-year projection chart per offer', () => {
    render(<OfferCompareApp />)
    expect(screen.getAllByRole('img', { name: /4-year projection/i })).toHaveLength(2)
  })
})