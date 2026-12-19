import type { Analysis, ScoreBand } from './model'

export const cardClass =
  'min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm'

export const primaryButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50'

export const secondaryButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50'

export const selectClass =
  'w-full min-w-0 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500'

export const BAND_TEXT: Record<ScoreBand, string> = {
  great: 'text-emerald-600 dark:text-emerald-400',
  good: 'text-indigo-600 dark:text-indigo-400',
  fair: 'text-amber-600 dark:text-amber-400',
  low: 'text-rose-600 dark:text-rose-400',
}

export const BAND_STROKE: Record<ScoreBand, string> = {
  great: 'stroke-emerald-500 dark:stroke-emerald-400',
  good: 'stroke-indigo-500 dark:stroke-indigo-400',
  fair: 'stroke-amber-500 dark:stroke-amber-400',
  low: 'stroke-rose-500 dark:stroke-rose-400',
}

export const BAND_PILL: Record<ScoreBand, string> = {
  great: 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300',
  good: 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300',
  fair: 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300',
  low: 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300',
}

export const BAND_BAR: Record<ScoreBand, string> = {
  great: 'bg-emerald-500 dark:bg-emerald-400',
  good: 'bg-indigo-500 dark:bg-indigo-400',
  fair: 'bg-amber-500 dark:bg-amber-400',
  low: 'bg-rose-500 dark:bg-rose-400',
}

/** `m:ss` */
export const formatClock = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export type AnswerMode = 'speak' | 'type'

/** What the results card shows for one scored attempt. */
export interface AttemptResult {
  analysis: Analysis
  question: string
  transcript: string
  mode: AnswerMode
  audioUrl: string | null
  isPersonalBest: boolean
  /** Best earlier score on the same question, if any. */
  previousForQuestion: number | null
}
