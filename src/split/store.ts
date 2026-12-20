import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import { emptyPerson, expenseGoesWith, uid, type Expense, type Person } from './model'

export const STORAGE_KEY = 'expense-splitter-v1'

export interface RemovedExpense {
  expense: Expense
  index: number
}

/** Everything `removePerson` took out, so it can be put back exactly. */
export interface RemovedPerson {
  person: Person
  index: number
  /** Expenses that went with them (ones they paid or that were only theirs), in list order. */
  expenses: RemovedExpense[]
}

interface SplitState {
  groupName: string
  currency: string
  people: Person[]
  expenses: Expense[]
  setGroupName: (name: string) => void
  setCurrency: (currency: string) => void
  addPerson: (name: string) => void
  /** Removes the person and the expenses that go with them; returns what was removed. */
  removePerson: (id: string) => RemovedPerson | null
  restorePerson: (removed: RemovedPerson) => void
  addExpense: (expense: Omit<Expense, 'id'>) => void
  removeExpense: (id: string) => RemovedExpense | null
  restoreExpense: (removed: RemovedExpense) => void
  reset: () => void
}

const initialPeople = (): Person[] => [emptyPerson('You'), emptyPerson('Friend')]

export const useSplitStore = create<SplitState>()(
  persist(
    immer((set, get) => ({
      groupName: 'Trip',
      currency: 'USD',
      people: initialPeople(),
      expenses: [],

      setGroupName: (name) =>
        set((state) => {
          state.groupName = name
        }),
      setCurrency: (currency) =>
        set((state) => {
          state.currency = currency
        }),
      addPerson: (name) =>
        set((state) => {
          const trimmed = name.trim()
          if (trimmed) state.people.push(emptyPerson(trimmed))
        }),
      removePerson: (id) => {
        const { people, expenses } = get()
        const index = people.findIndex((person) => person.id === id)
        if (index === -1) return null
        const removed: RemovedPerson = {
          person: people[index]!,
          index,
          expenses: expenses.flatMap((expense, at) => (expenseGoesWith(expense, id) ? [{ expense, index: at }] : [])),
        }
        set((state) => {
          state.people.splice(index, 1)
          state.expenses = state.expenses.filter((expense) => !expenseGoesWith(expense, id))
        })
        return removed
      },
      restorePerson: ({ person, index, expenses }) =>
        set((state) => {
          if (state.people.some((existing) => existing.id === person.id)) return
          state.people.splice(Math.min(index, state.people.length), 0, person)
          // Ascending order puts each expense back at its original position.
          for (const { expense, index: at } of expenses) {
            if (state.expenses.some((existing) => existing.id === expense.id)) continue
            state.expenses.splice(Math.min(at, state.expenses.length), 0, expense)
          }
        }),
      addExpense: (expense) =>
        set((state) => {
          state.expenses.push({ ...expense, id: uid() })
        }),
      removeExpense: (id) => {
        const index = get().expenses.findIndex((expense) => expense.id === id)
        if (index === -1) return null
        const removed: RemovedExpense = { expense: get().expenses[index]!, index }
        set((state) => {
          state.expenses.splice(index, 1)
        })
        return removed
      },
      restoreExpense: ({ expense, index }) =>
        set((state) => {
          if (state.expenses.some((existing) => existing.id === expense.id)) return
          state.expenses.splice(Math.min(index, state.expenses.length), 0, expense)
        }),
      reset: () =>
        set((state) => {
          state.people = initialPeople()
          state.expenses = []
        }),
    })),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 2,
      migrate: (persisted) => {
        const state = persisted as
          | {
              groupName?: string
              currency?: string
              people?: Person[]
              expenses?: Array<Omit<Expense, 'split'> & { split?: Expense['split'] }>
            }
          | undefined
        const expenses: Expense[] = (Array.isArray(state?.expenses) ? state.expenses : []).map((expense) => ({
          ...expense,
          split: expense.split ?? { mode: 'even', values: {} },
        }))
        return { ...state, expenses }
      },
    },
  ),
)
