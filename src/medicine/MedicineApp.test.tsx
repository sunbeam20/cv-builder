import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MedicineApp } from './MedicineApp'
import { useMedicineStore } from './store'
import { doseKey } from './model'
import { Toaster } from '../components/ui/Toaster'
import { useToastStore } from '../lib/toast'
import { downloadBlob } from '../lib/helpers'

vi.mock('../lib/helpers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/helpers')>()),
  downloadBlob: vi.fn(),
}))

const DAY1 = (h: number, m = 0) => new Date(2026, 2, 10, h, m)
const DAY2 = (h: number, m = 0) => new Date(2026, 2, 11, h, m)

/** Move the clock and let the page notice (the tab regains focus). */
const travelTo = (date: Date) => {
  vi.setSystemTime(date)
  act(() => {
    window.dispatchEvent(new Event('focus'))
  })
}

const renderApp = () =>
  render(
    <>
      <MedicineApp />
      <Toaster />
    </>,
  )

const addMedicine = (name = 'Vitamin D', times = '09:00', left = 30) => {
  fireEvent.change(screen.getByLabelText('Medicine name'), { target: { value: name } })
  fireEvent.change(screen.getByLabelText('Dose times'), { target: { value: times } })
  fireEvent.change(screen.getByLabelText('Doses left'), { target: { value: String(left) } })
  fireEvent.click(screen.getByRole('button', { name: /^Add$/i }))
}

