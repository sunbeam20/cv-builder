import { useEffect, useRef, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  Check,
  Dices,
  Feather,
  Flame,
  Handshake,
  PhoneCall,
  RotateCcw,
  Shuffle,
  Trash2,
  Trophy,
  Wallet,
  X,
} from 'lucide-react'
import { ToolHeader } from '../components/ui/ToolHeader'
import { Field, TextInput } from '../components/ui/inputs'
import { toast } from '../lib/toast'
import { useNegotiationStore } from './store'
import {
  CURRENCIES,
  LESSONS,
  RECRUITER_NAME,
  STYLE_INFO,
  STYLE_OPTIONS,
  bestLine,
  choices,
  formatGain,
  formatMoney,
  formatPct,
  nextStyle,
  styleStats,
  type Currency,
  type Grade,
  type NegotiationState,
  type Outcome,
  type StyleOption,
} from './model'

const DEFAULT_TYPING_MS = 650

const card = 'rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm'

const selectClass =
  'w-full rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-50 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-900'

const primaryButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400'

const secondaryButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'

const STYLE_ICONS: Record<StyleOption, LucideIcon> = {
  flexible: Feather,
  tight: Wallet,
  hardball: Flame,
  surprise: Dices,
}

const GRADE_TONE: Record<Grade, string> = {
  A: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  B: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  C: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  D: 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
  F: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
}

const days = (count: number): string => `${count} ${count === 1 ? 'day' : 'days'}`

