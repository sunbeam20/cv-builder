import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import { emptyInvoice, emptyParty, isBlankInvoice, nextInvoiceNumber, type Invoice, type Party } from './model'

export const STORAGE_KEY = 'invoice-generator-v1'

interface InvoiceState {
  invoices: Invoice[]
  from: Party
  /** The invoice open in the editor, kept so it survives leaving the page. Saved invoices share its id. */
  draft: Invoice | null
  setFrom: (patch: Partial<Party>) => void
  setDraft: (draft: Invoice | null) => void
  saveInvoice: (invoice: Invoice) => void
  removeInvoice: (id: string) => void
  restoreInvoice: (invoice: Invoice, index: number) => void
}

export const useInvoiceStore = create<InvoiceState>()(
  persist(
    immer((set, get) => ({
      invoices: [],
      from: emptyParty(),
      draft: null,

      setFrom: (patch) =>
        set((state) => {
          Object.assign(state.from, patch)
        }),

      setDraft: (draft) => {
        // Persisting writes storage on every set, even a no-op one, so skip those.
        if (get().draft === draft) return
        set((state) => {
          state.draft = draft
        })
      },

      saveInvoice: (invoice) =>
        set((state) => {
          const index = state.invoices.findIndex((item) => item.id === invoice.id)
          if (index === -1) state.invoices.unshift(invoice)
          else state.invoices[index] = invoice
        }),

      removeInvoice: (id) =>
        set((state) => {
          const index = state.invoices.findIndex((item) => item.id === id)
          if (index !== -1) state.invoices.splice(index, 1)
        }),

      restoreInvoice: (invoice, index) =>
        set((state) => {
          if (state.invoices.some((item) => item.id === invoice.id)) return
          state.invoices.splice(Math.max(0, Math.min(index, state.invoices.length)), 0, invoice)
        }),
    })),
    { name: STORAGE_KEY, storage: createJSONStorage(() => localStorage), version: 2,
      migrate: (persisted) => {
        const state = persisted as { invoices?: Partial<Invoice>[] | undefined; from?: Partial<Party> | undefined }
        return {
          invoices: (state?.invoices ?? []).map((invoice) => ({ ...emptyInvoice(), ...invoice })),
          from: { ...emptyParty(), ...state?.from },
        }
      } },
  ),
)

export const draftFrom = (from: Party, numbers: string[]): Invoice => {
  const invoice = emptyInvoice(nextInvoiceNumber(numbers))
  invoice.from = { ...from }
  return invoice
}

/**
 * The invoice to open with: the kept draft if it is a saved invoice or has been typed
 * into, otherwise a fresh one numbered after the saved invoices and dated today.
 */
export const initialDraft = (): Invoice => {
  const { draft, from, invoices } = useInvoiceStore.getState()
  if (draft && (invoices.some((invoice) => invoice.id === draft.id) || !isBlankInvoice(draft))) {
    return { ...emptyInvoice(draft.number), ...draft }
  }
  return draftFrom(from, invoices.map((invoice) => invoice.number))
}