const dose = (label = /Vitamin D 09:00/) => screen.getByRole('button', { name: label })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(DAY1(12))
  localStorage.clear()
  useMedicineStore.setState({ medicines: [], taken: {}, noStock: {}, notified: {}, notifications: false })
  useToastStore.setState({ toasts: [] })
  vi.mocked(downloadBlob).mockClear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('MedicineApp', () => {
  it('shows an empty state', () => {
    renderApp()
    expect(screen.getByText(/No medicines yet/i)).toBeInTheDocument()
  })

  it('adds a medicine and lists its doses', () => {
    renderApp()
    addMedicine()
    expect(screen.getByText('Vitamin D')).toBeInTheDocument()
    expect(screen.getByText(/Today’s doses/i)).toBeInTheDocument()
  })

  it('marks a dose as taken', () => {
    renderApp()
    addMedicine()
    fireEvent.click(dose())
    expect(dose()).toHaveAttribute('aria-pressed', 'true')
  })

  it('starts a fresh checklist after midnight while the page stays open', () => {
    vi.setSystemTime(DAY1(20))
    renderApp()
    addMedicine()
    fireEvent.click(dose())
    expect(dose()).toHaveAttribute('aria-pressed', 'true')
    travelTo(DAY2(8))
    expect(dose()).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('0/1 taken')).toBeInTheDocument()
    // The overdue colour appears once the dose time passes.
    expect(dose().className).not.toContain('amber')
    travelTo(DAY2(9, 30))
    expect(dose()).toHaveAccessibleName('Vitamin D 09:00 overdue')
    expect(dose().className).toContain('amber')
  })

  it('ticks today’s dose (not yesterday’s) on the first tap after an overnight gap', () => {
    vi.setSystemTime(DAY1(20))
    renderApp()
    addMedicine()
    fireEvent.click(dose())
    // No tick or focus event since yesterday evening.
    vi.setSystemTime(DAY2(9, 5))
    fireEvent.click(dose())
    const id = useMedicineStore.getState().medicines[0]!.id
    expect(useMedicineStore.getState().taken).toEqual({
      [doseKey(id, '2026-03-10', '09:00')]: true,
      [doseKey(id, '2026-03-11', '09:00')]: true,
    })
    expect(dose()).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('1/1 taken')).toBeInTheDocument()
  })

  it('records a refill and clears “Refill soon”', () => {
    renderApp()
    addMedicine('Vitamin D', '09:00', 3)
    expect(screen.getByText('Refill soon')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Refill Vitamin D' }))
    fireEvent.change(screen.getByLabelText('Doses added to Vitamin D'), { target: { value: '28' } })
    fireEvent.click(screen.getByRole('button', { name: 'Refilled +28' }))
    expect(screen.getByText('As directed · 31 doses left')).toBeInTheDocument()
    expect(screen.queryByText('Refill soon')).not.toBeInTheDocument()
  })

  it('undoes a delete, dose history included', () => {
    renderApp()
    addMedicine()
    fireEvent.click(dose())
    fireEvent.click(screen.getByRole('button', { name: 'Delete Vitamin D' }))
    expect(screen.queryByText('Vitamin D')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(dose()).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Deleted Vitamin D')).not.toBeInTheDocument()
  })

  it('shows a 7-day adherence strip', () => {
    renderApp()
    addMedicine('Vitamin D', '09:00, 21:00')
    fireEvent.click(dose())
    const strip = screen.getByRole('list', { name: 'Doses taken, last 7 days' })
    expect(strip.querySelectorAll('li')).toHaveLength(7)
    expect(screen.getByLabelText('Today: 1 of 1 doses taken')).toBeInTheDocument()
    expect(screen.getByText('100% of due doses taken')).toBeInTheDocument()
  })

  it('downloads a calendar file with the dose reminders', () => {
    renderApp()
    addMedicine('Vitamin D', '09:00, 21:00')
    fireEvent.click(screen.getByRole('button', { name: 'Add reminders to my calendar' }))
    expect(downloadBlob).toHaveBeenCalledTimes(1)
    const [blob, filename] = vi.mocked(downloadBlob).mock.calls[0]!
    expect(filename).toBe('medicine-reminders.ics')
    expect(blob.type).toBe('text/calendar;charset=utf-8')
    expect(screen.getByText(/add 2 daily reminders to your calendar/)).toBeInTheDocument()
  })

  describe('browser notifications', () => {
    const shown: string[] = []
    const requestPermission = vi.fn<() => Promise<NotificationPermission>>()

    class FakeNotification {
      static permission: NotificationPermission = 'default'
      static requestPermission = requestPermission
      onclick: (() => void) | null = null
      constructor(title: string) {
        shown.push(title)
      }
    }

    beforeEach(() => {
      shown.length = 0
      FakeNotification.permission = 'default'
      requestPermission.mockReset()
      vi.stubGlobal('Notification', FakeNotification)
    })

    it('only asks for permission when the button is clicked, then notifies once per due dose', async () => {
      requestPermission.mockImplementation(async () => {
        FakeNotification.permission = 'granted'
        return 'granted'
      })
      vi.setSystemTime(DAY1(8, 50))
      const { unmount } = renderApp()
      addMedicine()
      expect(requestPermission).not.toHaveBeenCalled()
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Notify me while this page is open' }))
      })
      expect(requestPermission).toHaveBeenCalledTimes(1)
      expect(shown).toEqual(['Medicine reminders are on'])
      expect(screen.getByRole('button', { name: 'Turn off notifications' })).toBeInTheDocument()

      travelTo(DAY1(9, 0))
      expect(shown).toEqual(['Medicine reminders are on', 'Time for Vitamin D'])
      travelTo(DAY1(9, 1))
      expect(shown).toHaveLength(2)

      // A reload doesn't repeat it.
      unmount()
      renderApp()
      travelTo(DAY1(9, 2))
      expect(shown).toHaveLength(2)
    })

    it('does not notify for a dose already taken', async () => {
      FakeNotification.permission = 'granted'
      vi.setSystemTime(DAY1(8, 50))
      renderApp()
      addMedicine()
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Notify me while this page is open' }))
      })
      expect(requestPermission).not.toHaveBeenCalled()
      fireEvent.click(dose())
      travelTo(DAY1(9, 0))
      expect(shown).toEqual(['Medicine reminders are on'])
    })

    it('stays off when permission is denied', async () => {
      requestPermission.mockResolvedValue('denied')
      vi.setSystemTime(DAY1(8, 50))
      renderApp()
      addMedicine()
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Notify me while this page is open' }))
      })
      expect(screen.getByText('Notifications are blocked')).toBeInTheDocument()
      travelTo(DAY1(9, 0))
      expect(shown).toEqual([])
      expect(useMedicineStore.getState().notifications).toBe(false)
    })
  })
})
