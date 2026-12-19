import { Flame, ListChecks, Trash2, Trophy } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { toast } from '../lib/toast'
import { useMockInterviewStore } from './store'
import { bestScore, historyStreak, practisedToday, scoreBand } from './model'
import { BAND_BAR, BAND_PILL, cardClass } from './ui'

const TREND_SIZE = 10

const formatWhen = (iso: string): string => {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function StatTile({ icon: Icon, label, value, tone }: { icon: LucideIcon; label: string; value: string; tone: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-0.5 rounded-lg bg-slate-50 dark:bg-slate-800 px-2 py-3 text-center">
      <Icon size={16} className={tone} aria-hidden="true" />
      <span className="text-lg font-bold tabular-nums text-slate-800 dark:text-slate-100">{value}</span>
      <span className="text-[11px] text-slate-500 dark:text-slate-400">{label}</span>
    </div>
  )
}

export function HistoryPanel() {
  const attempts = useMockInterviewStore((s) => s.attempts)
  const days = useMockInterviewStore((s) => s.days)
  const clearHistory = useMockInterviewStore((s) => s.clearHistory)

  // Both read the current date, so they stay right if the tab is open past midnight.
  const streak = historyStreak({ attempts, days })
  const doneToday = practisedToday(days)
  const best = bestScore(attempts)
  const trend = attempts.slice(0, TREND_SIZE).reverse()

  const streakNote =
    attempts.length === 0
      ? 'Answer one question a day to build a streak.'
      : doneToday
        ? 'You’ve practised today. Come back tomorrow to keep it going.'
        : streak > 0
          ? 'Practise today to keep your streak alive.'
          : 'Practise today to start a new streak.'

  const confirmClear = () =>
    toast.confirm({
      message: 'Clear your practice history?',
      description: 'This removes every attempt, your best score and your streak.',
      confirmLabel: 'Clear',
      tone: 'error',
      onConfirm: () => {
        clearHistory()
        toast.success('History cleared')
      },
    })

  return (
    <aside className="flex min-w-0 flex-col gap-4" aria-label="Practice history">
      <section className={`${cardClass} flex flex-col gap-3`}>
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Your practice</h2>
        <div className="grid grid-cols-3 gap-2">
          <StatTile
            icon={Flame}
            label="day streak"
            value={String(streak)}
            tone="text-orange-500 dark:text-orange-400"
          />
          <StatTile icon={Trophy} label="best score" value={attempts.length ? String(best) : '—'} tone="text-amber-500 dark:text-amber-400" />
          <StatTile icon={ListChecks} label="attempts" value={String(attempts.length)} tone="text-indigo-500 dark:text-indigo-400" />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">{streakNote}</p>
        {trend.length > 1 ? (
          <div
            role="img"
            aria-label={`Last ${trend.length} scores, oldest first: ${trend.map((attempt) => attempt.score).join(', ')}`}
            className="flex h-12 items-end gap-1"
          >
            {trend.map((attempt) => (
              <span
                key={attempt.id}
                className={`flex-1 rounded-t ${BAND_BAR[scoreBand(attempt.score)]}`}
                style={{ height: `${Math.max(6, attempt.score)}%` }}
              />
            ))}
          </div>
        ) : null}
      </section>

      <section className={`${cardClass} flex flex-col gap-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Recent attempts</h2>
          {attempts.length > 0 ? (
            <button
              type="button"
              onClick={confirmClear}
              className="inline-flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400"
            >
              <Trash2 size={13} aria-hidden="true" /> Clear
            </button>
          ) : null}
        </div>
        {attempts.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-600 p-4 text-center text-sm text-slate-400 dark:text-slate-500">
            No attempts yet. Your scores will show up here.
          </p>
        ) : (
          <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto" aria-label="Recent attempts">
            {attempts.map((attempt) => (
              <li key={attempt.id} className="flex min-w-0 items-start gap-2.5">
                <span
                  className={`mt-0.5 inline-flex h-8 w-9 shrink-0 items-center justify-center rounded-md text-sm font-bold tabular-nums ${BAND_PILL[scoreBand(attempt.score)]}`}
                >
                  {attempt.score}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 break-words text-xs font-medium text-slate-700 dark:text-slate-200">{attempt.question}</p>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    {[
                      attempt.wpm === null ? null : `${attempt.wpm} wpm`,
                      `${attempt.fillers} filler${attempt.fillers === 1 ? '' : 's'}`,
                      formatWhen(attempt.date),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  )
}

export default HistoryPanel
