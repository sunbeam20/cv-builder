import { describe, expect, it } from 'vitest'
import {
  adjustedComp,
  annualBonus,
  averageAnnualComp,
  bestOfferId,
  costAdjusted,
  effectiveTotal,
  emptyOffer,
  formatMoney,
  monthlyTake,
  projectedComp,
  totalComp,
  vestedBy,
  yearlyEquity,
} from './model'

describe('totalComp / monthlyTake', () => {
  it('sums base, bonus, first-year equity and sign-on', () => {
    // A 1-year cliff on 4-year vesting releases 25% of the grant at the end of year one.
    const offer = { ...emptyOffer(), base: 100000, targetBonusPct: 10, signOn: 20000, equityTotal: 40000 }
    expect(annualBonus(offer)).toBe(10000)
    expect(totalComp(offer)).toBe(140000)
    expect(monthlyTake(offer)).toBe(11667)
  })
})

describe('vestedBy', () => {
  it('vests nothing before the cliff, then the accrued share at once', () => {
    const offer = { ...emptyOffer(), equityTotal: 60000, vestingYears: 4, cliffYears: 2 }
    expect(vestedBy(offer, 0)).toBe(0)
    expect(vestedBy(offer, 1)).toBe(0)
    expect(vestedBy(offer, 2)).toBe(30000)
    expect(vestedBy(offer, 3)).toBe(45000)
    expect(vestedBy(offer, 4)).toBe(60000)
    expect(vestedBy(offer, 6)).toBe(60000)
  })
})

describe('yearlyEquity', () => {
  it('vests the first year at a 1-year cliff', () => {
    const offer = { ...emptyOffer(), equityTotal: 60000, vestingYears: 4, cliffYears: 1 }
    expect(yearlyEquity(offer, 0)).toBe(15000)
  })

  it('vests 25% a year on 4-year vesting with a 1-year cliff', () => {
    const offer = { ...emptyOffer(), equityTotal: 100000, vestingYears: 4, cliffYears: 1 }
    const yearly = [0, 1, 2, 3, 4].map((year) => yearlyEquity(offer, year))
    expect(yearly).toEqual([25000, 25000, 25000, 25000, 0])
  })

  it('catches up the accrued share at a longer cliff', () => {
    const offer = { ...emptyOffer(), equityTotal: 100000, vestingYears: 4, cliffYears: 2 }
    const yearly = [0, 1, 2, 3].map((year) => yearlyEquity(offer, year))
    expect(yearly).toEqual([0, 50000, 25000, 25000])
    expect(yearly.reduce((sum, amount) => sum + amount, 0)).toBe(offer.equityTotal)
  })

  it('vests immediately across all years with no cliff', () => {
    const offer = { ...emptyOffer(), equityTotal: 80000, vestingYears: 4, cliffYears: 0 }
    const yearly = [0, 1, 2, 3].map((year) => yearlyEquity(offer, year))
    expect(yearly).toEqual([20000, 20000, 20000, 20000])
  })

  it('vests everything in year one when vestingYears is zero', () => {
    const offer = { ...emptyOffer(), equityTotal: 50000, vestingYears: 0, cliffYears: 0 }
    expect(yearlyEquity(offer, 0)).toBe(50000)
    expect(yearlyEquity(offer, 1)).toBe(0)
  })
})

describe('projectedComp', () => {
  it('returns the requested number of years', () => {
    const offer = { ...emptyOffer(), base: 120000, targetBonusPct: 10 }
    expect(projectedComp(offer)).toHaveLength(4)
    expect(projectedComp(offer, 6)).toHaveLength(6)
  })

  it('includes the sign-on only in year one', () => {
    const offer = { ...emptyOffer(), base: 100000, targetBonusPct: 10, signOn: 25000, equityTotal: 40000 }
    const yearly = projectedComp(offer)
    expect(yearly[0]).toBe(145000)
    expect(yearly[1]).toBe(120000)
    expect(yearly[2]).toBe(120000)
    expect(yearly[3]).toBe(120000)
  })

  it('spreads a 4-year grant evenly from year one', () => {
    const offer = { ...emptyOffer(), base: 130000, equityTotal: 200000 }
    expect(projectedComp(offer)).toEqual([180000, 180000, 180000, 180000])
  })
})

describe('averageAnnualComp', () => {
  it('averages the projection, including the one-off sign-on', () => {
    const offer = { ...emptyOffer(), base: 100000, signOn: 20000, equityTotal: 80000 }
    expect(averageAnnualComp(offer)).toBe(125000)
    expect(averageAnnualComp(offer, 2)).toBe(130000)
  })
})

describe('effectiveTotal', () => {
  it('applies the tax rate and rounds', () => {
    expect(effectiveTotal({ ...emptyOffer(), base: 100000, taxRate: 25 })).toBe(75000)
  })

  it('taxes the 4-year average rather than year one', () => {
    const offer = { ...emptyOffer(), base: 100000, signOn: 40000, taxRate: 25 }
    expect(averageAnnualComp(offer)).toBe(110000)
    expect(effectiveTotal(offer)).toBe(82500)
  })

  it('leaves total comp untouched at 0% tax', () => {
    const offer = { ...emptyOffer(), base: 90000, targetBonusPct: 10 }
    expect(totalComp(offer)).toBe(99000)
    expect(effectiveTotal(offer)).toBe(99000)
  })
})

describe('cost of living / adjusted', () => {
  it('normalises the after-tax total for cost of living', () => {
    const offer = { ...emptyOffer(), base: 120000, costOfLiving: 120 }
    expect(effectiveTotal(offer)).toBe(120000)
    expect(adjustedComp(offer)).toBe(100000)
    expect(costAdjusted(offer)).toBe(adjustedComp(offer))
  })

  it('treats a zero index as 100', () => {
    expect(adjustedComp({ ...emptyOffer(), base: 50000, costOfLiving: 0 })).toBe(50000)
  })
})

describe('bestOfferId', () => {
  it('picks the highest cost-adjusted comp', () => {
    const cheap = { ...emptyOffer('Cheap'), id: 'a', base: 100000, costOfLiving: 80 }
    const pricey = { ...emptyOffer('Pricey'), id: 'b', base: 110000, costOfLiving: 150 }
    expect(bestOfferId([cheap, pricey])).toBe('a')
  })

  it('counts the whole equity grant, not just year one', () => {
    const cash = { ...emptyOffer('Cash'), id: 'cash', base: 150000 }
    const equity = { ...emptyOffer('Equity'), id: 'equity', base: 130000, equityTotal: 200000 }
    expect(totalComp(cash)).toBe(150000)
    expect(totalComp(equity)).toBe(180000)
    expect(bestOfferId([cash, equity])).toBe('equity')
  })

  it('ranks on the multi-year average so a sign-on does not outweigh a grant', () => {
    const signOn = { ...emptyOffer('Sign-on'), id: 'sign', base: 120000, signOn: 60000 }
    const equity = { ...emptyOffer('Equity'), id: 'equity', base: 120000, equityTotal: 120000 }
    // The sign-on wins year one (180k vs 150k), but the grant keeps paying after it.
    expect(totalComp(signOn)).toBeGreaterThan(totalComp(equity))
    expect(averageAnnualComp(signOn)).toBe(135000)
    expect(averageAnnualComp(equity)).toBe(150000)
    expect(bestOfferId([signOn, equity])).toBe('equity')
  })

  it('returns null for no offers', () => {
    expect(bestOfferId([])).toBeNull()
  })
})

describe('formatMoney', () => {
  it('formats with the given currency', () => {
    expect(formatMoney(1234, 'USD')).toBe('$1,234')
  })
})