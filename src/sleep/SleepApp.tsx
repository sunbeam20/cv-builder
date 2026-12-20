import { useMemo, useRef, useState } from 'react'
import { Moon, Pencil, Plus, Trash2 } from 'lucide-react'
import { ToolHeader } from '../components/ui/ToolHeader'
import { toast, useToastStore } from '../lib/toast'
import { localDateKey, useToday } from '../lib/useToday'
import { useSleepStore } from './store'
import {
  QUALITY_LABELS,
  durationMinutes,
  formFromEntry,
  formatClock,
  formatDuration,
  isValidTime,
  sortByDateDesc,
  summarise,
  type SleepEntry,
  type SleepForm,
} from './model'

const inputClass =
  'rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500'

const offerUndo = (message: string, undo: () => void) => {
  const id = useToastStore.getState().push({
    message,
    description: 'You can undo this for a few seconds.',
    variant: 'info',
    duration: 6000,
    actions: [
      {
        label: 'Undo',
        primary: true,
        onClick: () => {
          toast.dismiss(id)
          undo()
        },
      },
    ],
  })
}

export function SleepApp() {
  const entries = useSleepStore((s) => s.entries)
  const addEntry = useSleepStore((s) => s.addEntry)
  const updateEntry = useSleepStore((s) => s.updateEntry)
  const removeEntry = useSleepStore((s) => s.removeEntry)
  const restoreEntry = useSleepStore((s) => s.restoreEntry)

  const today = useToday()
  // null = follow today (rolls over at midnight); a string = a day the user picked.
  const [pickedDate, setPickedDate] = useState<string | null>(null)
  const date = pickedDate ?? today
  const existing = entries.find((entry) => entry.date === date)
  const existingId = existing?.id ?? null

  const [form, setForm] = useState<SleepForm>(() => formFromEntry(existing))
  const [loadedId, setLoadedId] = useState<string | null>(existingId)
  // A date that already has an entry loads it for editing; leaving it starts blank.
  if (loadedId !== existingId) {
    setLoadedId(existingId)
    setForm(formFromEntry(existing))
  }

  const formRef = useRef<HTMLElement>(null)
  const sorted = useMemo(() => sortByDateDesc(entries), [entries])
  const summary = useMemo(() => summarise(entries), [entries])
  const recent = useMemo(() => sorted.slice(0, 7), [sorted])
  const maxDuration = Math.max(1, ...recent.map((entry) => durationMinutes(entry.bed, entry.wake)))

  const patchForm = (patch: Partial<SleepForm>) => setForm((prev) => ({ ...prev, ...patch }))

  const pickDate = (value: string) => setPickedDate(value === localDateKey() ? null : value)

  const submit = () => {
    if (!isValidTime(form.bed) || !isValidTime(form.wake)) {
      toast.error('Enter times as HH:MM')
      return
    }
    if (existing) {
      updateEntry(existing.id, form)
      toast.success('Sleep entry updated')
      return
    }
    const target = pickedDate ?? localDateKey()
    if (!target) {
      toast.error('Pick a date first')
      return
    }
    if (!addEntry({ date: target, ...form })) {
      toast.error('A sleep entry already exists for that date')
      return
    }
    toast.success('Sleep logged')
  }

  const editEntry = (entry: SleepEntry) => {
    setPickedDate(entry.date)
    setLoadedId(entry.id)
    setForm(formFromEntry(entry))
    formRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }

  const deleteEntry = (entry: SleepEntry) => {
    removeEntry(entry.id)
    offerUndo(`Deleted sleep for ${entry.date}`, () => {
      if (!restoreEntry(entry)) toast.error('That date has a newer entry, so the old one was not restored')
    })
  }

  const editingLabel = existing
    ? date === today
      ? 'Editing today’s entry'
      : `Editing the entry for ${date}`
    : null

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-800">
      <ToolHeader icon={Moon} title="Sleep Tracker" subtitle="Log your sleep and spot your best rest patterns." />

      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
        <section
          ref={formRef}
          aria-label="Sleep entry"
          className="flex scroll-mt-20 flex-wrap items-end gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm"
        >
          <p role="status" className="flex basis-full flex-wrap items-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 empty:hidden">
            {editingLabel}
            {pickedDate !== null && pickedDate !== today ? (
              <button
                type="button"
                onClick={() => setPickedDate(null)}
                className="rounded px-1 text-slate-500 dark:text-slate-400 underline hover:text-slate-700 dark:hover:text-slate-200"
              >
                Back to today
              </button>
            ) : null}
          </p>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Date
            <input aria-label="Date" type="date" className={inputClass} value={date} onChange={(e) => pickDate(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Bed time
            <input aria-label="Bed time" type="time" className={inputClass} value={form.bed} onChange={(e) => patchForm({ bed: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Wake time
            <input aria-label="Wake time" type="time" className={inputClass} value={form.wake} onChange={(e) => patchForm({ wake: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Quality
            <select
              aria-label="Quality"
              className={inputClass}
              value={form.quality}
              onChange={(e) => patchForm({ quality: Number(e.target.value) })}
            >
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value} · {QUALITY_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-[10rem] flex-1 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Note
            <input
              aria-label="Note"
              className={inputClass}
              value={form.note}
              placeholder="Woke up once"
              onChange={(e) => patchForm({ note: e.target.value })}
            />
          </label>
          <button
            type="button"
            onClick={submit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            {existing ? <Pencil size={15} /> : <Plus size={15} />}
            {existing ? 'Update entry' : 'Log sleep'}
          </button>
        </section>

        {summary ? (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Avg sleep', value: formatDuration(summary.averageMinutes) },
              { label: 'Avg quality', value: `${summary.averageQuality}/5` },
              { label: 'Avg bedtime', value: formatClock(summary.averageBedtime) },
              { label: 'Avg wake', value: formatClock(summary.averageWake) },
            ].map((card) => (
              <div key={card.label} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-sm">
                <p className="text-lg font-bold text-slate-800 dark:text-slate-100">{card.value}</p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500">{card.label}</p>
              </div>
            ))}
          </section>
        ) : null}

        {recent.length > 0 ? (
          <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
            <h2 className="mb-3 text-xs font-medium text-slate-400 dark:text-slate-500">Last {recent.length} nights</h2>
            <div className="flex items-end gap-2" style={{ height: 120 }}>
              {[...recent].reverse().map((entry) => {
                const minutes = durationMinutes(entry.bed, entry.wake)
                return (
                  <div key={entry.id} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">{formatDuration(minutes)}</span>
                    <div
                      className="w-full rounded-t-md bg-indigo-500"
                      style={{ height: `${Math.round((minutes / maxDuration) * 80)}px` }}
                      title={`${entry.date}: ${formatDuration(minutes)}`}
                    />
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">{entry.date.slice(5)}</span>
                  </div>
                )
              })}
            </div>
          </section>
        ) : null}

        <section className="flex flex-col gap-2">
          {sorted.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-400 dark:text-slate-500">
              No sleep logged yet. Add your first night above.
            </p>
          ) : (
            sorted.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-sm"
              >
                <span className="w-24 shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">{entry.date}</span>
                <span className="text-sm text-slate-700 dark:text-slate-200">
                  {entry.bed} → {entry.wake}
                </span>
                <span className="rounded-full bg-indigo-50 dark:bg-indigo-950 px-2 py-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  {formatDuration(durationMinutes(entry.bed, entry.wake))}
                </span>
                <span className="text-xs text-slate-400 dark:text-slate-500">Q{entry.quality}</span>
                {entry.note ? <span className="truncate text-xs text-slate-400 dark:text-slate-500">{entry.note}</span> : null}
                <button
                  type="button"
                  aria-label={`Edit ${entry.date}`}
                  title="Edit"
                  onClick={() => editEntry(entry)}
                  className="ml-auto inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${entry.date}`}
                  title="Delete"
                  onClick={() => deleteEntry(entry)}
                  className="inline-flex shrink-0 h-7 w-7 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:border-red-300 hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-600 dark:hover:text-red-400"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  )
}

export default SleepApp
