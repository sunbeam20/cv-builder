import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import { createMedicine, doseKey, type Medicine } from './model'

export const STORAGE_KEY = 'medicine-reminder-v1'

/** Everything removed with a medicine, so the delete can be undone. */
export interface MedicineSnapshot {
  medicine: Medicine
  index: number
  taken: Record<string, boolean>
  noStock: Record<string, boolean>
}

interface MedicineState {
  medicines: Medicine[]
  taken: Record<string, boolean>
  /** Dose keys ticked while stock was 0: they used no stock, so un-ticking returns none. */
  noStock: Record<string, boolean>
  /** Opted in to browser notifications (they only fire while the page is open). */
  notifications: boolean
  /** Dose keys already notified, so a reload doesn't notify again. Only today's are kept. */
  notified: Record<string, boolean>
  addMedicine: (input: { name: string; dosage?: string; times?: string[]; remaining?: number }) => void
  updateMedicine: (id: string, patch: Partial<Pick<Medicine, 'name' | 'dosage' | 'times' | 'remaining'>>) => void
  /** Add `count` doses to the stock after a refill. */
  refill: (id: string, count: number) => void
  removeMedicine: (id: string) => void
  restoreMedicine: (snapshot: MedicineSnapshot) => void
  toggleDose: (medicineId: string, date: string, time: string) => void
  resetToday: (date: string) => void
  setNotifications: (on: boolean) => void
  markNotified: (keys: string[], date: string) => void
  clearAll: () => void
}

const pick = (source: Record<string, boolean>, prefix: string): Record<string, boolean> =>
  Object.fromEntries(Object.entries(source).filter(([key]) => key.startsWith(prefix)))

/** Capture a medicine and its dose history before deleting it. */
export const snapshotMedicine = (
  state: Pick<MedicineState, 'medicines' | 'taken' | 'noStock'>,
  id: string,
): MedicineSnapshot | null => {
  const index = state.medicines.findIndex((item) => item.id === id)
  const medicine = state.medicines[index]
  if (!medicine) return null
  return {
    medicine,
    index,
    taken: pick(state.taken, `${id}|`),
    noStock: pick(state.noStock, `${id}|`),
  }
}

export const useMedicineStore = create<MedicineState>()(
  persist(
    immer((set) => ({
      medicines: [],
      taken: {},
      noStock: {},
      notifications: false,
      notified: {},

      addMedicine: (input) =>
        set((state) => {
          if (!input.name.trim()) return
          state.medicines.push(createMedicine(input))
        }),

      updateMedicine: (id, patch) =>
        set((state) => {
          const medicine = state.medicines.find((item) => item.id === id)
          if (!medicine) return
          if (patch.name !== undefined) medicine.name = patch.name.trim()
          if (patch.dosage !== undefined) medicine.dosage = patch.dosage.trim()
          if (patch.times !== undefined) medicine.times = [...patch.times].sort()
          if (patch.remaining !== undefined) medicine.remaining = Math.max(0, Math.round(patch.remaining))
        }),

      refill: (id, count) =>
        set((state) => {
          const medicine = state.medicines.find((item) => item.id === id)
          const added = Math.round(count)
          if (!medicine || !Number.isFinite(added) || added <= 0) return
          medicine.remaining += added
        }),

      removeMedicine: (id) =>
        set((state) => {
          const index = state.medicines.findIndex((item) => item.id === id)
          if (index !== -1) state.medicines.splice(index, 1)
          for (const map of [state.taken, state.noStock, state.notified]) {
            for (const key of Object.keys(map)) {
              if (key.startsWith(`${id}|`)) delete map[key]
            }
          }
        }),

      restoreMedicine: ({ medicine, index, taken, noStock }) =>
        set((state) => {
          if (state.medicines.some((item) => item.id === medicine.id)) return
          state.medicines.splice(Math.min(index, state.medicines.length), 0, medicine)
          Object.assign(state.taken, taken)
          Object.assign(state.noStock, noStock)
        }),

      toggleDose: (medicineId, date, time) =>
        set((state) => {
          const key = doseKey(medicineId, date, time)
          const medicine = state.medicines.find((item) => item.id === medicineId)
          if (state.taken[key]) {
            delete state.taken[key]
            if (state.noStock[key]) delete state.noStock[key]
            else if (medicine) medicine.remaining += 1
          } else {
            state.taken[key] = true
            if (medicine && medicine.remaining > 0) medicine.remaining -= 1
            else state.noStock[key] = true
          }
        }),

      resetToday: (date) =>
        set((state) => {
          for (const key of Object.keys(state.taken)) {
            if (!key.includes(`|${date}|`)) continue
            delete state.taken[key]
            if (state.noStock[key]) {
              delete state.noStock[key]
              continue
            }
            const medicine = state.medicines.find((item) => key.startsWith(`${item.id}|`))
            if (medicine) medicine.remaining += 1
          }
        }),

      setNotifications: (on) =>
        set((state) => {
          state.notifications = on
        }),

      markNotified: (keys, date) =>
        set((state) => {
          for (const key of Object.keys(state.notified)) {
            if (!key.includes(`|${date}|`)) delete state.notified[key]
          }
          for (const key of keys) state.notified[key] = true
        }),

      clearAll: () =>
        set((state) => {
          state.medicines = []
          state.taken = {}
          state.noStock = {}
          state.notified = {}
        }),
    })),
    { name: STORAGE_KEY, storage: createJSONStorage(() => localStorage), version: 1 },
  ),
)
