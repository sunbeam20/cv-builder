import { useRef, useState, type DragEvent } from 'react'
import { AlertTriangle, ArrowRight, FileUp, Loader2, RotateCcw, ShieldCheck, XCircle } from 'lucide-react'
import type { AtsReport } from '../lib/ats'
import { openTool } from './navigation'

/** The ATS Scanner's saved draft; writing it opens the scanner on this CV. */
const ATS_DRAFT_KEY = 'ats-scanner-draft-v1'
const ACCEPT = '.pdf,.docx,.txt,.md,.json,.html,.htm,application/pdf'

type Phase =
  | { kind: 'idle' }
  | { kind: 'reading' }
  | { kind: 'done'; report: AtsReport; text: string }
  | { kind: 'error'; message: string }

const READ_ERRORS = {
  unsupported: "That file type isn't supported. Try a PDF, a Word (.docx) file or plain text.",
  empty: "There's no readable text in that file. If it's a scanned image, paste the text instead.",
  error: "That file couldn't be read. Try another one, or paste the text.",
} as const

// Loaded on first use so the homepage stays light: PDF and Word reading are big.
const loadScanner = () => Promise.all([import('../ats/extract'), import('../lib/ats')])

function verdict(score: number): string {
  if (score >= 80) return 'Strong. A few tweaks will make it sharper.'
  if (score >= 60) return 'Decent, but the filters may trip on a few things.'
  return 'This CV risks being filtered out before a person reads it.'
}

const tone = (score: number) =>
  score >= 80
    ? 'text-emerald-500 dark:text-emerald-400'
    : score >= 60
      ? 'text-amber-500 dark:text-amber-400'
      : 'text-rose-500 dark:text-rose-400'

function ScoreRing({ score, grade }: { score: number; grade: string }) {
  const radius = 34
  const circumference = 2 * Math.PI * radius
  return (
    <div className="relative h-24 w-24 shrink-0" role="img" aria-label={`Score ${score} out of 100, grade ${grade}`}>
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={radius} fill="none" strokeWidth="7" className="stroke-slate-100 dark:stroke-slate-800" />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - score / 100)}
          className={tone(score)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold text-slate-900 dark:text-slate-50">{score}</span>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{grade}</span>
      </div>
    </div>
  )
}

/**
 * The homepage's first hook: drop a CV, get an ATS-style score and the top fixes
 * in seconds, then carry on in the full scanner or the CV Builder.
 */
export function CvScoreDrop() {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [dragging, setDragging] = useState(false)
  const [pasting, setPasting] = useState(false)
  const [pasted, setPasted] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  const score = async (text: string) => {
    const [, { analyzeAts }] = await loadScanner()
    setPhase({ kind: 'done', report: analyzeAts(text), text })
  }

  const scoreFile = async (file: File) => {
    setPhase({ kind: 'reading' })
    try {
      const [{ readResumeFile }] = await loadScanner()
      const outcome = await readResumeFile(file)
      if (!outcome.ok) {
        setPhase({ kind: 'error', message: READ_ERRORS[outcome.reason] })
        return
      }
      await score(outcome.text)
    } catch {
      setPhase({ kind: 'error', message: READ_ERRORS.error })
    }
  }

  const scoreText = async (text: string) => {
    try {
      await score(text)
    } catch {
      setPhase({ kind: 'error', message: "The scanner didn't load. Check your connection and try again." })
    }
  }

  const scoreSample = async () => {
    setPhase({ kind: 'reading' })
    try {
      const [{ sampleResume }, { resumePlainText }] = await Promise.all([
        import('../lib/sampleData'),
        import('../lib/match'),
      ])
      await score(resumePlainText(sampleResume()))
    } catch {
      setPhase({ kind: 'error', message: "The scanner didn't load. Check your connection and try again." })
    }
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files?.[0]
    if (file) void scoreFile(file)
  }

  const openFullReport = (text: string) => {
    try {
      const existing = JSON.parse(localStorage.getItem(ATS_DRAFT_KEY) ?? '{}') as { jobDescription?: string }
      localStorage.setItem(ATS_DRAFT_KEY, JSON.stringify({ text, jobDescription: existing.jobDescription ?? '' }))
    } catch {
      // Storage unavailable or a damaged draft: the scanner still opens, just empty.
    }
    openTool('ats')
  }

  const reset = () => {
    setPhase({ kind: 'idle' })
    setPasting(false)
    setPasted('')
  }

  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm sm:p-6">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">Free CV check</p>
      <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-50">How does your CV score?</h2>

      {phase.kind === 'done' ? (
        <div className="mt-4" aria-live="polite">
          <div className="flex items-center gap-4">
            <ScoreRing score={phase.report.score} grade={phase.report.grade} />
            <p className="text-sm font-medium leading-snug text-slate-700 dark:text-slate-200">{verdict(phase.report.score)}</p>
          </div>
          {phase.report.issues.length > 0 ? (
            <>
              <p className="mt-4 text-xs font-semibold text-slate-700 dark:text-slate-200">
                {phase.report.issues.length > 3 ? 'Top 3 fixes' : 'What to fix'}
              </p>
              <ul className="mt-2 space-y-2">
                {phase.report.issues.slice(0, 3).map((issue) => {
                  const Icon = issue.status === 'fail' ? XCircle : AlertTriangle
                  return (
                    <li key={issue.id} className="flex items-start gap-2 text-xs">
                      <Icon
                        size={14}
                        className={`mt-0.5 shrink-0 ${issue.status === 'fail' ? 'text-rose-500' : 'text-amber-500'}`}
                      />
                      <span className="min-w-0 text-slate-600 dark:text-slate-300">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{issue.label}:</span> {issue.detail}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openFullReport(phase.text)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              See the full report
              <ArrowRight size={13} />
            </button>
            <button
              type="button"
              onClick={() => openTool('cv')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Fix it in the CV Builder
            </button>
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <RotateCcw size={13} />
              Score another
            </button>
          </div>
        </div>
      ) : pasting ? (
        <div className="mt-4">
          <label htmlFor="cv-score-paste" className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Paste your CV text
          </label>
          <textarea
            id="cv-score-paste"
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
            rows={7}
            className="mt-1.5 w-full resize-y rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-400"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!pasted.trim()}
              onClick={() => void scoreText(pasted)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Score it
            </button>
            <button
              type="button"
              onClick={() => setPasting(false)}
              className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              Upload a file instead
            </button>
          </div>
        </div>
      ) : (
        <>
          <div
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`mt-4 flex flex-col items-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
              dragging
                ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40'
            }`}
          >
            {phase.kind === 'reading' ? (
              <p className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300" aria-live="polite">
                <Loader2 size={16} className="animate-spin" />
                Reading your CV…
              </p>
            ) : (
              <>
                <FileUp size={26} className="text-indigo-500" />
                <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">Drop your CV here</p>
                <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">PDF, Word or text · results in seconds</p>
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  Choose a file
                </button>
              </>
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT}
            aria-label="CV file to score"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void scoreFile(file)
              event.target.value = ''
            }}
          />
          {phase.kind === 'error' ? (
            <p role="alert" className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-400">
              {phase.message}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <button type="button" onClick={() => setPasting(true)} className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
              Paste text instead
            </button>
            <button type="button" onClick={() => void scoreSample()} className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
              Try a sample CV
            </button>
          </div>
        </>
      )}

      <p className="mt-4 inline-flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
        <ShieldCheck size={12} className="text-emerald-500" />
        Scored on your device. Nothing is uploaded.
      </p>
    </div>
  )
}
