import { useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  Briefcase,
  Download,
  FileDown,
  Flag,
  GitCommitHorizontal,
  GraduationCap,
  ListOrdered,
  LoaderCircle,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  UserRound,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ToolHeader } from '../components/ui/ToolHeader'
import { Field, IconButton, TextInput } from '../components/ui/inputs'
import { downloadBlob } from '../lib/helpers'
import { toast } from '../lib/toast'
import { openTool } from '../home/navigation'
import { useResumeStore } from '../store/resumeStore'
import { useTimelineStore } from './store'
import { Poster } from './Poster'
import { POSTER_BASENAME, serializePoster, svgBlob, svgToPng } from './exportPoster'
import {
  KIND_LABELS,
  POSTER_SIZES,
  POSTER_THEMES,
  SAMPLE_HEADLINE,
  SAMPLE_NAME,
  currentYearMonth,
  findSize,
  findTheme,
  formatEntryRange,
  importFromResume,
  isYearMonth,
  layoutTimeline,
  parseLooseDate,
  resumeHasTimelineData,
  sampleEntries,
  type EntryKind,
  type TimelineEntry,
  type YearMonth,
} from './model'

const fieldBase =
  'w-full min-w-0 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-900 disabled:cursor-not-allowed disabled:opacity-50 dark:[color-scheme:dark]'

const inputClass = `${fieldBase} px-2.5 py-1.5 text-sm`

/** Smaller text so native month pickers show "September 2021" in a half-width column. */
const monthClass = `${fieldBase} h-[34px] px-2 text-xs`

const primaryButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 dark:bg-indigo-500 px-3 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 dark:hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50'

const secondaryButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 transition hover:bg-slate-50 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50'

const KIND_COLOR: Record<EntryKind, string> = {
  work: 'text-indigo-500 dark:text-indigo-400',
  study: 'text-sky-500 dark:text-sky-400',
  milestone: 'text-amber-500 dark:text-amber-400',
}

const KIND_ICON: Record<EntryKind, LucideIcon> = {
  work: Briefcase,
  study: GraduationCap,
  milestone: Flag,
}

const TITLE_PLACEHOLDER: Record<EntryKind, string> = {
  work: 'Role, e.g. Product Designer',
  study: 'Degree or course',
  milestone: 'What happened',
}

