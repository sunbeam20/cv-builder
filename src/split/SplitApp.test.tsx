import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { SplitApp } from './SplitApp'
import { Toaster } from '../components/ui/Toaster'
import { useToastStore } from '../lib/toast'
import { useSplitStore } from './store'
import { emptyPerson } from './model'

beforeEach(() => {
  localStorage.clear()
  useToastStore.setState({ toasts: [] })
  useSplitStore.setState({
    groupName: 'Trip',
    currency: 'USD',
    people: [emptyPerson('You'), emptyPerson('Friend')],
    expenses: [],
  })
})

const renderApp = () =>
  render(
    <>
      <SplitApp />
      <Toaster />
    </>,
  )

const addPerson = (name: string) => {
  fireEvent.change(screen.getByLabelText('New person name'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: 'Add person' }))
}

const addExpense = (description: string, amount: string) => {
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: description } })
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: amount } })
  fireEvent.click(screen.getByRole('button', { name: /Add expense/i }))
}

const idOf = (name: string) => useSplitStore.getState().people.find((person) => person.name === name)!.id

describe('SplitApp', () => {
  it('adds and splits an expense', () => {
    renderApp()
    addExpense('Dinner', '40')
    expect(screen.getByText('Dinner')).toBeInTheDocument()
    expect(screen.queryByText('Everyone is settled up.')).not.toBeInTheDocument()
  })

  it('adds a person', () => {
    renderApp()
    addPerson('Cara')
    expect(screen.getAllByText('Cara').length).toBeGreaterThan(0)
  })

  it('reveals per-person inputs when choosing Exact', () => {
    renderApp()
    expect(screen.queryByLabelText('You split value')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Split mode'), { target: { value: 'exact' } })
    expect(screen.getByLabelText('You split value')).toBeInTheDocument()
    expect(screen.getByLabelText('Friend split value')).toBeInTheDocument()
  })

  it('includes people added after the page opened in new expenses', () => {
    renderApp()
    addPerson('Alice')
    addPerson('Bob')
    expect(screen.getByRole('button', { name: 'Alice' })).toHaveAttribute('aria-pressed', 'true')
    addExpense('Dinner', '100')
    const [expense] = useSplitStore.getState().expenses
    expect(expense?.participants).toEqual(['You', 'Friend', 'Alice', 'Bob'].map(idOf))
    expect(screen.getByText('is owed $75.00')).toBeInTheDocument()
  })

  it('keeps people left out of the split left out when someone new joins', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Friend' }))
    addPerson('Alice')
    addExpense('Taxi', '20')
    expect(useSplitStore.getState().expenses[0]?.participants).toEqual(['You', 'Alice'].map(idOf))
  })

  it('falls back to the first person as payer when the payer is removed', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Remove You' }))
    expect(screen.getByLabelText('Paid by')).toHaveValue(idOf('Friend'))
    addPerson('Alice')
    addExpense('Lunch', '30')
    expect(useSplitStore.getState().expenses[0]?.payerId).toBe(idOf('Friend'))
    expect(screen.getByText('Friend paid')).toBeInTheDocument()
    expect(screen.queryByText(/Unknown/)).not.toBeInTheDocument()
  })

  it('shows balances that match the settle-up lines', () => {
    renderApp()
    addPerson('Alice')
    addExpense('Dinner', '100')
    expect(screen.getByText('is owed $66.66')).toBeInTheDocument()
    expect(screen.getAllByText('$33.33')).toHaveLength(2)
  })

  it('says how many expenses go with a removed person and can undo it exactly', () => {
    renderApp()
    addPerson('Alice')
    addExpense('Dinner', '90')
    addExpense('Taxi', '30')
    const before = useSplitStore.getState()
    fireEvent.click(screen.getByRole('button', { name: 'Remove You' }))
    expect(useSplitStore.getState().expenses).toHaveLength(0)
    expect(screen.getByText('Removed You and 2 expenses')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(useSplitStore.getState().people).toEqual(before.people)
    expect(useSplitStore.getState().expenses).toEqual(before.expenses)
    expect(screen.queryByText('Removed You and 2 expenses')).not.toBeInTheDocument()
  })

  it('undoes removing an expense', () => {
    renderApp()
    addExpense('Dinner', '40')
    const list = screen.getByText(/^Expenses \(/).parentElement!
    fireEvent.click(within(list).getByRole('button', { name: 'Remove Dinner' }))
    expect(useSplitStore.getState().expenses).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(useSplitStore.getState().expenses.map((expense) => expense.description)).toEqual(['Dinner'])
  })
})
