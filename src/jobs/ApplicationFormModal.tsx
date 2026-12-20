import { useCallback, useEffect, useRef, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import type { Application, ApplicationStatus } from '../types'
import { APPLICATION_STATUSES, STATUS_LABELS, emptyApplication } from '../lib/applications'
import { uid } from '../lib/helpers'
import { useModalDismiss } from '../lib/useModalDismiss'
import { priorityLabel, withAppliedDate } from './model'
import { Stars } from './ApplicationCard'

const inputClass =
  'w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500'

function Field({
  label,
  children,
  className,
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <label className={`flex flex-col gap-1 ${className ?? ''}`}>
      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</span>
      {children}
    </label>
  )
}

function Timeline({
  app,
  onAddNote,
}: {
  app: Application
  onAddNote?: (text: string) => void
}) {
  const [note, setNote] = useState('')
  const events = [...app.history].sort((a, b) => a.at.localeCompare(b.at))
  const add = () => {
    const trimmed = note.trim()
    if (!trimmed) return
    onAddNote?.(trimmed)
    setNote('')
  }
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Timeline</p>
      {events.length === 0 ? (
        <p className="text-[11px] text-slate-400 dark:text-slate-500">No activity recorded yet.</p>
      ) : (
        <ol className="flex flex-col gap-1.5">
          {events.map((event) => (
            <li key={event.id} className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
              <span className="font-medium text-slate-700 dark:text-slate-200">{STATUS_LABELS[event.status]}</span>
              <span className="text-slate-400 dark:text-slate-500">
                {new Date(event.at).toLocaleString(undefined, {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              {event.note ? <span className="text-slate-400 dark:text-slate-500">· {event.note}</span> : null}
            </li>
          ))}
        </ol>
      )}

      {onAddNote ? (
        <div className="mt-2.5 flex items-center gap-2">
          <input
            className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500"
            aria-label="Log a note"
            placeholder="Log a note (call, email, update…)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              }
            }}
          />
          <button
            type="button"
            onClick={add}
            disabled={note.trim() === ''}
            className="shrink-0 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Add
          </button>
        </div>
      ) : null}
    </div>
  )
}

export interface ApplicationFormModalProps {
  open: boolean
  initial: Application | null
  onClose: () => void
  onSave: (app: Application) => void
  onAddNote?: (text: string) => void
}

export function ApplicationFormModal({
  open,
  initial,
  onClose,
  onSave,
  onAddNote,
}: ApplicationFormModalProps) {
  // The parent remounts this component (via `key`) each time it opens, so the
  // lazy initialisers only ever run once per open session.
  const [original] = useState<Application>(() => initial ?? emptyApplication())
  const [draft, setDraft] = useState<Application>(original)
  const [tagsText, setTagsText] = useState(() => original.tags.join(', '))
  const [confirmingDiscard, setConfirmingDiscard] = useState(false)
  const keepEditingRef = useRef<HTMLButtonElement>(null)

  // Timeline notes are saved straight away, so history is not an unsaved change.
  const dirty =
    tagsText !== original.tags.join(', ') ||
    (Object.keys(original) as (keyof Application)[]).some(
      (key) => key !== 'history' && key !== 'tags' && original[key] !== draft[key],
    )

  // Read the latest values from stable callbacks: useModalDismiss refocuses the
  // dialog whenever its callback changes, which would steal focus while typing.
  const latest = useRef({ dirty, confirmingDiscard, onClose })
  useEffect(() => {
    latest.current = { dirty, confirmingDiscard, onClose }
  })
  const requestClose = useCallback(() => {
    if (latest.current.dirty) setConfirmingDiscard(true)
    else latest.current.onClose()
  }, [])
  const onEscape = useCallback(() => {
    if (latest.current.confirmingDiscard) setConfirmingDiscard(false)
    else requestClose()
  }, [requestClose])
  const dialogRef = useModalDismiss(open, onEscape)

  useEffect(() => {
    if (confirmingDiscard) keepEditingRef.current?.focus()
  }, [confirmingDiscard])

  if (!open) return null

  const set = <K extends keyof Application>(field: K, value: Application[K]) =>
    setDraft((current) => ({ ...current, [field]: value }))

  const logNote = (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    const at = new Date().toISOString()
    setDraft((current) => ({
      ...current,
      history: [...current.history, { id: uid(), status: current.status, at, note: trimmed }],
    }))
    onAddNote?.(trimmed)
  }

  const canSave = draft.company.trim() !== '' || draft.role.trim() !== ''
  const save = () => {
    if (!canSave) return
    const tags = tagsText
      .split(/[;,]/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .filter((tag, index, all) => all.indexOf(tag) === index)
    const next: Application = { ...draft, tags }
    if (!initial) {
      const stamp = new Date().toISOString()
      next.history = [{ id: uid(), status: draft.status, at: stamp }]
    }
    onSave(next)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={initial ? 'Edit application' : 'Add application'}
      onClick={requestClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 p-5 shadow-xl outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <ClipboardList size={16} />
          </span>
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {initial ? 'Edit application' : 'Add application'}
          </h2>
        </div>

        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Company">
              <input
                className={inputClass}
                aria-label="Company"
                placeholder="Acme Inc."
                value={draft.company}
                onChange={(e) => set('company', e.target.value)}
              />
            </Field>
            <Field label="Role">
              <input
                className={inputClass}
                aria-label="Role"
                placeholder="Frontend Engineer"
                value={draft.role}
                onChange={(e) => set('role', e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Status">
              <select
                className={inputClass}
                aria-label="Status"
                value={draft.status}
                onChange={(e) => {
                  const status = e.target.value as ApplicationStatus
                  // Same rule as saving: only a job opened in the wishlist gets today's date.
                  setDraft((current) => withAppliedDate({ ...current, status }, original.status))
                }}
              >
                {APPLICATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`Priority${draft.priority ? ` · ${priorityLabel(draft.priority)}` : ''}`}>
              <div className="flex h-[38px] items-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 px-2.5">
                <Stars value={draft.priority} onChange={(p) => set('priority', p)} size={18} />
                <button
                  type="button"
                  onClick={() => set('priority', 0)}
                  className="ml-auto text-[11px] text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300"
                >
                  Clear
                </button>
              </div>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Location">
              <input
                className={inputClass}
                aria-label="Location"
                placeholder="Remote / London"
                value={draft.location}
                onChange={(e) => set('location', e.target.value)}
              />
            </Field>
            <Field label="Salary">
              <input
                className={inputClass}
                aria-label="Salary"
                placeholder="£60k–£75k"
                value={draft.salary}
                onChange={(e) => set('salary', e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Source">
              <input
                className={inputClass}
                aria-label="Source"
                placeholder="LinkedIn, Referral…"
                value={draft.source}
                onChange={(e) => set('source', e.target.value)}
              />
            </Field>
            <Field label="Resume version">
              <input
                className={inputClass}
                aria-label="Resume version"
                placeholder="Frontend v2"
                value={draft.resumeVersion}
                onChange={(e) => set('resumeVersion', e.target.value)}
              />
            </Field>
          </div>

          <Field label="Job posting URL">
            <input
              className={inputClass}
              aria-label="Link"
              placeholder="https://…"
              value={draft.url}
              onChange={(e) => set('url', e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Date applied">
              <input
                className={inputClass}
                aria-label="Date"
                type="date"
                value={draft.date}
                onChange={(e) => set('date', e.target.value)}
              />
            </Field>
            <Field label="Follow-up date">
              <input
                className={inputClass}
                aria-label="Follow-up date"
                type="date"
                value={draft.followUpDate}
                onChange={(e) => set('followUpDate', e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Contact name">
              <input
                className={inputClass}
                aria-label="Contact name"
                value={draft.contactName}
                onChange={(e) => set('contactName', e.target.value)}
              />
            </Field>
            <Field label="Contact email">
              <input
                className={inputClass}
                aria-label="Contact email"
                type="email"
                value={draft.contactEmail}
                onChange={(e) => set('contactEmail', e.target.value)}
              />
            </Field>
          </div>

          <Field label="Tags (comma separated)">
            <input
              className={inputClass}
              aria-label="Tags"
              placeholder="remote, senior, dream-job"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
            />
          </Field>

          <Field label="Notes">
            <textarea
              className={`${inputClass} resize-y`}
              aria-label="Notes"
              rows={3}
              placeholder="Interview notes, contacts, next steps…"
              value={draft.notes}
              onChange={(e) => set('notes', e.target.value)}
            />
          </Field>

          <Field label="Job description">
            <textarea
              className={`${inputClass} resize-y`}
              aria-label="Job description"
              rows={3}
              placeholder="Paste the posting text to keep it handy…"
              value={draft.description}
              onChange={(e) => set('description', e.target.value)}
            />
          </Field>

          {initial ? <Timeline app={draft} onAddNote={logNote} /> : null}
        </div>

        {confirmingDiscard ? (
          <div
            role="alert"
            className="mt-5 flex flex-wrap items-center justify-end gap-2 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950 px-3 py-2.5"
          >
            <p className="mr-auto text-xs text-amber-800 dark:text-amber-200">
              <span className="font-semibold">Discard changes?</span> Your edits to this application haven’t been saved.
            </p>
            <button
              ref={keepEditingRef}
              type="button"
              onClick={() => setConfirmingDiscard(false)}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Keep editing
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md bg-rose-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-rose-700"
            >
              Discard
            </button>
          </div>
        ) : (
          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={requestClose}
              className="rounded-md border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!canSave}
              className="rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {initial ? 'Save changes' : 'Add application'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default ApplicationFormModal
