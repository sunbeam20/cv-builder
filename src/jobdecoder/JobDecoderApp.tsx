import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Banknote,
  BriefcaseBusiness,
  CircleCheck,
  Copy,
  Eraser,
  FileSearch,
  FileUser,
  Flag,
  Highlighter,
  ListChecks,
  MessageCircleQuestion,
  Sparkles,
  TriangleAlert,
  UserRound,
} from 'lucide-react'
import { ToolHeader } from '../components/ui/ToolHeader'
import { TextArea } from '../components/ui/inputs'
import { toast } from '../lib/toast'
import { resumePlainText } from '../lib/match'
import { resumeHasContent } from '../lib/helpers'
import { useResumeStore } from '../store/resumeStore'
import { openTool } from '../home/navigation'
import { useJobDecoderStore } from './store'
import { SAMPLE_ADS } from './samples'
import {
  compareWithCv,
  decodeJobAd,
  experienceLabel,
  seniorityLabel,
  summaryText,
  type DecodedAd,
  type GreenFlag,
  type Light,
  type RedFlag,
  type Segment,
  type Severity,
} from './model'

const DEBOUNCE_MS = 250

const card = 'rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm'
const cardTitle = 'flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100'
const chip = 'inline-flex max-w-full items-center rounded-full px-2.5 py-1 text-xs font-medium break-words'
const secondaryButton =
  'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-indigo-700 hover:text-indigo-600 dark:hover:text-indigo-400'

const LIGHT_STYLES: Record<Light, { text: string; soft: string; stroke: string; dot: string }> = {
  green: {
    text: 'text-emerald-700 dark:text-emerald-300',
    soft: 'bg-emerald-50 dark:bg-emerald-950 border-emerald-200 dark:border-emerald-800',
    stroke: 'stroke-emerald-500 dark:stroke-emerald-400',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
  },
  amber: {
    text: 'text-amber-700 dark:text-amber-300',
    soft: 'bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-800',
    stroke: 'stroke-amber-500 dark:stroke-amber-400',
    dot: 'bg-amber-500 dark:bg-amber-400',
  },
  red: {
    text: 'text-rose-700 dark:text-rose-300',
    soft: 'bg-rose-50 dark:bg-rose-950 border-rose-200 dark:border-rose-800',
    stroke: 'stroke-rose-500 dark:stroke-rose-400',
    dot: 'bg-rose-500 dark:bg-rose-400',
  },
  none: {
    text: 'text-slate-500 dark:text-slate-400',
    soft: 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
    stroke: 'stroke-slate-300 dark:stroke-slate-600',
    dot: 'bg-slate-300 dark:bg-slate-600',
  },
}

const SEVERITY_STYLES: Record<Severity, { label: string; className: string }> = {
  high: { label: 'Big one', className: 'bg-rose-100 dark:bg-rose-900 text-rose-700 dark:text-rose-200' },
  medium: { label: 'Worth a question', className: 'bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-200' },
  low: { label: 'Minor', className: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300' },
}

const TEASERS: { phrase: string; meaning: string }[] = [
  { phrase: 'Fast-paced environment', meaning: 'Energetic, or permanently on fire?' },
  { phrase: "We're like a family", meaning: 'Lovely, but do families do appraisals?' },
  { phrase: 'Competitive salary', meaning: 'Competitive with what, exactly?' },
]

function ScoreRing({ score, light }: { score: number; light: Light }) {
  const radius = 40
  const circumference = 2 * Math.PI * radius
  const filled = (score / 100) * circumference
  return (
    <svg viewBox="0 0 100 100" className="h-24 w-24 shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="10" className="stroke-slate-200 dark:stroke-slate-700" />
      {score > 0 ? (
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          className={`${LIGHT_STYLES[light].stroke} transition-[stroke-dasharray] duration-500`}
        />
      ) : null}
    </svg>
  )
}

function TrafficLight({ light }: { light: Light }) {
  const lamps: Light[] = ['red', 'amber', 'green']
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 dark:bg-slate-950 px-1.5 py-1" aria-hidden="true">
      {lamps.map((lamp) => (
        <span
          key={lamp}
          className={`h-2.5 w-2.5 rounded-full ${lamp === light ? LIGHT_STYLES[lamp].dot : 'bg-slate-600 dark:bg-slate-700'}`}
        />
      ))}
    </span>
  )
}

