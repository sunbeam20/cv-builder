import { useEffect, useMemo, useState } from 'react'
import { Bell, BellOff, CalendarPlus, Check, PackagePlus, Pill, Plus, Trash2 } from 'lucide-react'
import { ToolHeader } from '../components/ui/ToolHeader'
import { toast, useToastStore } from '../lib/toast'
import { downloadBlob } from '../lib/helpers'
import { useNow } from '../lib/useToday'
import { snapshotMedicine, useMedicineStore } from './store'
import {
  REFILL_THRESHOLD,
  adherenceHistory,
  adherencePercent,
  buildIcs,
  dateKey,
  dayProgress,
  doseSummary,
  dueReminders,
  needsRefill,
  parseTimes,
  scheduledDoses,
  type AdherenceDay,
  type Medicine,
} from './model'

const inputClass =
  'rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500'
const ghostButton =
  'inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50'
const cardClass =
  'rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm'

const DEFAULT_REFILL = 30

type PermissionState = NotificationPermission | 'unsupported'

const notificationsSupported = (): boolean => typeof window !== 'undefined' && 'Notification' in window

const readPermission = (): PermissionState =>
  notificationsSupported() ? Notification.permission : 'unsupported'

/** Show a page notification; false when the browser refuses (e.g. Android Chrome needs a service worker). */
const showNotification = (title: string, body: string, tag?: string): boolean => {
  try {
    const notification = new Notification(title, { body, tag })
    notification.onclick = () => window.focus()
    return true
  } catch {
    return false
  }
}

const dayTone = (day: AdherenceDay): string => {
  if (day.due === 0) return 'bg-slate-100 dark:bg-slate-800'
  if (day.taken >= day.due) return 'bg-emerald-500'
  // Today can still be caught up, so a gap there reads as "in progress", not missed.
  if (day.taken > 0 || day.today) return 'bg-amber-400'
  return 'bg-rose-300 dark:bg-rose-800'
}

const dayDescription = (day: AdherenceDay): string => {
  const name = day.today ? 'Today' : day.label
  if (day.scheduled === 0) return `${name}: no doses scheduled`
  if (day.today && day.due === 0) return `${name}: no doses due yet`
  return `${name}: ${day.taken} of ${day.due} doses taken`
}