const moodOf = (goodwill: number): { label: string; bar: string; text: string } => {
  if (goodwill >= 60)
    return { label: 'Warm', bar: 'bg-emerald-500 dark:bg-emerald-400', text: 'text-emerald-600 dark:text-emerald-400' }
  if (goodwill >= 35)
    return { label: 'Cooling', bar: 'bg-amber-500 dark:bg-amber-400', text: 'text-amber-600 dark:text-amber-400' }
  return { label: 'Frosty', bar: 'bg-red-500 dark:bg-red-400', text: 'text-red-600 dark:text-red-400' }
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

function SetupCard({ onStart }: { onStart: () => void }) {
  const setup = useNegotiationStore((s) => s.setup)
  const setSetup = useNegotiationStore((s) => s.setSetup)
  const validBase = Number.isFinite(setup.base) && setup.base > 0

  return (
    <section className={`${card} flex flex-col gap-4`} aria-labelledby="negotiate-setup-title">
      <div>
        <h2 id="negotiate-setup-title" className="text-base font-semibold text-slate-800 dark:text-slate-100">
          Practice negotiating a job offer
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          A recruiter is about to call with an offer. Pick your replies, then see what your choices were worth and how
          much you left on the table.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Role title (optional)" className="sm:col-span-3">
          <TextInput
            value={setup.role}
            maxLength={80}
            placeholder="e.g. Product Designer"
            onChange={(e) => setSetup({ role: e.target.value })}
          />
        </Field>
        <Field label="Offered base salary" hint="Per year, before tax." className="sm:col-span-2">
          <TextInput
            type="number"
            inputMode="numeric"
            min={1}
            step={1000}
            value={setup.base > 0 ? setup.base : ''}
            onChange={(e) => setSetup({ base: Math.max(0, Number(e.target.value) || 0) })}
          />
        </Field>
        <Field label="Currency">
          <select
            className={selectClass}
            value={setup.currency}
            onChange={(e) => setSetup({ currency: e.target.value as Currency })}
          >
            {CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="flex flex-col gap-2">
        <span id="negotiate-style-label" className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Recruiter style
        </span>
        <div role="radiogroup" aria-labelledby="negotiate-style-label" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {STYLE_OPTIONS.map((option) => {
            const Icon = STYLE_ICONS[option]
            const selected = setup.style === option
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setSetup({ style: option })}
                className={`flex items-start gap-3 rounded-lg border p-3 text-left transition ${
                  selected
                    ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500 dark:border-indigo-400 dark:bg-indigo-950 dark:ring-indigo-400'
                    : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-indigo-700 dark:hover:bg-slate-800'
                }`}
              >
                <Icon
                  size={18}
                  aria-hidden="true"
                  className={`mt-0.5 shrink-0 ${selected ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 dark:text-slate-500'}`}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">{STYLE_INFO[option].label}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{STYLE_INFO[option].blurb}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <button type="button" onClick={onStart} disabled={!validBase} className={`${primaryButton} self-start`}>
        <PhoneCall size={15} aria-hidden="true" /> Take the call
      </button>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Game
// ---------------------------------------------------------------------------

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-slate-50 dark:bg-slate-800 px-3 py-2">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</dt>
      <dd className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{value}</dd>
      {note ? <dd className="truncate text-[11px] text-emerald-600 dark:text-emerald-400">{note}</dd> : null}
    </div>
  )
}

function OfferPanel({ state, onQuit }: { state: NegotiationState; onQuit: () => void }) {
  const money = (value: number) => formatMoney(value, state.currency)
  const mood = moodOf(state.goodwill)
  const styleLabel = state.surprise && !state.ended ? 'Mystery' : STYLE_INFO[state.style].label
  const raise = state.base - state.initialBase
  return (
    <section className={`${card} flex flex-col gap-3`} aria-label="Offer so far">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Offer so far</h2>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Recruiter: {styleLabel}
          </span>
          <button
            type="button"
            onClick={onQuit}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <RotateCcw size={12} aria-hidden="true" /> Start over
          </button>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Base" value={money(state.base)} note={raise > 0 ? `+${money(raise)}` : undefined} />
        <Stat label="Signing bonus" value={state.signingBonus > 0 ? money(state.signingBonus) : 'None'} />
        <Stat label="Extra PTO" value={state.extraPtoDays > 0 ? days(state.extraPtoDays) : 'None'} />
        <Stat label="Remote" value={state.remoteDays > 0 ? `${days(state.remoteDays)}/wk` : 'None'} />
      </dl>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-600 dark:text-slate-300">Goodwill</span>
          <span className={`font-medium ${mood.text}`}>
            {mood.label} · {state.goodwill}
          </span>
        </div>
        <div
          role="meter"
          aria-label="Goodwill"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={state.goodwill}
          aria-valuetext={`${mood.label}, ${state.goodwill} out of 100`}
          className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
        >
          <div className={`h-full rounded-full transition-all duration-500 ${mood.bar}`} style={{ width: `${state.goodwill}%` }} />
        </div>
      </div>
    </section>
  )
}

function Bubble({ speaker, text }: { speaker: 'recruiter' | 'you'; text: string }) {
  if (speaker === 'you') {
    return (
      <li className="flex justify-end">
        <p className="max-w-[85%] break-words rounded-2xl rounded-br-sm bg-indigo-600 px-3.5 py-2 text-sm text-white dark:bg-indigo-500">
          <span className="sr-only">You: </span>
          {text}
        </p>
      </li>
    )
  }
  return (
    <li className="flex items-end gap-2">
      <span
        aria-hidden="true"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200"
      >
        {RECRUITER_NAME[0]}
      </span>
      <p className="max-w-[85%] break-words rounded-2xl rounded-bl-sm bg-slate-100 px-3.5 py-2 text-sm text-slate-800 dark:bg-slate-800 dark:text-slate-100">
        <span className="sr-only">{RECRUITER_NAME}: </span>
        {text}
      </p>
    </li>
  )
}

function ResultCard({
  state,
  outcome,
  onPlayAgain,
  onOtherStyle,
}: {
  state: NegotiationState
  outcome: Outcome
  onPlayAgain: () => void
  onOtherStyle: () => void
}) {
  const money = (value: number) => formatMoney(value, state.currency)
  const pulled = outcome.kind === 'rescinded'
  const style = STYLE_INFO[outcome.style]
  const takeaway = outcome.takeaway ? LESSONS[outcome.takeaway] : null
  const used = outcome.lessons.filter((lesson) => lesson.used).length

  return (
    <section className={`${card} flex flex-col gap-4`} aria-labelledby="negotiate-result-title">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">Your result</p>
          <h2
            id="negotiate-result-title"
            className={`break-words text-2xl font-bold sm:text-3xl ${
              pulled
                ? 'text-red-600 dark:text-red-400'
                : outcome.gain > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-800 dark:text-slate-100'
            }`}
          >
            {pulled ? 'Offer pulled' : formatGain(outcome.gain, outcome.gainPct, state.currency)}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {pulled
              ? 'The recruiter withdrew the offer.'
              : `Final package worth ${money(outcome.value)} a year, up from ${money(outcome.initialValue)}.`}
          </p>
        </div>
        <span
          aria-label={`Grade ${outcome.grade}`}
          className={`inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-3xl font-bold ${GRADE_TONE[outcome.grade]}`}
        >
          {outcome.grade}
        </span>
      </div>

      <p className="rounded-lg bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-700 dark:text-slate-200">
        {pulled ? (
          <>
            You walked away with nothing. The best deal with this recruiter was worth{' '}
            <strong>{money(outcome.best)}</strong> (+{formatPct(outcome.bestGainPct)}%).
          </>
        ) : outcome.leftOnTable > 0 ? (
          <>
            You left <strong>{money(outcome.leftOnTable)}</strong> on the table. The best deal here was worth{' '}
            {money(outcome.best)}.
          </>
        ) : (
          <>
            <Trophy size={14} aria-hidden="true" className="mr-1 inline text-amber-500 dark:text-amber-400" />
            You got the best deal this recruiter would give. Nothing left on the table.
          </>
        )}
      </p>

      <p className="text-sm text-slate-600 dark:text-slate-300">
        {outcome.surprise ? 'Surprise! ' : ''}Your recruiter was <strong>{style.label}</strong>: {style.blurb}
      </p>

      {takeaway ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <strong>Key lesson: {takeaway.title}.</strong> {takeaway.tip}
        </p>
      ) : null}

      <div>
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Tactics ({used} of {outcome.lessons.length})
        </h3>
        <ul className="mt-2 flex flex-col gap-2" aria-label="Tactic lessons">
          {outcome.lessons.map((lesson) => (
            <li key={lesson.id} className="flex items-start gap-2">
              {lesson.used ? (
                <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <X size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-red-500 dark:text-red-400" />
              )}
              <span className="min-w-0">
                <span className="sr-only">{lesson.used ? 'Used: ' : 'Missed: '}</span>
                <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">{lesson.title}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{lesson.tip}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <details className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm text-slate-600 dark:text-slate-300">
        <summary className="cursor-pointer font-medium text-slate-700 dark:text-slate-200">
          See the best line against this recruiter
        </summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          {bestLine(outcome.style, state.initialBase, state.currency).map((label, index) => (
            <li key={index}>{label}</li>
          ))}
        </ol>
      </details>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onPlayAgain} className={primaryButton}>
          <RotateCcw size={15} aria-hidden="true" /> Play again
        </button>
        <button type="button" onClick={onOtherStyle} className={secondaryButton}>
          <Shuffle size={15} aria-hidden="true" /> Try another recruiter style
        </button>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

function HistoryCard() {
  const results = useNegotiationStore((s) => s.results)
  const clearResults = useNegotiationStore((s) => s.clearResults)
  const stats = styleStats(results)

  return (
    <section className={`${card} flex flex-col gap-3`} aria-labelledby="negotiate-history-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="negotiate-history-title" className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
          <Trophy size={15} aria-hidden="true" className="text-amber-500 dark:text-amber-400" /> Your best results
        </h2>
        {results.length > 0 ? (
          <button
            type="button"
            onClick={() =>
              toast.confirm({
                message: 'Clear your negotiation history?',
                description: 'Your best results for every recruiter style will be removed.',
                confirmLabel: 'Clear',
                tone: 'error',
                onConfirm: () => {
                  clearResults()
                  toast.success('History cleared')
                },
              })
            }
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950 dark:hover:text-red-400"
          >
            <Trash2 size={12} aria-hidden="true" /> Clear
          </button>
        ) : null}
      </div>
      <ul className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
        {stats.map((stat) => {
          const Icon = STYLE_ICONS[stat.style]
          return (
            <li key={stat.style} className="flex items-center gap-3 py-2">
              <Icon size={16} aria-hidden="true" className="shrink-0 text-slate-400 dark:text-slate-500" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">{STYLE_INFO[stat.style].label}</span>
                <span className="block text-[11px] text-slate-400 dark:text-slate-500">
                  {stat.played === 0 ? 'Not played yet' : `${stat.played} ${stat.played === 1 ? 'game' : 'games'}`}
                </span>
              </span>
              {stat.best ? (
                <span className="flex shrink-0 items-center gap-2">
                  <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatGain(stat.best.gain, stat.best.gainPct, stat.best.currency)}
                  </span>
                  <span className={`rounded px-1.5 py-0.5 text-xs font-bold ${GRADE_TONE[stat.best.grade]}`}>{stat.best.grade}</span>
                </span>
              ) : stat.played > 0 ? (
                <span className="shrink-0 text-sm font-medium text-red-600 dark:text-red-400">Offer pulled</span>
              ) : (
                <span className="shrink-0 text-sm text-slate-300 dark:text-slate-600">–</span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

export function NegotiationApp({ typingDelayMs = DEFAULT_TYPING_MS }: { typingDelayMs?: number }) {
  const game = useNegotiationStore((s) => s.game)
  const startGame = useNegotiationStore((s) => s.startGame)
  const makeChoice = useNegotiationStore((s) => s.makeChoice)
  const quitGame = useNegotiationStore((s) => s.quitGame)
  const setSetup = useNegotiationStore((s) => s.setSetup)

  // How many transcript lines are on screen, and the offer the panel shows.
  // Both trail the engine slightly so the recruiter appears to type.
  const [shown, setShown] = useState(() => game?.transcript.length ?? 0)
  const [panel, setPanel] = useState<NegotiationState | null>(game)
  const timers = useRef<number[]>([])
  const logRef = useRef<HTMLUListElement>(null)
  const choicesRef = useRef<HTMLDivElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  const clearTimers = () => {
    for (const id of timers.current) window.clearTimeout(id)
    timers.current.length = 0
  }

  useEffect(() => {
    const pending = timers.current
    return () => {
      for (const id of pending) window.clearTimeout(id)
    }
  }, [])

  const typing = game !== null && shown < game.transcript.length
  const finished = game !== null && game.ended && !typing

  useEffect(() => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight
    if (typing) return
    // Keep the next decision, or the result once the call ends, in view.
    const target = finished ? resultRef.current : choicesRef.current
    target?.scrollIntoView?.({ block: finished ? 'start' : 'nearest', behavior: 'smooth' })
  }, [shown, typing, finished])

  const reveal = (next: NegotiationState, from: number) => {
    clearTimers()
    const total = next.transcript.length
    if (typingDelayMs <= 0 || from >= total) {
      setShown(total)
      setPanel(next)
      return
    }
    setShown(from)
    for (let count = from + 1; count <= total; count += 1) {
      timers.current.push(
        window.setTimeout(() => {
          setShown(count)
          if (count === total) setPanel(next)
        }, typingDelayMs * (count - from)),
      )
    }
  }

  const begin = () => {
    startGame()
    const next = useNegotiationStore.getState().game
    if (next) {
      setPanel(next)
      reveal(next, 0)
    }
  }

  const reply = (choiceId: string) => {
    if (!game) return
    const before = game.transcript.length
    const result = makeChoice(choiceId)
    const next = useNegotiationStore.getState().game
    if (!next || next === game) return
    reveal(next, before + 1)
    if (result.newBest && next.outcome) {
      toast.success(`New best against a ${STYLE_INFO[next.outcome.style].label} recruiter`, {
        description: formatGain(next.outcome.gain, next.outcome.gainPct, next.currency),
      })
    }
  }

  const quit = () => {
    clearTimers()
    quitGame()
  }

  const tryAnotherStyle = () => {
    if (game) setSetup({ style: nextStyle(game.style) })
    quit()
  }

  const visible = game ? game.transcript.slice(0, shown) : []
  const options = game && !typing ? choices(game) : []
  const nextSpeaker = game && typing ? game.transcript[shown]?.speaker : undefined

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-800">
      <ToolHeader
        icon={Handshake}
        title="Negotiation Simulator"
        subtitle="Negotiate a job offer with a scripted recruiter, then see what your choices were worth."
      />

      <main className="mx-auto grid max-w-3xl grid-cols-1 gap-4 px-4 py-6">
        {game ? (
          <>
            <OfferPanel state={panel ?? game} onQuit={quit} />

            <section className={`${card} flex flex-col gap-3`} aria-label={`Call with ${RECRUITER_NAME}`}>
              <ul
                ref={logRef}
                role="log"
                aria-live="polite"
                aria-label="Conversation"
                className="flex max-h-[26rem] flex-col gap-3 overflow-y-auto pr-1"
              >
                {visible.map((line, index) => (
                  <Bubble key={index} speaker={line.speaker} text={line.text} />
                ))}
                {nextSpeaker === 'recruiter' ? (
                  <li className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500" aria-label={`${RECRUITER_NAME} is typing`}>
                    <span className="inline-flex gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-400 dark:bg-slate-500" />
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-400 [animation-delay:150ms] dark:bg-slate-500" />
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-400 [animation-delay:300ms] dark:bg-slate-500" />
                    </span>
                    {RECRUITER_NAME} is typing
                  </li>
                ) : null}
              </ul>

              {options.length > 0 ? (
                <div ref={choicesRef} className="flex flex-col gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <p className="text-xs font-medium text-slate-400 dark:text-slate-500">Your reply</p>
                  <div className="grid grid-cols-1 gap-2">
                    {options.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => reply(option.id)}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-left text-sm text-slate-700 dark:text-slate-200 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 dark:hover:border-indigo-500 dark:hover:bg-indigo-950 dark:hover:text-indigo-300"
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>

            {finished && game.outcome ? (
              <div ref={resultRef} className="scroll-mt-16">
                <ResultCard state={game} outcome={game.outcome} onPlayAgain={begin} onOtherStyle={tryAnotherStyle} />
              </div>
            ) : null}
          </>
        ) : (
          <SetupCard onStart={begin} />
        )}

        <HistoryCard />
      </main>
    </div>
  )
}

export default NegotiationApp