function VerdictCard({ decoded }: { decoded: DecodedAd }) {
  const { verdict, redFlags, greenFlags, salary } = decoded
  const styles = LIGHT_STYLES[verdict.light]
  return (
    <section aria-labelledby="jd-verdict" className={`rounded-xl border p-4 shadow-sm ${styles.soft}`}>
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative">
          <ScoreRing score={verdict.score} light={verdict.light} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-2xl font-bold leading-none ${styles.text}`} data-testid="jd-score">
              {verdict.score}
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">/ 100</span>
          </div>
        </div>
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Ad health</p>
          <h2 id="jd-verdict" className={`mt-0.5 flex flex-wrap items-center gap-2 text-lg font-semibold ${styles.text}`}>
            <TrafficLight light={verdict.light} />
            {verdict.label}
          </h2>
          {decoded.title ? (
            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400" title={decoded.title}>
              {decoded.title}
            </p>
          ) : null}
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{verdict.summary}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className={`${chip} bg-rose-100 dark:bg-rose-900 text-rose-700 dark:text-rose-200`}>
              <Flag size={12} className="mr-1" />
              {redFlags.length} red
            </span>
            <span className={`${chip} bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-200`}>
              <CircleCheck size={12} className="mr-1" />
              {greenFlags.length} green
            </span>
            <span className={`${chip} bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300`}>
              <Banknote size={12} className="mr-1" />
              {salary.stated ? salary.display : 'No salary'}
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}

function RedFlagCard({ flag }: { flag: RedFlag }) {
  const severity = SEVERITY_STYLES[flag.severity]
  return (
    <li className="rounded-lg border border-rose-100 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/40 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{flag.label}</p>
          <p className="mt-0.5 break-words text-xs italic text-rose-700 dark:text-rose-300">
            “{flag.phrase}”{flag.count > 1 ? <span className="not-italic text-slate-500 dark:text-slate-400"> ×{flag.count}</span> : null}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${severity.className}`}>{severity.label}</span>
      </div>
      <dl className="mt-2 grid gap-1.5 text-xs">
        <div>
          <dt className="font-medium text-slate-500 dark:text-slate-400">Why it matters</dt>
          <dd className="text-slate-700 dark:text-slate-200">{flag.why}</dd>
        </div>
        <div className="rounded-md bg-white dark:bg-slate-900 px-2 py-1.5">
          <dt className="flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400">
            <MessageCircleQuestion size={12} /> Ask them…
          </dt>
          <dd className="text-slate-700 dark:text-slate-200">{flag.ask}</dd>
        </div>
      </dl>
    </li>
  )
}

function GreenFlagItem({ flag }: { flag: GreenFlag }) {
  return (
    <li className="flex gap-2 rounded-lg border border-emerald-100 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/40 p-3">
      <CircleCheck size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{flag.label}</p>
        <p className="break-words text-xs italic text-emerald-700 dark:text-emerald-300">“{flag.phrase}”</p>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{flag.note}</p>
      </div>
    </li>
  )
}

function Fact({ icon, label, value, hint }: { icon: ReactNode; label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {icon}
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-semibold text-slate-800 dark:text-slate-100">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{hint}</p> : null}
    </div>
  )
}

