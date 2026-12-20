export interface Offer {
  id: string
  company: string
  role: string
  base: number
  targetBonusPct: number
  signOn: number
  equityTotal: number
  vestingYears: number
  cliffYears: number
  taxRate: number
  costOfLiving: number
  remoteDays: number
}

export const uid = (): string => Math.random().toString(36).slice(2, 11)

export const emptyOffer = (company = ''): Offer => ({
  id: uid(),
  company,
  role: '',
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

export const annualBonus = (offer: Offer): number => (offer.base * offer.targetBonusPct) / 100

/**
 * Value of the grant vested by the end of `years` years. Nothing vests before the
 * cliff; at the cliff the accrued share vests at once, then it vests evenly
 * (so a 1-year cliff on 4-year vesting gives 25% a year from year 1).
 */
export const vestedBy = (offer: Offer, years: number): number => {
  const vesting = offer.vestingYears
  if (vesting <= 0) return years >= 1 ? offer.equityTotal : 0
  const cliff = Math.max(offer.cliffYears, 0)
  if (years < cliff) return 0
  return (Math.min(years, vesting) / vesting) * offer.equityTotal
}

/** Equity that vests during year `yearIndex` (0 = the first year). */
export const yearlyEquity = (offer: Offer, yearIndex: number): number =>
  Math.round(vestedBy(offer, yearIndex + 1) - vestedBy(offer, yearIndex))

export const projectedComp = (offer: Offer, years = 4): number[] => {
  const base = annualBonus(offer)
  const list: number[] = []
  for (let i = 0; i < years; i += 1) {
    const value = offer.base + base + yearlyEquity(offer, i) + (i === 0 ? offer.signOn : 0)
    list.push(Math.round(value))
  }
  return list
}

/** Year-one total: base, bonus, equity vesting in year one, and the sign-on bonus. */
export const totalComp = (offer: Offer): number =>
  offer.base + annualBonus(offer) + yearlyEquity(offer, 0) + offer.signOn

/** Years averaged to rank offers, so a whole typical grant and one-off sign-on count fairly. */
export const RANKING_YEARS = 4

/** Average yearly total over the first `years` years (the basis for after-tax, adjusted and "Best"). */
export const averageAnnualComp = (offer: Offer, years = RANKING_YEARS): number => {
  const values = projectedComp(offer, years)
  return values.length === 0 ? 0 : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
}

/** After-tax average yearly total. */
export const effectiveTotal = (offer: Offer): number =>
  Math.round(averageAnnualComp(offer) * (1 - offer.taxRate / 100))

/** After-tax average yearly total, normalised to a cost-of-living index of 100. */
export const costAdjusted = (offer: Offer): number => {
  const index = offer.costOfLiving > 0 ? offer.costOfLiving : 100
  return Math.round((effectiveTotal(offer) / index) * 100)
}

export const adjustedComp = costAdjusted

/** Year-one total spread over twelve months. */
export const monthlyTake = (offer: Offer): number => Math.round(totalComp(offer) / 12)

/** The offer with the highest cost-adjusted, after-tax average over RANKING_YEARS. */
export const bestOfferId = (offers: Offer[]): string | null => {
  if (offers.length === 0) return null
  return offers.reduce((best, offer) => (adjustedComp(offer) > adjustedComp(best) ? offer : best), offers[0]!).id
}

export const formatMoney = (value: number, currency = 'USD'): string =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value)

export const formatCompact = (value: number): string =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value)