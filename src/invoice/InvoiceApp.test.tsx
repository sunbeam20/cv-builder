import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { InvoiceApp } from './InvoiceApp'
import { Toaster } from '../components/ui/Toaster'
import { useToastStore } from '../lib/toast'
import { useInvoiceStore } from './store'
import { emptyInvoice, emptyParty, type Invoice } from './model'

const year = new Date().getFullYear()
const number = (n: number) => `INV-${year}-${String(n).padStart(3, '0')}`

const savedInvoice = (n: number, client: string): Invoice => ({
  ...emptyInvoice(number(n)),
  from: { ...emptyParty(), name: 'Me' },
  to: { ...emptyParty(), name: client },
  items: [{ id: `item-${n}`, description: 'Work', quantity: 1, unitPrice: 100 }],
})

beforeEach(() => {
  localStorage.clear()
  useToastStore.setState({ toasts: [] })
  useInvoiceStore.setState({ invoices: [], from: emptyParty(), draft: null })
})

afterEach(() => {
  vi.restoreAllMocks()
})

const renderApp = () =>
  render(
    <>
      <InvoiceApp />
      <Toaster />
    </>,
  )

const fillValidInvoice = (client = 'Acme') => {
  fireEvent.change(screen.getByLabelText('From name'), { target: { value: 'Me' } })
  fireEvent.change(screen.getByLabelText('Client name'), { target: { value: client } })
  fireEvent.change(screen.getByLabelText('Item description'), { target: { value: 'Consulting' } })
  fireEvent.change(screen.getByLabelText('Item unit price'), { target: { value: '100' } })
}

const save = () => fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))

describe('InvoiceApp', () => {
  it('calculates the total from line items', () => {
    renderApp()
    fireEvent.change(screen.getByLabelText('Item description'), { target: { value: 'Consulting' } })
    fireEvent.change(screen.getByLabelText('Item quantity'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Item unit price'), { target: { value: '100' } })
    expect(screen.getAllByText('$200.00').length).toBeGreaterThan(0)
  })

  it('adds a line item', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /Add line/i }))
    expect(screen.getAllByLabelText('Item description')).toHaveLength(2)
  })

  it('refuses to save an incomplete invoice', () => {
    renderApp()
    save()
    expect(useInvoiceStore.getState().invoices).toHaveLength(0)
  })

  it('numbers a new draft after the saved invoices', () => {
    useInvoiceStore.setState({ invoices: [savedInvoice(2, 'Beta'), savedInvoice(1, 'Alpha')] })
    renderApp()
    expect(screen.getByLabelText('Invoice number')).toHaveValue(number(3))
    expect(screen.getByText(`Unsaved invoice ${number(3)}`)).toBeInTheDocument()
  })

  it('starts a second invoice with the next number after saving the first', () => {
    renderApp()
    fillValidInvoice('Acme')
    save()
    expect(screen.getByText(`Editing ${number(1)}`)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /New invoice/i }))
    expect(screen.getByLabelText('Invoice number')).toHaveValue(number(2))
    expect(screen.getByText(`Unsaved invoice ${number(2)}`)).toBeInTheDocument()
    expect(screen.getByLabelText('Client name')).toHaveValue('')

    fillValidInvoice('Globex')
    save()
    expect(useInvoiceStore.getState().invoices.map((invoice) => invoice.number).sort()).toEqual([number(1), number(2)])
  })

  it('shows which saved invoice is being edited and when it has unsaved changes', () => {
    useInvoiceStore.setState({ invoices: [savedInvoice(1, 'Alpha'), savedInvoice(2, 'Beta')] })
    renderApp()
    const list = screen.getByLabelText('Saved invoices')
    fireEvent.click(within(list).getByRole('button', { name: `${number(2)} · Beta` }))
    expect(screen.getByText(`Editing ${number(2)}`)).toBeInTheDocument()
    expect(within(list).getByRole('button', { name: `${number(2)} · Beta` })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByText(/^Saved\./)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Client name'), { target: { value: 'Beta Ltd' } })
    expect(screen.getByText(/Unsaved changes/)).toBeInTheDocument()
    save()
    expect(useInvoiceStore.getState().invoices.find((invoice) => invoice.number === number(2))?.to.name).toBe('Beta Ltd')
    expect(useInvoiceStore.getState().invoices).toHaveLength(2)
  })

  it('offers Undo when starting a new invoice sets unsaved work aside', () => {
    renderApp()
    fireEvent.change(screen.getByLabelText('Client name'), { target: { value: 'Half done' } })
    fireEvent.click(screen.getByRole('button', { name: /New invoice/i }))
    expect(screen.getByLabelText('Client name')).toHaveValue('')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByLabelText('Client name')).toHaveValue('Half done')
  })

  it('keeps the unsaved draft after leaving and coming back', () => {
    const first = renderApp()
    fireEvent.change(screen.getByLabelText('Client name'), { target: { value: 'Acme' } })
    first.unmount()
    renderApp()
    expect(screen.getByLabelText('Client name')).toHaveValue('Acme')
  })

  it('does not store anything just for opening the tool', () => {
    localStorage.clear()
    renderApp()
    expect(useInvoiceStore.getState().draft).toBeNull()
    expect(localStorage.getItem('invoice-generator-v1')).toBeNull()
  })

  it('will not save a number another saved invoice already uses', () => {
    useInvoiceStore.setState({ invoices: [savedInvoice(1, 'Alpha')] })
    renderApp()
    fillValidInvoice('Acme')
    fireEvent.change(screen.getByLabelText('Invoice number'), { target: { value: number(1) } })
    save()
    expect(useInvoiceStore.getState().invoices).toHaveLength(1)
    expect(screen.getByText(`${number(1)} is already used by another saved invoice`)).toBeInTheDocument()
  })

  it('deletes a saved invoice with Undo', () => {
    useInvoiceStore.setState({ invoices: [savedInvoice(2, 'Beta'), savedInvoice(1, 'Alpha')] })
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: `Delete ${number(2)}` }))
    expect(useInvoiceStore.getState().invoices.map((invoice) => invoice.number)).toEqual([number(1)])
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(useInvoiceStore.getState().invoices.map((invoice) => invoice.number)).toEqual([number(2), number(1)])
  })

  it('prints only the invoice', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    useInvoiceStore.setState({ invoices: [savedInvoice(1, 'Alpha')] })
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /Print/i }))
    expect(print).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Invoice editor')).toHaveClass('no-print')
    expect(screen.getByLabelText('Saved invoices')).toHaveClass('no-print')
    const preview = screen.getByLabelText('Invoice preview')
    expect(preview).not.toHaveClass('no-print')
    expect(preview.closest('.no-print')).toBeNull()
  })
})