function RequirementList({ title, items, empty, tone }: { title: string; items: string[]; empty: string; tone: 'must' | 'nice' }) {
  const marker = tone === 'must' ? 'bg-indigo-500 dark:bg-indigo-400' : 'bg-slate-300 dark:bg-slate-600'
  return (
    <div className="min-w-0">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {title} <span className="font-normal">({items.length})</span>
      </h3>
      {items.length ? (
        <ul className="mt-2 space-y-1.5">
          {items.map((item) => (
            <li key={item} className="flex gap-2 text-sm text-slate-700 dark:text-slate-200">
              <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${marker}`} />
              <span className="min-w-0 break-words">{item}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{empty}</p>
      )}
    </div>
  )
}

function HighlightedAd({ segments }: { segments: Segment[] }) {
  return (
    <div className="max-h-[32rem] overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 dark:bg-slate-800 p-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
      {segments.map((segment, index) =>
        segment.kind ? (
          <mark
            key={index}
            data-kind={segment.kind}
            data-flag={segment.flagId}
            className={
              segment.kind === 'red'
                ? 'rounded bg-rose-100 dark:bg-rose-900/70 px-0.5 text-rose-900 dark:text-rose-100 underline decoration-rose-400 dark:decoration-rose-500 decoration-wavy underline-offset-2'
                : 'rounded bg-emerald-100 dark:bg-emerald-900/70 px-0.5 text-emerald-900 dark:text-emerald-100'
            }
          >
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </div>
  )
}

function CvMatch({ decoded }: { decoded: DecodedAd }) {
  const resume = useResumeStore((s) => s.resume)
  const hasCv = resumeHasContent(resume)
  const comparison = useMemo(
    () => (hasCv ? compareWithCv(resumePlainText(resume), decoded) : null),
    [hasCv, resume, decoded],
  )

  return (
    <section aria-labelledby="jd-cv" className={card}>
      <h2 id="jd-cv" className={cardTitle}>
        <FileUser size={16} className="text-indigo-600 dark:text-indigo-400" /> Compare with my CV
      </h2>
      {!comparison ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 basis-56 text-sm text-slate-600 dark:text-slate-300">
            Your CV is empty in this browser, so there is nothing to compare yet.
          </p>
          <button
            type="button"
            onClick={() => openTool('cv')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            Build your CV to see how you match
          </button>
        </div>
      ) : comparison.total === 0 ? (
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">No clear skills in this ad to compare against yet.</p>
      ) : (
        <div className="mt-2 space-y-3">
          <p className="text-sm text-slate-700 dark:text-slate-200">
            Your CV covers{' '}
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">
              {comparison.covered} of {comparison.total}
            </span>{' '}
            key skills.
          </p>
          <div
            className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
            role="progressbar"
            aria-label="CV skill coverage"
            aria-valuemin={0}
            aria-valuemax={comparison.total}
            aria-valuenow={comparison.covered}
          >
            <div
              className="h-full rounded-full bg-indigo-500 dark:bg-indigo-400 transition-[width] duration-500"
              style={{ width: `${Math.round((comparison.covered / comparison.total) * 100)}%` }}
            />
          </div>
          {comparison.missing.length ? (
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Missing from your CV</p>
              <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Missing skills">
                {comparison.missing.map((skill) => (
                  <li key={skill} className={`${chip} bg-amber-100 dark:bg-amber-900 text-amber-800 dark:text-amber-200`}>
                    {skill}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-emerald-700 dark:text-emerald-300">Every key skill is already on your CV. Nice.</p>
          )}
          {comparison.matched.length ? (
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Already covered</p>
              <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Covered skills">
                {comparison.matched.map((skill) => (
                  <li key={skill} className={`${chip} bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200`}>
                    {skill}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </section>
  )
}

function EmptyState() {
  return (
    <section aria-label="What the decoder does" className={card}>
      <p className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
        <Sparkles size={16} className="text-indigo-600 dark:text-indigo-400" />
        Paste an ad and I&apos;ll translate the corporate speak.
      </p>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
        You get an ad-health score, red and green flags with questions to ask, the salary and level in plain words, and how
        your CV stacks up. Nothing leaves your browser.
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {TEASERS.map((teaser) => (
          <li key={teaser.phrase} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
            <p className="text-xs italic text-rose-700 dark:text-rose-300">“{teaser.phrase}”</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{teaser.meaning}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Results({ decoded }: { decoded: DecodedAd }) {
  const { redFlags, greenFlags, salary, seniority, requirements, topSkills } = decoded

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText(decoded))
      toast.success('Summary copied to clipboard')
    } catch {
      toast.error('Couldn’t copy', { description: 'Your browser blocked clipboard access.' })
    }
  }

  return (
    <>
      <VerdictCard decoded={decoded} />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5">
        <section aria-labelledby="jd-red" className={`${card} min-w-0 lg:col-span-3`}>
          <h2 id="jd-red" className={cardTitle}>
            <Flag size={16} className="text-rose-600 dark:text-rose-400" /> Red flags ({redFlags.length})
          </h2>
          {redFlags.length ? (
            <ul className="mt-3 space-y-2">
              {redFlags.map((flag) => (
                <RedFlagCard key={flag.id} flag={flag} />
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">No red flags spotted. Refreshing, isn&apos;t it?</p>
          )}
        </section>
        <section aria-labelledby="jd-green" className={`${card} min-w-0 lg:col-span-2`}>
          <h2 id="jd-green" className={cardTitle}>
            <CircleCheck size={16} className="text-emerald-600 dark:text-emerald-400" /> Green flags ({greenFlags.length})
          </h2>
          {greenFlags.length ? (
            <ul className="mt-3 space-y-2">
              {greenFlags.map((flag) => (
                <GreenFlagItem key={flag.id} flag={flag} />
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              No green flags yet. A salary range, leave in days, or an interview outline would help.
            </p>
          )}
        </section>
      </div>

      <section aria-labelledby="jd-facts" className={card}>
        <h2 id="jd-facts" className={cardTitle}>
          <BriefcaseBusiness size={16} className="text-indigo-600 dark:text-indigo-400" /> The role at a glance
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Fact icon={<Banknote size={12} />} label="Salary" value={salary.display} hint={salary.note} />
          <Fact icon={<ListChecks size={12} />} label="Experience" value={experienceLabel(decoded)} />
          <Fact icon={<UserRound size={12} />} label="Seniority" value={seniorityLabel(decoded)} />
        </div>
        {seniority.contradiction ? (
          <p
            role="note"
            className="mt-3 flex gap-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950 p-3 text-sm text-amber-800 dark:text-amber-200"
          >
            <TriangleAlert size={16} className="mt-0.5 shrink-0" />
            <span>{seniority.contradiction}</span>
          </p>
        ) : null}
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <RequirementList
            title="Must-haves"
            items={requirements.mustHaves}
            empty="No clear requirements section found."
            tone="must"
          />
          <RequirementList
            title="Nice-to-haves"
            items={requirements.niceToHaves}
            empty="Nothing marked as a bonus or preferred."
            tone="nice"
          />
        </div>
        {topSkills.length ? (
          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Top skills</h3>
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Top skills">
              {topSkills.map((skill) => (
                <li key={skill} className={`${chip} bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300`}>
                  {skill}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <CvMatch decoded={decoded} />

      <section aria-labelledby="jd-ad" className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="jd-ad" className={cardTitle}>
            <Highlighter size={16} className="text-indigo-600 dark:text-indigo-400" /> The ad, decoded
          </h2>
          <div className="flex flex-wrap gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-200 dark:bg-rose-800" /> Red flag
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-200 dark:bg-emerald-800" /> Green flag
            </span>
          </div>
        </div>
        <div className="mt-3">
          <HighlightedAd segments={decoded.highlights} />
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <p className="mr-auto text-xs text-slate-500 dark:text-slate-400">Handy for notes before the interview.</p>
        <button
          type="button"
          onClick={() => void copySummary()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
        >
          <Copy size={15} /> Copy summary
        </button>
      </div>
    </>
  )
}

export function JobDecoderApp() {
  const text = useJobDecoderStore((s) => s.text)
  const setText = useJobDecoderStore((s) => s.setText)
  const clear = useJobDecoderStore((s) => s.clear)

  // Decode a beat after typing stops; examples and clearing apply instantly.
  const [decodedText, setDecodedText] = useState(text)
  useEffect(() => {
    if (text === decodedText) return undefined
    const timer = window.setTimeout(() => setDecodedText(text), DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [text, decodedText])

  const decoded = useMemo(() => decodeJobAd(decodedText), [decodedText])
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0

  const applyNow = (next: string) => {
    setText(next)
    setDecodedText(next)
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-800">
      <ToolHeader icon={FileSearch} title="Job Ad Decoder" subtitle="Paste a job ad and see what it really says: flags, pay, level and fit." />

      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-4 px-4 py-6">
        <section aria-label="Job ad input" className={card}>
          <label htmlFor="jd-text" className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Job ad
          </label>
          <TextArea
            id="jd-text"
            rows={9}
            value={text}
            placeholder="Paste a job ad here…"
            spellCheck={false}
            aria-describedby="jd-text-hint"
            className="mt-1"
            onChange={(event) => setText(event.target.value)}
          />
          <p id="jd-text-hint" aria-live="polite" className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {wordCount ? `${wordCount} words${text !== decodedText ? ' · decoding…' : ''}` : 'Paste the full ad, headings and all.'}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Try an example:</span>
            {SAMPLE_ADS.map((sample) => (
              <button key={sample.id} type="button" onClick={() => applyNow(sample.text)} className={secondaryButton}>
                {sample.id === 'red' ? (
                  <Flag size={13} className="text-rose-500 dark:text-rose-400" />
                ) : (
                  <CircleCheck size={13} className="text-emerald-500 dark:text-emerald-400" />
                )}
                {sample.label}
              </button>
            ))}
            {text ? (
              <button
                type="button"
                onClick={() => {
                  clear()
                  setDecodedText('')
                }}
                className={`${secondaryButton} ml-auto`}
              >
                <Eraser size={13} /> Clear
              </button>
            ) : null}
          </div>
        </section>

        {decoded.empty ? <EmptyState /> : <Results decoded={decoded} />}
      </main>
    </div>
  )
}

export default JobDecoderApp
