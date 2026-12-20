import { beforeEach, describe, expect, it } from 'vitest'
import { useSplitStore } from './store'
import type { Expense, Person } from './model'

const people: Person[] = [
  { id: 'a', name: 'Alice' },
  { id: 'b', name: 'Bob' },
  { id: 'c', name: 'Cara' },
]

const expense = (id: string, payerId: string, participants: string[]): Expense => ({
  id,
  description: id,
  amount: 30,
  payerId,
  participants,
  split: { mode: 'even', values: {} },
})

const expenses: Expense[] = [
  expense('e1', 'b', ['a', 'b', 'c']),
  expense('e2', 'a', ['a', 'b']),
  expense('e3', 'c', ['b', 'c']),
  expense('e4', 'b', ['a']),
  expense('e5', 'a', ['b', 'c']),
]

const get = () => useSplitStore.getState()

beforeEach(() => {
  localStorage.clear()
  useSplitStore.setState({ people, expenses })
})

describe('split store', () => {
  it('removes a person with the expenses they paid or that were only theirs', () => {
    const removed = get().removePerson('a')
    expect(removed?.person).toEqual(people[0])
    expect(removed?.expenses.map((entry) => entry.expense.id)).toEqual(['e2', 'e4', 'e5'])
    expect(get().people.map((person) => person.id)).toEqual(['b', 'c'])
    expect(get().expenses.map((item) => item.id)).toEqual(['e1', 'e3'])
  })

  it('restores a removed person and their expenses exactly', () => {
    const removed = get().removePerson('a')!
    get().restorePerson(removed)
    expect(get().people).toEqual(people)
    expect(get().expenses).toEqual(expenses)
    // Restoring twice is a no-op.
    get().restorePerson(removed)
    expect(get().expenses).toHaveLength(expenses.length)
  })

  it('returns null when removing someone who is not there', () => {
    expect(get().removePerson('zzz')).toBeNull()
    expect(get().removeExpense('zzz')).toBeNull()
  })

  it('removes and restores a single expense in place', () => {
    const removed = get().removeExpense('e3')!
    expect(removed.index).toBe(2)
    expect(get().expenses.map((item) => item.id)).toEqual(['e1', 'e2', 'e4', 'e5'])
    get().restoreExpense(removed)
    expect(get().expenses).toEqual(expenses)
  })
})