function AdherenceStrip({ history }: { history: AdherenceDay[] }) {
  const percent = adherencePercent(history)
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Last 7 days</span>
        <span>{percent === null ? 'No doses due yet' : `${percent}% of due doses taken`}</span>
      </div>
      <ul className="mt-1.5 grid grid-cols-7 gap-1.5" aria-label="Doses taken, last 7 days">
        {history.map((day) => (
          <li key={day.key} className="flex flex-col items-center gap-1" title={dayDescription(day)}>
            <span
              aria-label={dayDescription(day)}
              className={`h-6 w-full rounded ${dayTone(day)} ${
                day.today ? 'ring-2 ring-indigo-300 dark:ring-indigo-700 ring-offset-1 ring-offset-white dark:ring-offset-slate-900' : ''
              }`}
            />
            <span className="text-[10px] text-slate-400 dark:text-slate-500">{day.today ? 'Today' : day.label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function RemindersCard({ medicines }: { medicines: Medicine[] }) {
  const notifications = useMedicineStore((s) => s.notifications)
  const setNotifications = useMedicineStore((s) => s.setNotifications)
  const [permission, setPermission] = useState<PermissionState>(readPermission)
  const active = notifications && permission === 'granted'
  const doseCount = medicines.reduce((sum, medicine) => sum + medicine.times.length, 0)

  const exportCalendar = () => {
    downloadBlob(
      new Blob([buildIcs(medicines, new Date())], { type: 'text/calendar;charset=utf-8' }),
      'medicine-reminders.ics',
    )
    toast.success('Calendar file downloaded', {
      description: `Open medicine-reminders.ics to add ${doseCount} daily ${
        doseCount === 1 ? 'reminder' : 'reminders'
      } to your calendar.`,
    })
  }

  const enableNotifications = async () => {
    if (!notificationsSupported()) return
    let result: NotificationPermission = Notification.permission
    if (result === 'default') result = await Notification.requestPermission()
    setPermission(result)
    if (result !== 'granted') {
      toast.error('Notifications are blocked', {
        description: 'Allow notifications for this site in your browser settings, or use the calendar file.',
      })
      return
    }
    const shown = showNotification(
      'Medicine reminders are on',
      'You’ll be notified at each dose time while this page stays open.',
    )
    if (!shown) {
      toast.error('This browser can’t show notifications from a page', {
        description: 'Use “Add reminders to my calendar” instead.',
      })
      return
    }
    setNotifications(true)
    toast.success('Notifications on', { description: 'They only fire while this page is open in a tab.' })
  }

  return (
    <section className={cardClass} aria-labelledby="reminders-heading">
      <h2 id="reminders-heading" className="text-sm font-semibold text-slate-800 dark:text-slate-100">
        Reminders
      </h2>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex-1">
          <button
            type="button"
            onClick={exportCalendar}
            disabled={medicines.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CalendarPlus size={15} />
            Add reminders to my calendar
          </button>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            Downloads a calendar file with a daily repeating alarm for each dose time. Open it in Google, Apple or
            Outlook calendar and the alarms ring even when this page is closed. Download again after changing your
            medicines.
          </p>
        </div>
        {permission !== 'unsupported' ? (
          <div className="flex-1">
            {active ? (
              <button type="button" onClick={() => setNotifications(false)} className={ghostButton}>
                <BellOff size={14} />
                Turn off notifications
              </button>
            ) : (
              <button type="button" onClick={() => void enableNotifications()} className={ghostButton}>
                <Bell size={14} />
                Notify me while this page is open
              </button>
            )}
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {active
                ? 'On: you’ll get a browser notification at each dose time — only while this page is open in a tab.'
                : 'Browser notifications at each dose time. They only fire while this page is open in a tab.'}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  )
}

/** Fires one notification per due dose while the page is open and the user opted in. */
function useDoseNotifications(medicines: Medicine[], taken: Record<string, boolean>, nowMs: number) {
  const enabled = useMedicineStore((s) => s.notifications)
  const notified = useMedicineStore((s) => s.notified)
  const markNotified = useMedicineStore((s) => s.markNotified)
  useEffect(() => {
    if (!enabled || readPermission() !== 'granted') return
    const now = new Date(nowMs)
    const due = dueReminders(medicines, taken, notified, now)
    if (due.length === 0) return
    for (const dose of due) {
      showNotification(`Time for ${dose.medicine.name}`, `${doseSummary(dose.medicine)} · ${dose.time}`, dose.key)
    }
    markNotified(
      due.map((dose) => dose.key),
      dateKey(now),
    )
  }, [enabled, medicines, taken, notified, nowMs, markNotified])
}

function MedicineCard({
  medicine,
  taken,
  now,
  onToggle,
}: {
  medicine: Medicine
  taken: Record<string, boolean>
  now: Date
  onToggle: (medicine: Medicine, time: string) => void
}) {
  const removeMedicine = useMedicineStore((s) => s.removeMedicine)
  const restoreMedicine = useMedicineStore((s) => s.restoreMedicine)
  const refill = useMedicineStore((s) => s.refill)
  const [refillOpen, setRefillOpen] = useState(false)
  const [refillAmount, setRefillAmount] = useState(String(DEFAULT_REFILL))
  const doses = scheduledDoses(medicine, taken, now)
  const refillCount = Number(refillAmount)
  const refillValid = Number.isInteger(refillCount) && refillCount > 0

  const onDelete = () => {
    const snapshot = snapshotMedicine(useMedicineStore.getState(), medicine.id)
    if (!snapshot) return
    removeMedicine(medicine.id)
    const id = useToastStore.getState().push({
      message: `Deleted ${medicine.name}`,
      description: 'Its dose history went with it. You can undo this for a few seconds.',
      variant: 'info',
      duration: 6000,
      actions: [
        {
          label: 'Undo',
          primary: true,
          onClick: () => {
            restoreMedicine(snapshot)
            useToastStore.getState().dismiss(id)
          },
        },
      ],
    })
  }

  const onRefill = () => {
    if (!refillValid) {
      toast.error('Enter how many doses you added')
      return
    }
    refill(medicine.id, refillCount)
    setRefillOpen(false)
    setRefillAmount(String(DEFAULT_REFILL))
    toast.success(`${medicine.name} refilled`, {
      description: `${medicine.remaining + refillCount} doses left.`,
    })
  }

  return (
    <div className={cardClass}>
      <div className="flex items-center gap-2">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-rose-50 dark:bg-rose-950 text-rose-500">
          <Pill size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{medicine.name}</h3>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            {medicine.dosage || 'As directed'} · {medicine.remaining} doses left
          </p>
        </div>
        {needsRefill(medicine) ? (
          <span className="rounded-full bg-amber-50 dark:bg-amber-950 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
            Refill soon
          </span>
        ) : null}
        <button
          type="button"
          aria-label={`Refill ${medicine.name}`}
          aria-expanded={refillOpen}
          title="Record a refill"
          onClick={() => setRefillOpen((open) => !open)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-indigo-600 dark:hover:text-indigo-400"
        >
          <PackagePlus size={14} />
        </button>
        <button
          type="button"
          aria-label={`Delete ${medicine.name}`}
          onClick={onDelete}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:border-red-300 hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-600 dark:hover:text-red-400"
        >
          <Trash2 size={14} />
        </button>
      </div>

      {refillOpen ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 dark:bg-slate-800 p-2">
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            Doses added
            <input
              aria-label={`Doses added to ${medicine.name}`}
              type="number"
              min={1}
              value={refillAmount}
              onChange={(e) => setRefillAmount(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onRefill()
              }}
              className={`${inputClass} w-20 py-1`}
            />
          </label>
          <button
            type="button"
            onClick={onRefill}
            disabled={!refillValid}
            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PackagePlus size={13} />
            {refillValid ? `Refilled +${refillCount}` : 'Refilled'}
          </button>
          <button type="button" onClick={() => setRefillOpen(false)} className={ghostButton}>
            Cancel
          </button>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        {doses.map((dose) => (
          <button
            key={dose.key}
            type="button"
            aria-pressed={dose.taken}
            aria-label={`${medicine.name} ${dose.time}${dose.taken ? ' taken' : dose.overdue ? ' overdue' : ''}`}
            onClick={() => onToggle(medicine, dose.time)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              dose.taken
                ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400'
                : dose.overdue
                  ? 'border-amber-300 bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {dose.taken ? <Check size={13} /> : <span className="font-mono">{dose.time}</span>}
            {dose.taken ? <span className="font-mono">{dose.time}</span> : null}
          </button>
        ))}
      </div>
      {medicine.remaining <= REFILL_THRESHOLD ? (
        <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-400">
          Only {medicine.remaining} doses left — time to refill. Tap the refill button once you’ve topped up.
        </p>
      ) : null}
    </div>
  )
}

export function MedicineApp() {
  const medicines = useMedicineStore((s) => s.medicines)
  const taken = useMedicineStore((s) => s.taken)
  const addMedicine = useMedicineStore((s) => s.addMedicine)
  const toggleDose = useMedicineStore((s) => s.toggleDose)

  const [name, setName] = useState('')
  const [dosage, setDosage] = useState('')
  const [times, setTimes] = useState('09:00, 21:00')
  const [remaining, setRemaining] = useState(30)

  // "Now" for rendering: ticks every 30s and on tab focus, and never lags the last tap,
  // so a page left open overnight shows today's checklist and overdue doses.
  const tickNow = useNow()
  const [lastActionAt, setLastActionAt] = useState(0)
  const nowMs = Math.max(tickNow, lastActionAt)
  const now = useMemo(() => new Date(nowMs), [nowMs])
  const progress = useMemo(() => dayProgress(medicines, taken, now), [medicines, taken, now])
  const history = useMemo(() => adherenceHistory(medicines, taken, now), [medicines, taken, now])
  useDoseNotifications(medicines, taken, nowMs)

  const onToggle = (medicine: Medicine, time: string) => {
    const at = new Date()
    setLastActionAt(at.getTime())
    toggleDose(medicine.id, dateKey(at), time)
  }

  const submit = () => {
    const parsed = parseTimes(times)
    if (!name.trim()) {
      toast.error('Enter a medicine name')
      return
    }
    if (parsed.length === 0) {
      toast.error('Add at least one dose time (HH:MM)')
      return
    }
    addMedicine({ name, dosage, times: parsed, remaining })
    setName('')
    setDosage('')
    toast.success('Medicine added')
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-800">
      <ToolHeader
        icon={Pill}
        title="Medicine Reminder"
        subtitle="Check off doses, track refills, and add dose alarms to your calendar."
      />

      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
        <section className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Medicine
            <input
              aria-label="Medicine name"
              className={`${inputClass} w-44`}
              value={name}
              placeholder="Vitamin D"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Dosage
            <input
              aria-label="Dosage"
              className={`${inputClass} w-28`}
              value={dosage}
              placeholder="1 tablet"
              onChange={(e) => setDosage(e.target.value)}
            />
          </label>
          <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Times
            <input
              aria-label="Dose times"
              className={inputClass}
              value={times}
              placeholder="09:00, 21:00"
              onChange={(e) => setTimes(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Doses left
            <input
              aria-label="Doses left"
              type="number"
              min={0}
              className={`${inputClass} w-24`}
              value={remaining}
              onChange={(e) => setRemaining(Number(e.target.value))}
            />
          </label>
          <button
            type="button"
            onClick={submit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <Plus size={15} />
            Add
          </button>
        </section>

        {medicines.length > 0 ? (
          <>
            <section className={cardClass}>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Today’s doses</span>
                <span>
                  {progress.taken}/{progress.total} taken
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${progress.percent}%` }} />
              </div>
              <AdherenceStrip history={history} />
            </section>
            <RemindersCard medicines={medicines} />
          </>
        ) : null}

        <section className="flex flex-col gap-3">
          {medicines.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-400 dark:text-slate-500">
              No medicines yet. Add one above to build today’s checklist.
            </p>
          ) : (
            medicines.map((medicine) => (
              <MedicineCard key={medicine.id} medicine={medicine} taken={taken} now={now} onToggle={onToggle} />
            ))
          )}
        </section>
      </main>
    </div>
  )
}

export default MedicineApp
