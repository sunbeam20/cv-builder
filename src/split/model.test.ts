import { describe, expect, it } from 'vitest'
import {
  apportion,
  computeBalances,
  expenseGoesWith,
  shareFor,
  simplifyDebts,
  totalSpend,
  validateSplit,
  type Expense,
  type Person,
} from './model'

const people: Person[] = [
  { id: 'a', name: 'Alice' },
  { id: 'b', name: 'Bob' },
  { id: 'c', name: 'Cara' },
]

const expense = (over: Partial<Expense>): Expense => ({
  id: Math.random().toString(36).slice(2),
  description: 'x',
  amount: 0,
  payerId: 'a',
  participants: ['a', 'b', 'c'],
  split: { mode: 'even', values: {} },
  ...over,
})

const net = (balances: ReturnType<typeof computeBalances>, id: string): number =>
  balances.find((b) => b.personId === id)?.net ?? 0

describe('computeBalances', () => {
  it('splits an expense equally among participants', () => {
    const balances = computeBalances(people, [expense({ amount: 30, payerId: 'a' })])
    expect(net(balances, 'a')).toBe(20)
    expect(net(balances, 'b')).toBe(-10)
    expect(net(balances, 'c')).toBe(-10)
  })

  it('ignores participants that are not in the group', () => {
    const balances = computeBalances(people, [expense({ amount: 20, payerId: 'a', participants: ['b', 'x'] })])
    expect(net(balances, 'a')).toBe(20)
    expect(net(balances, 'b')).toBe(-20)
  })

  it('splits by percent', () => {
    const balances = computeBalances(people, [
      expense({ amount: 100, payerId: 'c', participants: ['a', 'b'], split: { mode: 'percent', values: { a: 50, b: 50 } } }),
    ])
    expect(net(balances, 'a')).toBe(-50)
    expect(net(balances, 'b')).toBe(-50)
    expect(net(balances, 'c')).toBe(100)
  })

  it('splits by exact amounts', () => {
    const balances = computeBalances(people, [
      expense({ amount: 100, payerId: 'c', participants: ['a', 'b'], split: { mode: 'exact', values: { a: 70, b: 30 } } }),
    ])
    expect(net(balances, 'a')).toBe(-70)
    expect(net(balances, 'b')).toBe(-30)
    expect(net(balances, 'c')).toBe(100)
  })

  it('splits by shares', () => {
    const balances = computeBalances(people, [
      expense({ amount: 30, payerId: 'c', participants: ['a', 'b'], split: { mode: 'shares', values: { a: 2, b: 1 } } }),
    ])
    expect(net(balances, 'a')).toBe(-20)
    expect(net(balances, 'b')).toBe(-10)
    expect(net(balances, 'c')).toBe(30)
  })
})

describe('validateSplit', () => {
  it('accepts an even split', () => {
    expect(validateSplit(expense({ amount: 30 }))).toBeNull()
  })

  it('rejects percentages that do not sum to 100', () => {
    const message = validateSplit(
      expense({ amount: 100, participants: ['a', 'b'], split: { mode: 'percent', values: { a: 40, b: 40 } } }),
    )
    expect(message).toBeTruthy()
    expect(message).toMatch(/100/)
  })

  it('rejects exact amounts that do not sum to the total', () => {
    expect(
      validateSplit(expense({ amount: 100, participants: ['a', 'b'], split: { mode: 'exact', values: { a: 40, b: 40 } } })),
    ).toBeTruthy()
  })

  it('rejects shares that are not all positive', () => {
    expect(
      validateSplit(expense({ amount: 100, participants: ['a', 'b'], split: { mode: 'shares', values: { a: 2, b: 0 } } })),
    ).toBeTruthy()
  })
})

describe('simplifyDebts', () => {
  it('produces the minimum transfers', () => {
    const balances = computeBalances(people, [expense({ amount: 30, payerId: 'a' })])
    const settlements = simplifyDebts(balances)
    expect(settlements).toHaveLength(2)
    expect(settlements.every((s) => s.to === 'Alice' && s.amount === 10)).toBe(true)
  })

  it('returns nothing when balanced', () => {
    expect(simplifyDebts(computeBalances(people, []))).toEqual([])
  })
})

