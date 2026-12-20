import { beforeEach, describe, expect, it } from 'vitest'
import { initialDraft, useInvoiceStore } from './store'
import { emptyInvoice, emptyParty, type Invoice } from './model'

const year = new Date().getFullYear()
const savedInvoice = (number: string): Invoice => ({
  ...emptyInvoice(number),
  from: { ...emptyParty(), name: 'Me' },
  to: { ...emptyParty(), name: 'Client' },
  items: [{ id: `item-${number}`, description: 'Work', quantity: 1, unitPrice: 100 }],
})

const get = () => useInvoiceStore.getState()

beforeEach(() => {
  localStorage.clear()
  useInvoiceStore.setState({ invoices: [], from: { ...emptyParty(), name: 'Me' }, draft: null })
})

describe('initialDraft', () => {
  it('numbers a fresh draft after the saved invoices', () => {
    useInvoiceStore.setState({ invoices: [savedInvoice(`INV-${year}-002`), savedInvoice(`INV-${year}-001`)] })
    const draft = initialDraft()
    expect(draft.number).toBe(`INV-${year}-003`)
    expect(draft.from.name).toBe('Me')
  })

  it('keeps a draft that has been typed into', () => {
    const kept = { ...emptyInvoice(`INV-${year}-007`), to: { ...emptyParty(), name: 'Acme' } }
    useInvoiceStore.setState({ draft: kept })
    expect(initialDraft()).toEqual(kept)
  })

  it('keeps a saved invoice that was open for editing', () => {
    const invoice = savedInvoice(`INV-${year}-001`)
    useInvoiceStore.setState({ invoices: [invoice], draft: invoice })
    expect(initialDraft()).toEqual(invoice)
  })

  it('replaces an untouched draft with a fresh one', () => {
    const stale = { ...emptyInvoice(`INV-${year}-001`), issueDate: '2020-01-01' }
    useInvoiceStore.setState({ invoices: [savedInvoice(`INV-${year}-001`)], draft: stale })
    const draft = initialDraft()
    expect(draft.number).toBe(`INV-${year}-002`)
    expect(draft.issueDate).not.toBe('2020-01-01')
  })
})

describe('restoreInvoice', () => {
  it('puts a deleted invoice back where it was, once', () => {
    const invoices = [savedInvoice('A'), savedInvoice('B'), savedInvoice('C')]
    useInvoiceStore.setState({ invoices })
    const removed = invoices[1]!
    get().removeInvoice(removed.id)
    get().restoreInvoice(removed, 1)
    get().restoreInvoice(removed, 1)
    expect(get().invoices.map((invoice) => invoice.number)).toEqual(['A', 'B', 'C'])
  })
})
