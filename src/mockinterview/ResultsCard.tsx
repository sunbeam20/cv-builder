import { useEffect, useRef } from 'react'
import { ArrowRight, CircleCheck, CircleX, Lightbulb, RotateCcw, Sparkles } from 'lucide-react'
import {
  SCORE_HEADLINES,
  STAR_LABELS,
  STAR_PARTS,
  TARGET_MAX_SEC,
  TARGET_MIN_SEC,
  scoreBand,
  type LengthBand,
  type PaceBand,
  type ScoreBand,
} from './model'
import {
  BAND_BAR,
  BAND_STROKE,
  BAND_TEXT,
  cardClass,
  primaryButton,
  secondaryButton,
  type AttemptResult,
} from './ui'

const RING_RADIUS = 42
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

const PACE_LABELS: Record<PaceBand, string> = {
  slow: 'A bit slow',
  good: 'Good pace',
  fast: 'A bit fast',
}

const LENGTH_LABELS: Record<LengthBand, string> = {
  short: `Under ${TARGET_MIN_SEC} s`,
  good: `In the ${TARGET_MIN_SEC}–${TARGET_MAX_SEC} s zone`,
  long: `Over ${TARGET_MAX_SEC} s`,
}

function ScoreRing({ score, band }: { score: number; band: ScoreBand }) {
  return (
    <div role="img" aria-label={`Score ${score} out of 100`} className="relative h-28 w-28 shrink-0">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={RING_RADIUS} fill="none" strokeWidth="9" className="stroke-slate-200 dark:stroke-slate-700" />
        <circle
          cx="50"
          cy="50"
          r={RING_RADIUS}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${(RING_CIRCUMFERENCE * score) / 100} ${RING_CIRCUMFERENCE}`}
          className={`${BAND_STROKE[band]} transition-[stroke-dasharray] duration-700`}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
        <span className={`text-4xl font-bold tabular-nums ${BAND_TEXT[band]}`}>{score}</span>
        <span className="text-[11px] text-slate-400 dark:text-slate-500">out of 100</span>
      </span>
    </div>
  )
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-slate-50 dark:bg-slate-800 p-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
      <p className="text-lg font-semibold tabular-nums text-slate-800 dark:text-slate-100">{value}</p>
      <p className="text-xs text-slate-500 dark:text-slate-400">{detail}</p>
    </div>
  )
}

function Check({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      {ok ? (
        <CircleCheck size={16} className="shrink-0 text-emerald-500 dark:text-emerald-400" aria-hidden="true" />
      ) : (
        <CircleX size={16} className="shrink-0 text-slate-300 dark:text-slate-600" aria-hidden="true" />
      )}
      <span className={ok ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500'}>
        {label}
        <span className="sr-only">{ok ? ': covered' : ': missing'}</span>
      </span>
    </li>
  )
}

interface ResultsCardProps {
  result: AttemptResult
  onTryAgain: () => void
  onNext: () => void
}

export function ResultsCard({ result, onTryAgain, onNext }: ResultsCardProps) {
  const { analysis } = result
  const band = scoreBand(analysis.score)
  const sectionRef = useRef<HTMLElement>(null)
  const delta = result.previousForQuestion === null ? null : analysis.score - result.previousForQuestion

  useEffect(() => {
    sectionRef.current?.focus()
  }, [])

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby="mock-interview-result"
      className={`${cardClass} flex flex-col gap-4 outline-none`}
    >
      <div className="flex flex-wrap items-center gap-4">
        <ScoreRing score={analysis.score} band={band} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 id="mock-interview-result" className={`text-xl font-bold ${BAND_TEXT[band]}`}>
            {SCORE_HEADLINES[band]}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">{result.question}</p>
          <div className="flex flex-wrap gap-1.5">
            {result.isPersonalBest ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                <Sparkles size={12} aria-hidden="true" /> New personal best
              </span>
            ) : null}
            {delta !== null ? (
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                {delta > 0 ? `+${delta} on your best here` : delta === 0 ? 'Matched your best here' : `${delta} vs your best here`}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Stat
          label="Pace"
          value={analysis.wpm === null ? '—' : `${analysis.wpm} wpm`}
          detail={analysis.pace === null ? 'Add your time to see pace' : PACE_LABELS[analysis.pace]}
        />
        <Stat
          label="Length"
          value={`${analysis.lengthEstimated ? '~' : ''}${analysis.lengthSec} s`}
          detail={LENGTH_LABELS[analysis.length]}
        />
        <Stat label="Words" value={String(analysis.wordCount)} detail={`${analysis.fillerTotal} filler${analysis.fillerTotal === 1 ? '' : 's'}`} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Filler words</h3>
          {analysis.fillers.length === 0 ? (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">No fillers. Nice and clean.</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5" aria-label="Filler words">
              {analysis.fillers.map((filler) => (
                <li
                  key={filler.word}
                  className="rounded-full bg-rose-50 dark:bg-rose-950 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  “{filler.word}” ×{filler.count}
                </li>
              ))}
            </ul>
          )}
          {analysis.hedges.length > 0 ? (
            <>
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Hedges</h3>
              <ul className="flex flex-wrap gap-1.5" aria-label="Hedges">
                {analysis.hedges.map((hedge) => (
                  <li
                    key={hedge.word}
                    className="rounded-full bg-amber-50 dark:bg-amber-950 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300"
                  >
                    “{hedge.word}” ×{hedge.count}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {result.mode === 'speak' ? (
            <p className="text-xs text-slate-400 dark:text-slate-500">
              Live transcripts can miss “um” and “uh”, so play it back to check.
            </p>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-2">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">STAR checklist</h3>
          <ul className="flex flex-col gap-1.5">
            {STAR_PARTS.map((part) => (
              <Check key={part} ok={analysis.star[part]} label={STAR_LABELS[part]} />
            ))}
            <Check ok={analysis.hasMetric} label="Number in the result" />
          </ul>
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-indigo-100 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/40 p-3">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-indigo-700 dark:text-indigo-300">
          <Lightbulb size={15} aria-hidden="true" /> Try this next
        </h3>
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm text-slate-700 dark:text-slate-200">
          {analysis.tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ol>
      </div>

      <details className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
        <summary className="cursor-pointer text-sm font-medium text-slate-600 dark:text-slate-300">Score breakdown</summary>
        <ul className="mt-3 flex flex-col gap-2">
          {analysis.breakdown.map((rule) => (
            <li key={rule.id} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">{rule.label}</span>
                <span className="tabular-nums text-slate-500 dark:text-slate-400">
                  {rule.applicable ? `${rule.points}/${rule.max}` : 'Not scored'}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div
                  className={`h-full rounded-full ${rule.applicable ? BAND_BAR[scoreBand((rule.points / rule.max) * 100)] : ''}`}
                  style={{ width: rule.applicable ? `${(rule.points / rule.max) * 100}%` : '0%' }}
                />
              </div>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">{rule.note}</span>
            </li>
          ))}
        </ul>
      </details>

      {result.audioUrl ? (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Hear yourself</h3>
          <audio controls src={result.audioUrl} className="w-full" aria-label="Your recorded answer" />
        </div>
      ) : null}

      <details className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
        <summary className="cursor-pointer text-sm font-medium text-slate-600 dark:text-slate-300">
          {result.mode === 'speak' ? 'What we heard' : 'Your answer'}
        </summary>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-600 dark:text-slate-300">{result.transcript}</p>
      </details>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onTryAgain} className={secondaryButton}>
          <RotateCcw size={15} aria-hidden="true" /> Try again
        </button>
        <button type="button" onClick={onNext} className={primaryButton}>
          Next question <ArrowRight size={15} aria-hidden="true" />
        </button>
      </div>
    </section>
  )
}

export default ResultsCard