const ORG_PLACEHOLDER: Record<EntryKind, string> = {
  work: 'Company',
  study: 'School',
  milestone: 'Optional',
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

function Card({
  title,
  icon: Icon,
  action,
  children,
}: {
  title: ReactNode
  icon: LucideIcon
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
          <Icon size={16} className="text-indigo-600 dark:text-indigo-400" />
          {title}
        </h2>
        {action}
      </div>
      <div className="mt-3 flex flex-col gap-3">{children}</div>
    </section>
  )
}

function SmallLabel({ children }: { children: ReactNode }) {
  return <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{children}</span>
}

/**
 * Month picker that keeps a local draft, so half-typed values (or text typed
 * where the browser has no month picker) only reach the store once readable.
 */
function MonthField({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string
  value: string
  disabled?: boolean
  onCommit: (value: YearMonth) => void
}) {
  const [draft, setDraft] = useState(value)
  const [synced, setSynced] = useState(value)
  if (value !== synced) {
    setSynced(value)
    setDraft(value)
  }

  return (
    <label className="flex min-w-0 flex-col gap-1">
      <SmallLabel>{label}</SmallLabel>
      <input
        type="month"
        className={monthClass}
        value={draft}
        disabled={disabled}
        placeholder="YYYY-MM"
        onChange={(event) => {
          const next = event.target.value
          setDraft(next)
          if (isYearMonth(next)) onCommit(next)
        }}
        onBlur={() => {
          const parsed = parseLooseDate(draft)
          if (parsed) {
            if (parsed !== value) onCommit(parsed)
            setDraft(parsed)
          } else {
            setDraft(value)
          }
        }}
      />
    </label>
  )
}

function EntryEditor({
  entry,
  autoFocus,
  onChange,
  onRemove,
}: {
  entry: TimelineEntry
  autoFocus: boolean
  onChange: (patch: Partial<Omit<TimelineEntry, 'id'>>) => void
  onRemove: () => void
}) {
  const KindIcon = KIND_ICON[entry.kind]
  const isMilestone = entry.kind === 'milestone'
  const ongoing = !isMilestone && entry.end === ''
  const range = formatEntryRange(entry)
  const endBeforeStart = isYearMonth(entry.start) && isYearMonth(entry.end) && entry.end < entry.start

  const setOngoing = (checked: boolean) => {
    if (checked) {
      onChange({ end: '' })
      return
    }
    const now = currentYearMonth()
    onChange({ end: isYearMonth(entry.start) && entry.start > now ? entry.start : now })
  }

  return (
    <li className="flex flex-col gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3">
      <div className="flex items-center gap-2">
        <KindIcon size={15} className={`shrink-0 ${KIND_COLOR[entry.kind]}`} aria-hidden="true" />
        <p className="min-w-0 flex-1 truncate text-xs text-slate-500 dark:text-slate-400">
          {KIND_LABELS[entry.kind]}
          {range ? ` · ${range}` : ''}
        </p>
        <IconButton title={`Delete ${entry.title.trim() || 'entry'}`} onClick={onRemove} danger>
          <Trash2 size={14} />
        </IconButton>
      </div>

      <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-2">
        <label className="flex min-w-0 flex-col gap-1">
          <SmallLabel>Type</SmallLabel>
          <select
            className={inputClass}
            value={entry.kind}
            onChange={(event) => onChange({ kind: event.target.value as EntryKind })}
          >
            {(Object.keys(KIND_LABELS) as EntryKind[]).map((kind) => (
              <option key={kind} value={kind}>
                {KIND_LABELS[kind]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1">
          <SmallLabel>Title</SmallLabel>
          <input
            className={inputClass}
            value={entry.title}
            placeholder={TITLE_PLACEHOLDER[entry.kind]}
            autoFocus={autoFocus}
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </label>
      </div>

      <label className="flex min-w-0 flex-col gap-1">
        <SmallLabel>Organization</SmallLabel>
        <input
          className={inputClass}
          value={entry.org}
          placeholder={ORG_PLACEHOLDER[entry.kind]}
          onChange={(event) => onChange({ org: event.target.value })}
        />
      </label>

      {isMilestone ? (
        <MonthField label="Date" value={entry.start} onCommit={(start) => onChange({ start })} />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <MonthField label="Start" value={entry.start} onCommit={(start) => onChange({ start })} />
          <MonthField label="End" value={entry.end} disabled={ongoing} onCommit={(end) => onChange({ end })} />
          <label className="col-span-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-indigo-600 dark:accent-indigo-400"
              checked={ongoing}
              onChange={(event) => setOngoing(event.target.checked)}
            />
            Ongoing
          </label>
        </div>
      )}

      {!isYearMonth(entry.start) ? (
        <p className="text-[11px] text-amber-700 dark:text-amber-400">Add a start date to show this on the poster.</p>
      ) : endBeforeStart ? (
        <p className="text-[11px] text-amber-700 dark:text-amber-400">The end date is before the start date.</p>
      ) : null}
    </li>
  )
}

export function TimelineApp() {
  const name = useTimelineStore((s) => s.name)
  const headline = useTimelineStore((s) => s.headline)
  const entries = useTimelineStore((s) => s.entries)
  const themeId = useTimelineStore((s) => s.theme)
  const sizeId = useTimelineStore((s) => s.size)
  const setName = useTimelineStore((s) => s.setName)
  const setHeadline = useTimelineStore((s) => s.setHeadline)
  const addEntry = useTimelineStore((s) => s.addEntry)
  const updateEntry = useTimelineStore((s) => s.updateEntry)
  const removeEntry = useTimelineStore((s) => s.removeEntry)
  const sortStoredEntries = useTimelineStore((s) => s.sortEntries)
  const clearEntries = useTimelineStore((s) => s.clearEntries)
  const replaceAll = useTimelineStore((s) => s.replaceAll)
  const loadSample = useTimelineStore((s) => s.loadSample)
  const setTheme = useTimelineStore((s) => s.setTheme)
  const setSize = useTimelineStore((s) => s.setSize)
  const resume = useResumeStore((s) => s.resume)

  const [focusId, setFocusId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)

  const size = findSize(sizeId)
  const theme = findTheme(themeId)
  const isExample = entries.length === 0
  const exampleEntries = useMemo(() => sampleEntries(), [])

  const layout = useMemo(() => {
    if (!isExample) return layoutTimeline(entries, size, { name, headline })
    const ownHeader = Boolean(name.trim() || headline.trim())
    return layoutTimeline(exampleEntries, size, {
      name: ownHeader ? name : SAMPLE_NAME,
      headline: ownHeader ? headline : SAMPLE_HEADLINE,
      example: true,
    })
  }, [isExample, entries, exampleEntries, size, name, headline])

  const cvHasData = resumeHasTimelineData(resume)
  const cvCounts = { work: resume.experience.length, study: resume.education.length }

  const onAdd = (kind: EntryKind) => setFocusId(addEntry(kind))

  const onImport = () => {
    const result = importFromResume(resume)
    const skippedNote = result.skipped ? `${plural(result.skipped, 'item', 'items')} skipped: no readable date.` : undefined
    if (result.entries.length === 0) {
      replaceAll({ name: result.name, headline: result.headline, entries })
      toast.info('No dated roles or studies found in your CV', { description: skippedNote })
      return
    }
    const apply = () => {
      replaceAll(result)
      toast.success(`Imported ${plural(result.entries.length, 'entry', 'entries')}`, { description: skippedNote })
    }
    if (entries.length === 0) {
      apply()
      return
    }
    toast.confirm({
      message: 'Replace your timeline?',
      description: `Your ${plural(entries.length, 'entry', 'entries')} will be replaced with ${result.entries.length} from your CV.`,
      confirmLabel: 'Replace',
      onConfirm: apply,
    })
  }

  const onClear = () => {
    toast.confirm({
      message: 'Clear all entries?',
      description: 'This removes every entry from your timeline.',
      confirmLabel: 'Clear all',
      tone: 'error',
      onConfirm: clearEntries,
    })
  }

  const onUseSample = () => {
    loadSample()
    toast.success('Sample timeline loaded', { description: 'Edit the entries to make it yours.' })
  }

  const downloadSvg = () => {
    const svg = svgRef.current
    if (!svg || isExample) return
    downloadBlob(svgBlob(serializePoster(svg, size.width, size.height)), `${POSTER_BASENAME}.svg`)
    toast.success('SVG downloaded')
  }

  const downloadPng = async () => {
    const svg = svgRef.current
    if (!svg || isExample) return
    setBusy(true)
    const id = toast.loading('Preparing PNG…', { key: 'timeline-export' })
    try {
      const blob = await svgToPng(serializePoster(svg, size.width, size.height), size.width, size.height)
      downloadBlob(blob, `${POSTER_BASENAME}.png`)
      toast.update(id, { variant: 'success', message: 'PNG downloaded', duration: 2500 })
    } catch {
      toast.update(id, {
        variant: 'error',
        message: 'Couldn’t export the PNG',
        description: 'Try Download SVG instead.',
        duration: 5000,
      })
    } finally {
      setBusy(false)
    }
  }

  const ratio = size.width / size.height
  const exportHint = isExample ? 'Add an entry or use the sample to download.' : undefined

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-800">
      <ToolHeader
        icon={GitCommitHorizontal}
        title="Career Timeline"
        subtitle="Turn your career into a timeline poster to share on LinkedIn."
      />

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-4 px-4 py-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card title="About you" icon={UserRound}>
            <Field label="Name">
              <TextInput value={name} placeholder="Your name" onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Headline">
              <TextInput
                value={headline}
                placeholder="e.g. Senior Product Designer"
                onChange={(event) => setHeadline(event.target.value)}
              />
            </Field>
          </Card>

          <Card title="Import from CV Builder" icon={FileDown}>
            {cvHasData ? (
              <>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Your CV has {plural(cvCounts.work, 'role', 'roles')} and {plural(cvCounts.study, 'study', 'studies')}.
                </p>
                <button type="button" className={secondaryButton} onClick={onImport}>
                  <FileDown size={15} /> Import from CV Builder
                </button>
              </>
            ) : (
              <>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Your CV is empty. Add your experience in CV Builder, then import it here.
                </p>
                <button type="button" className={secondaryButton} onClick={() => openTool('cv')}>
                  Open CV Builder
                </button>
              </>
            )}
          </Card>

          <Card
            title={
              <>
                Entries
                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {entries.length}
                </span>
              </>
            }
            icon={ListOrdered}
            action={
              entries.length > 0 ? (
                <button
                  type="button"
                  onClick={onClear}
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                >
                  Clear all
                </button>
              ) : null
            }
          >
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(KIND_LABELS) as EntryKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  aria-label={`Add ${KIND_LABELS[kind].toLowerCase()}`}
                  title={`Add ${KIND_LABELS[kind].toLowerCase()}`}
                  onClick={() => onAdd(kind)}
                  className="inline-flex min-w-0 items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 px-2 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 transition hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950 hover:text-indigo-700 dark:hover:text-indigo-300"
                >
                  <Plus size={14} className="shrink-0" />
                  <span className="truncate">{KIND_LABELS[kind]}</span>
                </button>
              ))}
            </div>

            {entries.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No entries yet. Add one, import from your CV, or start from the sample.
              </p>
            ) : (
              <ul
                className="flex flex-col gap-2"
                aria-label="Timeline entries"
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) sortStoredEntries()
                }}
              >
                {entries.map((entry) => (
                  <EntryEditor
                    key={entry.id}
                    entry={entry}
                    autoFocus={entry.id === focusId}
                    onChange={(patch) => updateEntry(entry.id, patch)}
                    onRemove={() => removeEntry(entry.id)}
                  />
                ))}
              </ul>
            )}
          </Card>
        </div>

        <section aria-label="Poster" className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-16 lg:max-h-[calc(100vh-5rem)] lg:self-start lg:overflow-y-auto">
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
            <div className="flex flex-col gap-1">
              <SmallLabel>Size</SmallLabel>
              <div role="group" aria-label="Poster size" className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 dark:border-slate-700 p-0.5">
                {POSTER_SIZES.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    title={option.hint}
                    aria-pressed={option.id === size.id}
                    onClick={() => setSize(option.id)}
                    className={`flex min-w-0 flex-col items-center rounded-md px-1 py-1.5 text-xs font-medium transition ${
                      option.id === size.id
                        ? 'bg-indigo-600 dark:bg-indigo-500 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {option.label}
                    <span
                      className={`text-[10px] font-normal ${
                        option.id === size.id ? 'text-indigo-100 dark:text-indigo-100' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {option.width}×{option.height}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <SmallLabel>
                <span className="inline-flex items-center gap-1">
                  <Palette size={12} /> Theme
                </span>
              </SmallLabel>
              <div role="group" aria-label="Theme" className="flex flex-wrap gap-2">
                {POSTER_THEMES.map((option) => {
                  const background =
                    option.background.length > 1
                      ? `linear-gradient(135deg, ${option.background.join(', ')})`
                      : option.background[0]
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={option.id === theme.id}
                      onClick={() => setTheme(option.id)}
                      className={`flex w-14 flex-col items-center gap-1 rounded-lg p-1 text-[11px] font-medium transition ${
                        option.id === theme.id
                          ? 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 ring-2 ring-indigo-500 dark:ring-indigo-400'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-8 w-8 items-center justify-center rounded-full ring-1 ring-slate-200 dark:ring-slate-700"
                        style={{ background }}
                      >
                        <span className="h-2 w-4 rounded-full" style={{ background: option.work }} />
                      </span>
                      {option.name}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={primaryButton}
                onClick={downloadPng}
                disabled={busy || isExample}
                title={exportHint}
              >
                {busy ? <LoaderCircle size={15} className="animate-spin" /> : <Download size={15} />}
                {busy ? 'Preparing…' : 'Download PNG'}
              </button>
              <button
                type="button"
                className={secondaryButton}
                onClick={downloadSvg}
                disabled={isExample}
                title={exportHint}
              >
                <Download size={15} /> Download SVG
              </button>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                {size.width}×{size.height}px
              </span>
            </div>
          </div>

          {isExample ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 px-4 py-3">
              <p className="text-sm text-indigo-900 dark:text-indigo-100">
                <span className="font-semibold">This is an example.</span> Add your entries or start from the sample.
              </p>
              <button type="button" className={primaryButton} onClick={onUseSample}>
                <Sparkles size={15} /> Use sample data
              </button>
            </div>
          ) : null}

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 shadow-sm sm:p-3">
            <div className="mx-auto" style={{ maxWidth: `max(18rem, calc((100vh - 23rem) * ${ratio.toFixed(4)}))` }}>
              <Poster
                svgRef={svgRef}
                layout={layout}
                theme={theme}
                label={isExample ? 'Example career timeline poster' : 'Career timeline poster'}
              />
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

export default TimelineApp
