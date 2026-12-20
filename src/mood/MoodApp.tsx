import { useMemo, useRef, useState } from 'react'
import { Pencil, Smile, Trash2 } from 'lucide-react'
import { ToolHeader } from '../components/ui/ToolHeader'
import { toast, useToastStore } from '../lib/toast'
import { localDateKey, useToday } from '../lib/useToday'
import { useMoodStore } from './store'
import {
  MOODS,
  MOOD_TAGS,
  formFromEntry,
  formToFields,
  moodMeta,
  sortByDateDesc,
  summarise,
  trend,
  type MoodEntry,
  type MoodForm,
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

export function MoodApp() {
  const entries = useMoodStore((s) => s.entries)
  const addEntry = useMoodStore((s) => s.addEntry)
  const updateEntry = useMoodStore((s) => s.updateEntry)
  const removeEntry = useMoodStore((s) => s.removeEntry)
  const restoreEntry = useMoodStore((s) => s.restoreEntry)

  const today = useToday()
  // null = follow today (rolls over at midnight); a string = a day the user picked.
  const [pickedDate, setPickedDate] = useState<string | null>(null)
  const date = pickedDate ?? today
  const existing = entries.find((entry) => entry.date === date)
  const existingId = existing?.id ?? null

  const [form, setForm] = useState<MoodForm>(() => formFromEntry(existing))
  const [loadedId, setLoadedId] = useState<string | null>(existingId)
  // When the chosen day already has an entry, load it for editing; when leaving
  // an entry for an empty day, start blank. A new-entry draft survives date changes.
  if (loadedId !== existingId) {
    setLoadedId(existingId)
    setForm(formFromEntry(existing))
  }

  const formRef = useRef<HTMLElement>(null)
  const sorted = useMemo(() => sortByDateDesc(entries), [entries])
  const summary = useMemo(() => summarise(entries, today), [entries, today])
  const series = useMemo(() => trend(entries, 14), [entries])

  const patchForm = (patch: Partial<MoodForm>) => setForm((prev) => ({ ...prev, ...patch }))

  const toggleTag = (tag: string) =>
    setForm((prev) => ({
      ...prev,
      tags: prev.tags.includes(tag) ? prev.tags.filter((t) => t !== tag) : [...prev.tags, tag],
    }))

  const pickDate = (value: string) => setPickedDate(value === localDateKey() ? null : value)

  const submit = () => {
    if (existing) {
      updateEntry(existing.id, formToFields(form))
      toast.success('Journal updated')
      return
    }
    const target = pickedDate ?? localDateKey()
    if (!target) {
      toast.error('Pick a date first')
      return
    }
    if (!addEntry({ date: target, ...formToFields(form) })) {
      toast.error('You already journaled that day')
      return
    }
    toast.success('Journal saved')
  }

  const editEntry = (entry: MoodEntry) => {
    setPickedDate(entry.date)
    setLoadedId(entry.id)
    setForm(formFromEntry(entry))
    formRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }

  const deleteEntry = (entry: MoodEntry) => {
    removeEntry(entry.id)
    offerUndo(`Deleted the entry for ${entry.date}`, () => {
      if (!restoreEntry(entry)) toast.error('That day has a newer entry, so the old one was not restored')
    })
  }

  const editingLabel = existing
    ? date === today
      ? 'Editing today’s entry'
      : `Editing the entry for ${date}`
    : null

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-800">
      <ToolHeader
        icon={Smile}
        title="Mood & Gratitude Journal"
        subtitle="A private space to log mood and what you’re grateful for."
      />

      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
        <section
          ref={formRef}
          aria-label="Journal entry"
          className="flex scroll-mt-20 flex-col gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm"
        >
          <p role="status" className="flex flex-wrap items-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 empty:hidden">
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
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              Date
              <input aria-label="Date" type="date" className={inputClass} value={date} onChange={(e) => pickDate(e.target.value)} />
            </label>
            <div className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              Mood
              <div className="flex gap-1" role="radiogroup" aria-label="Mood">
                {MOODS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={form.mood === option.value}
                    aria-label={option.label}
                    onClick={() => patchForm({ mood: option.value })}
                    className={`grid h-10 w-10 place-items-center rounded-lg border text-xl transition ${
                      form.mood === option.value
                        ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {option.emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {MOOD_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                aria-pressed={form.tags.includes(tag)}
                onClick={() => toggleTag(tag)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  form.tags.includes(tag)
                    ? 'border-indigo-300 bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Grateful for…
            <textarea
              aria-label="Grateful for"
              rows={2}
              placeholder="One thing per line"
              className={`${inputClass} resize-y`}
              value={form.gratitude}
              onChange={(e) => patchForm({ gratitude: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Notes
            <textarea
              aria-label="Notes"
              rows={2}
              className={`${inputClass} resize-y`}
              value={form.note}
              onChange={(e) => patchForm({ note: e.target.value })}
            />
          </label>
          <button
            type="button"
            onClick={submit}
            className="self-start rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            {existing ? 'Update entry' : 'Save entry'}
          </button>
        </section>

        {summary ? (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Entries', value: String(summary.count) },
              { label: 'Avg mood', value: summary.average.toFixed(1) },
              { label: 'Journal streak', value: `${summary.streak}d` },
              { label: 'Top tag', value: summary.topTags[0]?.tag ?? '—' },
            ].map((card) => (
              <div key={card.label} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-sm">
                <p className="text-lg font-bold text-slate-800 dark:text-slate-100">{card.value}</p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500">{card.label}</p>
              </div>
            ))}
          </section>
        ) : null}

        {series.length > 1 ? (
          <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
            <h2 className="mb-3 text-xs font-medium text-slate-400 dark:text-slate-500">Mood trend</h2>
            <div className="flex items-end gap-1" style={{ height: 90 }}>
              {series.map((entry) => (
                <div
                  key={entry.id}
                  className="flex-1 rounded-t bg-indigo-400"
                  style={{ height: `${(entry.mood / 5) * 80}px` }}
                  title={`${entry.date}: ${moodMeta(entry.mood).label}`}
                />
              ))}
            </div>
          </section>
        ) : null}

        <section className="flex flex-col gap-2">
          {sorted.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-400 dark:text-slate-500">
              Nothing journaled yet. Log how today felt above.
            </p>
          ) : (
            sorted.map((entry) => (
              <div key={entry.id} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-sm">
                <div className="flex items-center gap-2">
                  <span className="text-xl" aria-hidden="true">
                    {moodMeta(entry.mood).emoji}
                  </span>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{entry.date}</span>
                  <span className="text-xs text-slate-400 dark:text-slate-500">{moodMeta(entry.mood).label}</span>
                  {entry.tags.map((tag) => (
                    <span key={tag} className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                      {tag}
                    </span>
                  ))}
                  <button
                    type="button"
                    aria-label={`Edit ${entry.date}`}
                    title="Edit"
                    onClick={() => editEntry(entry)}
                    className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${entry.date}`}
                    title="Delete"
                    onClick={() => deleteEntry(entry)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:border-red-300 hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                {entry.gratitude.length > 0 ? (
                  <ul className="mt-2 list-inside list-disc text-xs text-slate-500 dark:text-slate-400">
                    {entry.gratitude.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                ) : null}
                {entry.note ? <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{entry.note}</p> : null}
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  )
}

export default MoodApp
