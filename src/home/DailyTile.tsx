import { ArrowRight, Flame } from 'lucide-react'
import { todaysChallenge } from '../daily/model'
import { puzzleLabel } from '../daily/progress'
import { readDailyProgress } from '../daily/store'
import { openTool } from './navigation'

/** Today's Daily Bullet Challenge: a daily reason to come back. */
export function DailyTile() {
  const today = todaysChallenge()
  const progress = readDailyProgress()
  const streak = progress?.streak ?? 0

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
          Daily Bullet {puzzleLabel(today.number)}
        </p>
        {streak > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            <Flame size={12} />
            {streak}-day streak
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-[11px] text-slate-400 dark:text-slate-500">Today's weak CV bullet · {today.role}</p>
      <p className="mt-1 text-sm font-medium leading-snug text-slate-800 dark:text-slate-100">“{today.weak}”</p>
      <p className="mt-2 flex-1 text-xs text-slate-500 dark:text-slate-400">
        Rewrite it and get scored. Everyone gets the same bullet today.
      </p>
      <button
        type="button"
        onClick={() => openTool('daily')}
        className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
      >
        {progress?.playedToday && progress.todayScore !== null
          ? `You scored ${progress.todayScore} · See your result`
          : "Play today's challenge"}
        <ArrowRight size={13} />
      </button>
    </div>
  )
}

export default DailyTile
