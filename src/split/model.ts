export interface Person {
  id: string
  name: string
}

export type SplitMode = 'even' | 'percent' | 'exact' | 'shares'

export interface Expense {
  id: string
  description: string
  amount: number
  payerId: string
  participants: string[]
  split: { mode: SplitMode; values: Record<string, number> }
}

export const uid = (): string => Math.random().toString(36).slice(2, 11)

export const emptyPerson = (name: string): Person => ({ id: uid(), name })

export interface Balance {
  personId: string
  name: string
  net: number
}

export interface Settlement {
  from: string
  to: string
  amount: number
}

const round = (value: number): number => Math.round(value * 100) / 100

/** Money as whole cents, so splits can be shared out without rounding drift. */
export const toCents = (value: number): number => Math.round((Number.isFinite(value) ? value : 0) * 100)

/**
 * Share `total` whole units (e.g. cents) out in proportion to `weights` so the parts
 * add up to exactly `total`. Largest remainder method: leftover units go to the
 * biggest fractional parts, ties to the earlier entry, so the result is deterministic.
 * With no positive weight the total is shared evenly.
 */
export function apportion(total: number, weights: number[]): number[] {
  if (weights.length === 0) return []
  const clean = weights.map((weight) => (Number.isFinite(weight) && weight > 0 ? weight : 0))
  const sum = clean.reduce((acc, weight) => acc + weight, 0)
  const basis = sum > 0 ? clean : clean.map(() => 1)
  const basisSum = sum > 0 ? sum : basis.length
  const exact = basis.map((weight) => (total * weight) / basisSum)
  const parts = exact.map((value) => Math.floor(value))
  let left = total - parts.reduce((acc, part) => acc + part, 0)
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - parts[index]! }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index)
  for (const { index } of byRemainder) {
    if (left <= 0) break
    parts[index]! += 1
    left -= 1
  }
  return parts
}

function weightsFor(expense: Expense, participants: string[]): number[] {
  const { mode, values } = expense.split
  if (mode === 'even') return participants.map(() => 1)
  return participants.map((id) => values[id] ?? 0)
}

/**
 * Each participant's share in cents. Shares always add up to the expense exactly; if
 * someone has left the group, their part is spread over the rest in proportion.
 */
function centShares(expense: Expense, participants: string[]): Map<string, number> {
  const cents = apportion(toCents(expense.amount), weightsFor(expense, participants))
  return new Map(participants.map((id, index) => [id, cents[index] ?? 0]))
}

export function shareFor(expense: Expense, personId: string): number {
  if (!expense.participants.includes(personId)) return 0
  return (centShares(expense, expense.participants).get(personId) ?? 0) / 100
}

/** Whether removing this person removes the expense too: they paid it, or it was only theirs. */
export const expenseGoesWith = (expense: Expense, personId: string): boolean =>
  expense.payerId === personId || expense.participants.every((id) => id === personId)

export function validateSplit(expense: Expense): string | null {
  const { mode, values } = expense.split
  if (mode === 'even') return null
  const participants = expense.participants
  if (participants.length === 0) return 'Select at least one participant.'

  if (mode === 'percent') {
    const total = participants.reduce((sum, id) => sum + (values[id] ?? 0), 0)
    if (Math.abs(total - 100) > 0.01) return 'Percentages should add up to 100%.'
    return null
  }

  if (mode === 'exact') {
    const total = participants.reduce((sum, id) => sum + (values[id] ?? 0), 0)
    if (Math.abs(total - expense.amount) > 0.01) return 'Exact amounts should add up to the total.'
    return null
  }

  const positive = participants.every((id) => (values[id] ?? 0) > 0)
  if (!positive) return 'Each share weight must be greater than zero.'
  return null
}

/** Net balance per person. Positive means they are owed money. Balances always sum to zero. */
export function computeBalances(people: Person[], expenses: Expense[]): Balance[] {
  const net = new Map<string, number>(people.map((person) => [person.id, 0]))

  for (const expense of expenses) {
    // An expense whose payer has left the group can't be settled with anyone, so skip it
    // rather than leave debts owed to nobody.
    if (!net.has(expense.payerId)) continue
    const participants = expense.participants.filter((id) => net.has(id))
    if (participants.length === 0) continue
    const shares = centShares(expense, participants)
    net.set(expense.payerId, (net.get(expense.payerId) ?? 0) + toCents(expense.amount))
    for (const id of participants) net.set(id, (net.get(id) ?? 0) - (shares.get(id) ?? 0))
  }

  return people.map((person) => ({ personId: person.id, name: person.name, net: (net.get(person.id) ?? 0) / 100 }))
}

/** Fewest transfers that settle every balance; worked in cents so they add up exactly. */
export function simplifyDebts(balances: Balance[]): Settlement[] {
  const creditors = balances
    .map((b) => ({ name: b.name, cents: toCents(b.net) }))
    .filter((b) => b.cents > 0)
    .sort((a, b) => b.cents - a.cents)
  const debtors = balances
    .map((b) => ({ name: b.name, cents: -toCents(b.net) }))
    .filter((b) => b.cents > 0)
    .sort((a, b) => b.cents - a.cents)

  const settlements: Settlement[] = []
  let i = 0
  let j = 0
  while (i < creditors.length && j < debtors.length) {
    const creditor = creditors[i]!
    const debtor = debtors[j]!
    const cents = Math.min(creditor.cents, debtor.cents)
    if (cents > 0) settlements.push({ from: debtor.name, to: creditor.name, amount: cents / 100 })
    creditor.cents -= cents
    debtor.cents -= cents
    if (creditor.cents <= 0) i += 1
    if (debtor.cents <= 0) j += 1
  }
  return settlements
}

export const totalSpend = (expenses: Expense[]): number =>
  round(expenses.reduce((sum, expense) => sum + expense.amount, 0))

export const formatMoney = (value: number, currency: string): string => {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value)
  } catch {
    return `${value.toFixed(2)} ${currency}`
  }
}
