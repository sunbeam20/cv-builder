import { beforeEach, describe, expect, it } from 'vitest'
import { snapshotMedicine, useMedicineStore } from './store'
import { doseKey } from './model'

const reset = () =>
  useMedicineStore.setState({ medicines: [], taken: {}, noStock: {}, notified: {}, notifications: false })

const add = (remaining: number) => {
  useMedicineStore.getState().addMedicine({ name: 'A', times: ['09:00'], remaining })
  return useMedicineStore.getState().medicines.at(-1)!.id
}

const remainingOf = (id: string) => useMedicineStore.getState().medicines.find((m) => m.id === id)?.remaining

beforeEach(() => {
  localStorage.clear()
  reset()
})

describe('dose stock', () => {
  it('uses one dose when ticked and returns it when un-ticked', () => {
    const id = add(2)
    useMedicineStore.getState().toggleDose(id, '2026-03-10', '09:00')
    expect(remainingOf(id)).toBe(1)
    useMedicineStore.getState().toggleDose(id, '2026-03-10', '09:00')
    expect(remainingOf(id)).toBe(2)
  })

  it('does not create stock when un-ticking a dose taken at 0 left', () => {
    const id = add(0)
    useMedicineStore.getState().toggleDose(id, '2026-03-10', '09:00')
    expect(remainingOf(id)).toBe(0)
    useMedicineStore.getState().toggleDose(id, '2026-03-10', '09:00')
    expect(remainingOf(id)).toBe(0)
    expect(useMedicineStore.getState().noStock).toEqual({})
  })

  it('keeps the books straight across a refill', () => {
    const id = add(0)
    useMedicineStore.getState().toggleDose(id, '2026-03-10', '09:00') // taken with none left
    useMedicineStore.getState().refill(id, 30)
    expect(remainingOf(id)).toBe(30)
    useMedicineStore.getState().toggleDose(id, '2026-03-10', '09:00') // un-tick: used no stock
    expect(remainingOf(id)).toBe(30)
    useMedicineStore.getState().toggleDose(id, '2026-03-10', '09:00') // tick again: uses one
    expect(remainingOf(id)).toBe(29)
  })

  it('ignores refills that are not positive whole numbers', () => {
    const id = add(5)
    useMedicineStore.getState().refill(id, 0)
    useMedicineStore.getState().refill(id, -3)
    useMedicineStore.getState().refill(id, Number.NaN)
    expect(remainingOf(id)).toBe(5)
  })
})

describe('delete and undo', () => {
  it('restores a deleted medicine with its history and position', () => {
    const first = add(10)
    const second = add(10)
    useMedicineStore.getState().toggleDose(first, '2026-03-10', '09:00')
    const snapshot = snapshotMedicine(useMedicineStore.getState(), first)!
    useMedicineStore.getState().removeMedicine(first)
    expect(useMedicineStore.getState().medicines.map((m) => m.id)).toEqual([second])
    expect(useMedicineStore.getState().taken).toEqual({})
    useMedicineStore.getState().restoreMedicine(snapshot)
    expect(useMedicineStore.getState().medicines.map((m) => m.id)).toEqual([first, second])
    expect(useMedicineStore.getState().taken).toEqual({ [doseKey(first, '2026-03-10', '09:00')]: true })
    // A second undo is a no-op rather than a duplicate.
    useMedicineStore.getState().restoreMedicine(snapshot)
    expect(useMedicineStore.getState().medicines).toHaveLength(2)
  })
})

describe('markNotified', () => {
  it('keeps only the given day’s keys', () => {
    useMedicineStore.getState().markNotified(['a|2026-03-09|09:00'], '2026-03-09')
    useMedicineStore.getState().markNotified(['a|2026-03-10|09:00'], '2026-03-10')
    expect(useMedicineStore.getState().notified).toEqual({ 'a|2026-03-10|09:00': true })
  })
})