describe('totalSpend', () => {
  it('sums all expenses', () => {
    expect(totalSpend([expense({ amount: 30 }), expense({ amount: 12.5 })])).toBe(42.5)
  })
})

describe('apportion', () => {
  it('shares out every unit, extra units to the earliest entries', () => {
    expect(apportion(10_000, [1, 1, 1])).toEqual([3334, 3333, 3333])
    expect(apportion(1, [1, 1, 1])).toEqual([1, 0, 0])
    expect(apportion(30, [0.1, 0.2])).toEqual([10, 20])
  })

  it('gives leftovers to the largest remainders', () => {
    // 100 cents by 1:2 is 33.3 / 66.7, so the second part takes the spare cent.
    expect(apportion(100, [1, 2])).toEqual([33, 67])
  })

  it('splits evenly when no weight is positive, and handles no entries', () => {
    expect(apportion(10, [0, 0])).toEqual([5, 5])
    expect(apportion(10, [])).toEqual([])
  })
})

describe('cent-exact splitting', () => {
  /** Total in whole cents. */
  const sum = (values: number[]) => values.reduce((acc, value) => acc + Math.round(value * 100), 0)

  it('keeps shares of an expense adding up to the amount', () => {
    const dinner = expense({ amount: 100 })
    expect(['a', 'b', 'c'].map((id) => shareFor(dinner, id))).toEqual([33.34, 33.33, 33.33])
  })

  it('makes the payer balance match the settle-up lines for 100 split three ways', () => {
    const balances = computeBalances(people, [expense({ amount: 100, payerId: 'a' })])
    expect(net(balances, 'a')).toBe(66.66)
    expect(net(balances, 'b')).toBe(-33.33)
    expect(net(balances, 'c')).toBe(-33.33)
    const settlements = simplifyDebts(balances)
    expect(sum(settlements.map((s) => s.amount))).toBe(6666)
  })

  it('balances always sum to zero and settle-ups pay every creditor exactly', () => {
    const many: Person[] = Array.from({ length: 7 }, (_, index) => ({ id: `p${index}`, name: `P${index}` }))
    const ids = many.map((person) => person.id)
    const expenses = [
      expense({ amount: 10, payerId: 'p0', participants: ids }),
      expense({ amount: 0.01, payerId: 'p1', participants: ['p2', 'p3', 'p4'] }),
      expense({ amount: 99.99, payerId: 'p2', participants: ids, split: { mode: 'shares', values: { p0: 1, p1: 2, p2: 3, p3: 1, p4: 1, p5: 1, p6: 7 } } }),
      expense({ amount: 45.5, payerId: 'p6', participants: ['p0', 'p1', 'p5'], split: { mode: 'percent', values: { p0: 33.33, p1: 33.33, p5: 33.34 } } }),
    ]
    const balances = computeBalances(many, expenses)
    expect(sum(balances.map((b) => b.net))).toBe(0)
    const settlements = simplifyDebts(balances)
    for (const balance of balances) {
      const received = sum(settlements.filter((s) => s.to === balance.name).map((s) => s.amount))
      const paid = sum(settlements.filter((s) => s.from === balance.name).map((s) => s.amount))
      expect(received - paid).toBe(Math.round(balance.net * 100))
    }
  })

  it('spreads a departed participant share so balances still sum to zero', () => {
    const balances = computeBalances(people, [
      expense({ amount: 90, payerId: 'a', participants: ['b', 'c', 'gone'], split: { mode: 'percent', values: { b: 50, c: 25, gone: 25 } } }),
    ])
    expect(net(balances, 'a')).toBe(90)
    expect(net(balances, 'b')).toBe(-60)
    expect(net(balances, 'c')).toBe(-30)
  })

  it('skips an expense whose payer is not in the group', () => {
    const balances = computeBalances(people, [expense({ amount: 30, payerId: 'gone' })])
    expect(balances.every((b) => b.net === 0)).toBe(true)
  })
})

describe('expenseGoesWith', () => {
  it('matches expenses the person paid or that were only theirs', () => {
    expect(expenseGoesWith(expense({ payerId: 'a' }), 'a')).toBe(true)
    expect(expenseGoesWith(expense({ payerId: 'b', participants: ['a'] }), 'a')).toBe(true)
    expect(expenseGoesWith(expense({ payerId: 'b', participants: ['a', 'c'] }), 'a')).toBe(false)
  })
})
