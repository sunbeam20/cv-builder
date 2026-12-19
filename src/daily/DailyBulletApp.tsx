import { useEffect, useState, type KeyboardEvent } from 'react'
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  Dices,
  Flame,
  Lightbulb,
  Lock,
  Minus,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react'
import { ToolHeader } from '../components/ui/ToolHeader'
import { TextArea } from '../components/ui/inputs'
import { toast } from '../lib/toast'
import { BULLETS } from './bullets'
import {
  challengeForNumber,
  randomPracticeIndex,
  RULE_LABELS,
  scoreBullet,
  shareText,
  todaysChallenge,
  type BulletScore,
  type RuleStatus,
} from './model'
import {
  dateKey,
  formatCountdown,
  msUntilNextPuzzle,
  puzzleLabel,
  summariseHistory,
  type HistorySummary,
} from './progress'
import { useDailyStore } from './store'

const MIN_WORDS = 3
const MAX_CHARS = 400

const card = 'min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm sm:p-5'
const primaryButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 dark:bg-indigo-500 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500 dark:hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50'
const secondaryButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
const sectionTitle = 'flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100'

const SQUARE_NAMES = ['Verb', 'Number', 'Outcome', 'Length', 'Clean language']

/** Re-renders every second so the countdown ticks and the puzzle rolls over at midnight. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

function StatusIcon({ status }: { status: RuleStatus }) {
  const styles: Record<RuleStatus, string> = {
    pass: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400',
    partial: 'bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400',
    miss: 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500',
  }
  const Icon = status === 'pass' ? Check : status === 'partial' ? Minus : X
  return (
    <span className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${styles[status]}`}>
      <Icon size={12} strokeWidth={3} aria-hidden />
    </span>
  )
}

function Checklist({ score, title }: { score: BulletScore; title: string }) {
  return (
    <ul aria-label={title} className="grid gap-1.5 sm:grid-cols-2">
      {score.rules.map((rule) => (
        <li key={rule.id} className="flex min-w-0 items-start gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-2.5 py-2">
          <StatusIcon status={rule.status} />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{rule.label}</span>
              <span className="shrink-0 text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                {rule.points}/{rule.max}
              </span>
            </span>
            <span className="block break-words text-[11px] text-slate-500 dark:text-slate-400">{rule.note}</span>
          </span>
          <span className="sr-only">{rule.status}</span>
        </li>
      ))}
    </ul>
  )
}

function EmojiRow({ score }: { score: BulletScore }) {
  const label = score.squares.map((status, index) => `${SQUARE_NAMES[index]}: ${status}`).join(', ')
  return (
    <p role="img" aria-label={label} className="text-2xl leading-none tracking-wider">
      {score.emoji}
    </p>
  )
}

function ScoreBlock({ value, score }: { value: number; score: BulletScore }) {
  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
      <p aria-label={`Score: ${value} out of 100`} className="flex items-baseline gap-1">
        <span className="text-5xl font-bold tabular-nums text-slate-900 dark:text-white">{value}</span>
        <span className="text-sm font-medium text-slate-400 dark:text-slate-500">/100</span>
      </p>
      <div className="flex flex-col gap-1.5 pb-1">
        <span className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">{score.grade}</span>
        <EmojiRow score={score} />
      </div>
    </div>
  )
}

function Tips({ tips }: { tips: string[] }) {
  if (tips.length === 0) {
    return <p className="text-sm text-emerald-700 dark:text-emerald-400">Every rule ticked. That bullet is ready for your CV.</p>
  }
  return (
    <ul className="flex flex-col gap-1.5" aria-label="Tips">
      {tips.map((tip) => (
        <li key={tip} className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
          <Lightbulb size={14} className="mt-0.5 shrink-0 text-amber-500 dark:text-amber-400" aria-hidden />
          <span className="min-w-0 break-words">{tip}</span>
        </li>
      ))}
    </ul>
  )
}

function WeakBullet({ role, weak }: { role: string; weak: string }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="w-fit rounded-full bg-indigo-50 dark:bg-indigo-950 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
        {role}
      </span>
      <blockquote className="break-words rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2.5 text-[15px] text-slate-800 dark:text-slate-100">
        “{weak}”
      </blockquote>
    </div>
  )
}

function HintToggle({ hint }: { hint: string }) {
  const [open, setOpen] = useState(false)
  if (open) {
    return (
      <p className="flex items-start gap-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
        <Lightbulb size={15} className="mt-0.5 shrink-0" aria-hidden />
        <span className="min-w-0 break-words">{hint}</span>
      </p>
    )
  }
  return (
    <button type="button" onClick={() => setOpen(true)} className={`${secondaryButton} w-fit`}>
      <Lightbulb size={14} aria-hidden /> Show hint
    </button>
  )
}

function ModelRewrite({ text }: { text: string }) {
  const score = scoreBullet(text)
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2.5">
      <span className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
        <span className="flex items-center gap-1.5">
          <Sparkles size={13} aria-hidden /> Model rewrite
        </span>
        <span className="tabular-nums">{score.total}/100</span>
      </span>
      <p className="break-words text-sm text-slate-800 dark:text-slate-100">{text}</p>
    </div>
  )
}

function RecentBars({ summary }: { summary: HistorySummary }) {
  const { recent } = summary
  if (recent.length === 0) return null
  const colour = (score: number) =>
    score >= 75
      ? 'bg-emerald-500 dark:bg-emerald-400'
      : score >= 50
        ? 'bg-amber-400 dark:bg-amber-300'
        : 'bg-rose-400 dark:bg-rose-300'
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Recent scores</span>
      <div
        role="img"
        aria-label={`Recent scores: ${recent.map((entry) => entry.score).join(', ')}`}
        className="flex h-24 items-end gap-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-2 pt-2"
      >
        {recent.map((entry) => (
          <div key={entry.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${entry.date}: ${entry.score}/100`}>
            <span className="text-[10px] tabular-nums text-slate-500 dark:text-slate-400">{entry.score}</span>
            <div className={`w-full max-w-8 rounded-t ${colour(entry.score)}`} style={{ height: `${Math.max(entry.score, 4) * 0.7}%` }} />
          </div>
        ))}
      </div>
    </div>
  )
}

function StatsCard({ summary }: { summary: HistorySummary }) {
  const stats = [
    { label: 'Played', value: summary.played },
    { label: 'Average', value: summary.average },
    { label: 'Streak', value: summary.streak, flame: true },
    { label: 'Best streak', value: summary.best },
  ]
  return (
    <section aria-label="Your progress" className={`${card} flex flex-col gap-4`}>
      <h2 className={sectionTitle}>
        <Trophy size={16} className="text-indigo-600 dark:text-indigo-400" aria-hidden /> Your progress
      </h2>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{stat.label}</dt>
            <dd className="flex items-center gap-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {stat.value}
              {stat.flame && stat.value > 0 ? <Flame size={16} className="text-orange-500 dark:text-orange-400" aria-hidden /> : null}
            </dd>
          </div>
        ))}
      </dl>
      {summary.played === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Submit today’s bullet to start your streak.</p>
      ) : (
        <RecentBars summary={summary} />
      )}
    </section>
  )
}

function PracticePanel({ avoid }: { avoid: number }) {
  const recordPractice = useDailyStore((s) => s.recordPractice)
  const practice = useDailyStore((s) => s.practice)
  const [index, setIndex] = useState(() => randomPracticeIndex([avoid]))
  const [text, setText] = useState('')
  const [scored, setScored] = useState<BulletScore | null>(null)
  const entry = BULLETS[index] ?? BULLETS[0]!
  const live = scoreBullet(text)

  const score = () => {
    if (live.wordCount < MIN_WORDS) return
    setScored(live)
    recordPractice(live.total)
  }

  const next = () => {
    setIndex((current) => randomPracticeIndex([avoid, current]))
    setText('')
    setScored(null)
  }

  return (
    <section aria-label="Practice mode" className={`${card} flex flex-col gap-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={sectionTitle}>
          <Dices size={16} className="text-indigo-600 dark:text-indigo-400" aria-hidden /> Practice mode
        </h2>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {practice.played} round{practice.played === 1 ? '' : 's'} · best {practice.best} · doesn’t affect your streak
        </span>
      </div>
      <WeakBullet role={entry.role} weak={entry.weak} />
      <HintToggle key={index} hint={entry.hint} />
      <TextArea
        aria-label="Practice rewrite"
        placeholder="Start with a verb: Cut, Led, Built…"
        value={text}
        maxLength={MAX_CHARS}
        readOnly={scored !== null}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) score()
        }}
      />
      {scored ? (
        <div className="flex flex-col gap-4">
          <ScoreBlock value={scored.total} score={scored} />
          <ModelRewrite text={entry.strong} />
          <Checklist score={scored} title="Practice breakdown" />
          <Tips tips={scored.tips} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={next} className={primaryButton}>
              Next bullet <ArrowRight size={14} aria-hidden />
            </button>
            <button type="button" onClick={() => setScored(null)} className={secondaryButton}>
              <RotateCcw size={14} aria-hidden /> Edit and rescore
            </button>
          </div>
        </div>
      ) : (
        <>
          <Checklist score={live} title="Practice checklist" />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={score} disabled={live.wordCount < MIN_WORDS} className={primaryButton}>
              <Send size={14} aria-hidden /> Score it
            </button>
            <button type="button" onClick={next} className={secondaryButton}>
              <Dices size={14} aria-hidden /> Skip
            </button>
          </div>
        </>
      )}
    </section>
  )
}

export function DailyBulletApp() {
  const now = useNow()
  const todayKey = dateKey(now)
  const challenge = todaysChallenge(now)
  const { index: todayIndex, strong } = challengeForNumber(challenge.number)

  const history = useDailyStore((s) => s.history)
  const draft = useDailyStore((s) => s.draft)
  const setDraft = useDailyStore((s) => s.setDraft)
  const submitDaily = useDailyStore((s) => s.submitDaily)
  const [practiceOpen, setPracticeOpen] = useState(false)

  const todayEntry = history.find((entry) => entry.date === todayKey) ?? null
  const text = draft.date === todayKey ? draft.text : ''
  const live = scoreBullet(text)
  const locked = todayEntry ? scoreBullet(todayEntry.text) : null
  const summary = summariseHistory(history, now)
  const countdown = formatCountdown(msUntilNextPuzzle(now))
  const label = puzzleLabel(challenge.number)
  const dayLabel = now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

  const submit = () => {
    if (live.wordCount < MIN_WORDS) return
    const saved = submitDaily({ date: todayKey, number: challenge.number, score: live.total, text: text.trim() })
    if (saved) toast.success(`Locked in: ${live.total}/100`, { description: 'Your breakdown and the model rewrite are below.' })
  }

  const copyResult = async () => {
    if (!todayEntry || !locked) return
    const message = shareText({
      number: challenge.number,
      score: todayEntry.score,
      emoji: locked.emoji,
      streak: summary.streak,
      url: window.location.href,
    })
    try {
      await navigator.clipboard.writeText(message)
      toast.success('Result copied', { description: 'Paste it anywhere to challenge a friend.' })
    } catch {
      toast.error('Couldn’t copy', { description: 'Your browser blocked the clipboard.' })
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-800">
      <ToolHeader icon={Flame} title="Daily Bullet Challenge" subtitle="One weak CV bullet a day. Rewrite it, score it, keep your streak." />

      <main className="mx-auto grid max-w-3xl grid-cols-1 gap-4 px-4 py-6">
        <section aria-label="Today's bullet" className={`${card} flex flex-col gap-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <Flame size={17} className="text-orange-500 dark:text-orange-400" aria-hidden />
              {challenge.number >= 1 ? `Puzzle ${label}` : 'Preview puzzle'}
              <span className="text-xs font-normal text-slate-400 dark:text-slate-500">{dayLabel}</span>
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-medium tabular-nums text-slate-600 dark:text-slate-300">
              <Clock size={12} aria-hidden /> Next bullet in {countdown}
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Everyone gets the same weak bullet today. Rewrite it to score up to 100. One scored try a day.
          </p>
          <WeakBullet role={challenge.role} weak={challenge.weak} />
          <HintToggle key={challenge.number} hint={challenge.hint} />
        </section>

        {todayEntry && locked ? (
          <section aria-label="Today's result" className={`${card} flex flex-col gap-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={sectionTitle}>
                <Lock size={15} className="text-indigo-600 dark:text-indigo-400" aria-hidden /> Locked in for today
              </h2>
              <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">New bullet in {countdown}</span>
            </div>
            <ScoreBlock value={todayEntry.score} score={locked} />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void copyResult()} className={primaryButton}>
                <Copy size={14} aria-hidden /> Copy result
              </button>
              <button
                type="button"
                aria-pressed={practiceOpen}
                onClick={() => setPracticeOpen((open) => !open)}
                className={secondaryButton}
              >
                <Dices size={14} aria-hidden /> {practiceOpen ? 'Hide practice' : 'Practice mode'}
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Your answer</span>
              <p className="break-words rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2.5 text-sm text-slate-800 dark:text-slate-100">
                {todayEntry.text}
              </p>
            </div>
            <ModelRewrite text={strong} />
            <Checklist score={locked} title="Your breakdown" />
            <Tips tips={locked.tips} />
          </section>
        ) : (
          <section aria-label="Write your rewrite" className={`${card} flex flex-col gap-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={sectionTitle}>Your rewrite</h2>
              <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {live.wordCount} word{live.wordCount === 1 ? '' : 's'} · live score {live.total}
              </span>
            </div>
            <TextArea
              aria-label="Your rewrite"
              placeholder="Start with a verb: Cut, Led, Built…"
              value={text}
              maxLength={MAX_CHARS}
              rows={3}
              onChange={(event) => setDraft(todayKey, event.target.value)}
              onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit()
              }}
            />
            <Checklist score={live} title="Live checklist" />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <button type="button" onClick={submit} disabled={live.wordCount < MIN_WORDS} className={primaryButton}>
                <Send size={14} aria-hidden /> Submit
              </button>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {live.wordCount < MIN_WORDS ? `Write at least ${MIN_WORDS} words to submit.` : 'Submitting locks today’s score.'}
              </span>
            </div>
          </section>
        )}

        {todayEntry && practiceOpen ? <PracticePanel avoid={todayIndex} /> : null}

        <StatsCard summary={summary} />

        <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
          Scoring checks: {Object.values(RULE_LABELS).join(' · ')}.
        </p>
      </main>
    </div>
  )
}

export default DailyBulletApp
