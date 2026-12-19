import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { Keyboard, LoaderCircle, Mic, RotateCcw, Shuffle, SkipForward, Square, X } from 'lucide-react'
import { ToolHeader } from '../components/ui/ToolHeader'
import { Field, TextArea } from '../components/ui/inputs'
import { toast } from '../lib/toast'
import { CATEGORY_LABELS, QUESTION_BANK, ROLE_PACKS, type QuestionCategory, type RolePack } from '../interview/model'
import {
  ESTIMATE_WPM,
  TARGET_MAX_SEC,
  TARGET_MIN_SEC,
  analyzeAnswer,
  bestScore,
  bestScoreFor,
  countWords,
  createAttempt,
  questionPool,
  randomIndex,
} from './model'
import { MAX_RECORDING_SEC, useAnswerRecorder, type UnavailableReason } from './recorder'
import { canRecordAudio } from './speech'
import { useMockInterviewStore } from './store'
import { ResultsCard } from './ResultsCard'
import { HistoryPanel } from './HistoryPanel'
import {
  cardClass,
  formatClock,
  primaryButton,
  secondaryButton,
  selectClass,
  type AnswerMode,
  type AttemptResult,
} from './ui'

const NO_TRANSCRIPT_NOTE =
  'Live transcript works in Chrome and Edge. You can still play your answer back, or type what you said.'
const TRANSCRIPT_OFF_NOTE =
  'Live transcript is off, so nothing leaves your device. Play your answer back, then type what you said.'

const UNAVAILABLE: Record<UnavailableReason, { message: string; description: string }> = {
  unsupported: {
    message: 'Recording isn’t available here',
    description: 'Switched to Type mode so you can keep practising.',
  },
  denied: {
    message: 'Mic access was blocked',
    description: 'Switched to Type mode. Allow the mic in your browser to speak your answers.',
  },
  error: {
    message: 'Couldn’t start your mic',
    description: 'Switched to Type mode. Check that a mic is connected and not in use.',
  },
}

/** The time bar spans 0 to 2:30 so the 1–2 minute target sits in the middle. */
const BAND_SCALE_SEC = 150
const pctOf = (seconds: number): string => `${Math.min(100, Math.max(0, (seconds / BAND_SCALE_SEC) * 100))}%`

function TimeBand({ seconds }: { seconds: number }) {
  const fill =
    seconds < TARGET_MIN_SEC
      ? 'bg-amber-400 dark:bg-amber-500'
      : seconds <= TARGET_MAX_SEC
        ? 'bg-emerald-500 dark:bg-emerald-400'
        : 'bg-rose-500 dark:bg-rose-400'
  return (
    <div className="flex flex-col gap-1" aria-hidden="true">
      <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div className={`absolute inset-y-0 left-0 rounded-full transition-[width] ${fill}`} style={{ width: pctOf(seconds) }} />
        <div
          className="absolute inset-y-0 border-x-2 border-emerald-600 dark:border-emerald-300"
          style={{ left: pctOf(TARGET_MIN_SEC), width: pctOf(TARGET_MAX_SEC - TARGET_MIN_SEC) }}
        />
      </div>
      <div className="relative h-4 text-[10px] text-slate-400 dark:text-slate-500">
        <span className="absolute -translate-x-1/2" style={{ left: pctOf(TARGET_MIN_SEC) }}>
          {formatClock(TARGET_MIN_SEC)}
        </span>
        <span className="absolute -translate-x-1/2" style={{ left: pctOf(TARGET_MAX_SEC) }}>
          {formatClock(TARGET_MAX_SEC)}
        </span>
      </div>
    </div>
  )
}

const zoneMessage = (seconds: number): string =>
  seconds < TARGET_MIN_SEC
    ? 'Keep going. Aim for at least a minute.'
    : seconds <= TARGET_MAX_SEC
      ? 'Nice length. Wrap up with your result.'
      : 'Time to land your result and stop.'

const parseSeconds = (value: string): number | null => {
  const seconds = Number(value)
  return value.trim() && Number.isFinite(seconds) && seconds > 0 ? seconds : null
}

interface Review {
  durationSec: number
  transcribed: boolean
}

export function MockInterviewApp() {
  const attempts = useMockInterviewStore((s) => s.attempts)
  const recordAttempt = useMockInterviewStore((s) => s.recordAttempt)

  const [recordingSupported] = useState(canRecordAudio)
  const [mode, setMode] = useState<AnswerMode>(recordingSupported ? 'speak' : 'type')
  const [pack, setPack] = useState<RolePack | 'all'>('all')
  const [category, setCategory] = useState<QuestionCategory | 'all'>('all')
  const [index, setIndex] = useState(() => randomIndex(QUESTION_BANK.length))
  const [typed, setTyped] = useState('')
  const [typedSeconds, setTypedSeconds] = useState('')
  const [review, setReview] = useState<Review | null>(null)
  const [spokenDraft, setSpokenDraft] = useState('')
  const [result, setResult] = useState<AttemptResult | null>(null)

  const packId = useId()
  const categoryId = useId()
  const secondsId = useId()
  const typedHintId = useId()
  const spokenHintId = useId()

  const pool = useMemo(() => questionPool(pack, category), [pack, category])
  const position = pool.length > 0 ? index % pool.length : 0
  const question = pool[position] ?? QUESTION_BANK[0]!
  const bestHere = bestScoreFor(attempts, question.text)

  const scoreAnswer = (transcript: string, durationSec: number | null, answerMode: AnswerMode, audioUrl: string | null) => {
    const analysis = analyzeAnswer({ transcript, durationSec })
    if (analysis.wordCount === 0) {
      toast.error('Add your answer first', { description: 'Type what you said, then score it.' })
      return
    }
    const previousBest = attempts.length > 0 ? bestScore(attempts) : null
    const previousForQuestion = bestScoreFor(attempts, question.text)
    recordAttempt(createAttempt(question.text, analysis))
    const isPersonalBest = previousBest !== null && analysis.score > previousBest
    setReview(null)
    setResult({
      analysis,
      question: question.text,
      transcript: transcript.trim(),
      mode: answerMode,
      audioUrl,
      isPersonalBest,
      previousForQuestion,
    })
    if (isPersonalBest) {
      toast.success('New personal best!', { description: `You scored ${analysis.score}, up from ${previousBest}.` })
    }
  }

  const [liveTranscript, setLiveTranscript] = useState(false)
  const recorder = useAnswerRecorder({
    onComplete: (recording) => {
      if (recording.hitLimit) {
        toast.info(`Stopped at ${MAX_RECORDING_SEC / 60} minutes`, {
          description: 'Strong answers usually land in under 2 minutes.',
        })
      }
      if (countWords(recording.transcript) > 0) {
        scoreAnswer(recording.transcript, recording.durationSec, 'speak', recording.audioUrl)
        return
      }
      setSpokenDraft('')
      setReview({ durationSec: recording.durationSec, transcribed: recording.transcribed })
    },
    onUnavailable: (reason) => {
      setMode('type')
      toast.error(UNAVAILABLE[reason].message, { description: UNAVAILABLE[reason].description })
    },
  }, liveTranscript)
  const transcriptNote = recorder.canTranscribe ? TRANSCRIPT_OFF_NOTE : NO_TRANSCRIPT_NOTE

  const busy = recorder.phase !== 'idle'

  const resetAnswer = ({ keepTyped = false } = {}) => {
    recorder.clearAudio()
    setReview(null)
    setSpokenDraft('')
    setResult(null)
    if (!keepTyped) {
      setTyped('')
      setTypedSeconds('')
    }
  }

  const goTo = (nextIndex: number) => {
    resetAnswer()
    setIndex(nextIndex)
  }

  const nextQuestion = () => goTo(position + 1)
  const shuffle = () => goTo(randomIndex(pool.length, position))
  // Typed answers stay so they can be improved using the tips.
  const tryAgain = () => resetAnswer({ keepTyped: true })

  const submitTyped = () => scoreAnswer(typed, parseSeconds(typedSeconds), 'type', null)

  const onTypedKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      submitTyped()
    }
  }

  const typedWords = countWords(typed)
  const typedSecondsValue = parseSeconds(typedSeconds)
  const typedSummary =
    typedSecondsValue !== null && typedWords > 0
      ? `${typedWords} words · ${Math.round(typedWords / (typedSecondsValue / 60))} words a minute`
      : `${typedWords} words · about ${Math.round((typedWords / ESTIMATE_WPM) * 60)} s spoken`

  const questionCard = (
    <section className={`${cardClass} flex flex-col gap-4`} aria-labelledby="mock-interview-question">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor={packId} className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Role
          </label>
          <select
            id={packId}
            className={selectClass}
            value={pack}
            disabled={busy}
            onChange={(e) => {
              setPack(e.target.value as RolePack | 'all')
              goTo(0)
            }}
          >
            <option value="all">All roles</option>
            {ROLE_PACKS.map((role) => (
              <option key={role.id} value={role.id}>
                {role.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor={categoryId} className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Category
          </label>
          <select
            id={categoryId}
            className={selectClass}
            value={category}
            disabled={busy}
            onChange={(e) => {
              setCategory(e.target.value as QuestionCategory | 'all')
              goTo(0)
            }}
          >
            <option value="all">All categories</option>
            {Object.entries(CATEGORY_LABELS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="rounded bg-indigo-50 dark:bg-indigo-950 px-1.5 py-0.5 font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-300">
            {CATEGORY_LABELS[question.category]}
          </span>
          <span className="text-slate-400 dark:text-slate-500">
            Question {position + 1} of {pool.length}
          </span>
          {bestHere !== null ? (
            <span className="rounded-full bg-amber-50 dark:bg-amber-950 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-300">
              Your best here: {bestHere}
            </span>
          ) : null}
        </div>
        <h2 id="mock-interview-question" className="break-words text-lg font-semibold text-slate-800 dark:text-slate-100 sm:text-xl">
          {question.text}
        </h2>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={nextQuestion} disabled={busy} className={secondaryButton}>
          <SkipForward size={15} aria-hidden="true" /> Next question
        </button>
        <button type="button" onClick={shuffle} disabled={busy} className={secondaryButton}>
          <Shuffle size={15} aria-hidden="true" /> Shuffle
        </button>
      </div>
    </section>
  )

  const renderSpeak = () => {
    if (review) {
      return (
        <div className="flex flex-col gap-3">
          <p className="rounded-lg bg-amber-50 dark:bg-amber-950 p-3 text-sm text-amber-800 dark:text-amber-200">
            {review.transcribed ? 'We didn’t catch any words. Play it back and type what you said.' : transcriptNote}
          </p>
          {recorder.audioUrl ? (
            <audio controls src={recorder.audioUrl} className="w-full" aria-label="Your recorded answer" />
          ) : null}
          <div className="flex flex-col gap-1">
            <Field label="What you said">
              <TextArea
                rows={6}
                value={spokenDraft}
                aria-describedby={spokenHintId}
                placeholder="Type your answer as you said it, ums and all."
                onChange={(e) => setSpokenDraft(e.target.value)}
              />
            </Field>
            <p id={spokenHintId} className="text-[11px] text-slate-400 dark:text-slate-500">
              You spoke for {review.durationSec} s.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={countWords(spokenDraft) === 0}
              onClick={() => scoreAnswer(spokenDraft, review.durationSec, 'speak', recorder.audioUrl)}
              className={primaryButton}
            >
              Score my answer
            </button>
            <button type="button" onClick={() => resetAnswer()} className={secondaryButton}>
              <RotateCcw size={15} aria-hidden="true" /> Record again
            </button>
          </div>
        </div>
      )
    }

    switch (recorder.phase) {
      case 'requesting':
        return (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <LoaderCircle size={28} className="animate-spin text-indigo-500 dark:text-indigo-400" aria-hidden="true" />
            <p className="text-sm text-slate-600 dark:text-slate-300">Waiting for your mic. Allow access when asked.</p>
            <button type="button" onClick={recorder.cancel} className={secondaryButton}>
              <X size={15} aria-hidden="true" /> Cancel
            </button>
          </div>
        )
      case 'countdown':
        return (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Get ready…</p>
            <p aria-live="assertive" className="text-7xl font-black tabular-nums text-indigo-600 dark:text-indigo-400">
              {recorder.countdown}
            </p>
            <button type="button" onClick={recorder.cancel} className={secondaryButton}>
              <X size={15} aria-hidden="true" /> Cancel
            </button>
          </div>
        )
      case 'recording':
        return (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-rose-600 dark:text-rose-400">
                <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 dark:bg-rose-500 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500 dark:bg-rose-400" />
                </span>
                Recording
              </span>
              <span role="timer" aria-label="Time elapsed" className="font-mono text-3xl font-bold tabular-nums text-slate-800 dark:text-slate-100">
                {formatClock(recorder.elapsedSec)}
              </span>
            </div>
            <TimeBand seconds={recorder.elapsedSec} />
            <p aria-live="polite" className="text-sm text-slate-600 dark:text-slate-300">
              {zoneMessage(recorder.elapsedSec)}
            </p>
            <div className="min-h-24 break-words rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-sm text-slate-700 dark:text-slate-200">
              {!recorder.transcribing ? (
                <span className="text-slate-500 dark:text-slate-400">{transcriptNote}</span>
              ) : recorder.liveText || recorder.interimText ? (
                <>
                  {recorder.liveText}{' '}
                  <span className="text-slate-400 dark:text-slate-500">{recorder.interimText}</span>
                </>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">Start speaking. Your words show up here.</span>
              )}
            </div>
            {recorder.transcriptIssue ? (
              <p className="text-xs text-amber-700 dark:text-amber-300">{recorder.transcriptIssue}</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={recorder.stop}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-rose-500"
              >
                <Square size={13} fill="currentColor" aria-hidden="true" /> Stop
              </button>
              <button type="button" onClick={recorder.cancel} className={secondaryButton}>
                <X size={15} aria-hidden="true" /> Cancel
              </button>
            </div>
          </div>
        )
      case 'finishing':
        return (
          <div className="flex flex-col items-center gap-3 py-8 text-center" role="status">
            <LoaderCircle size={28} className="animate-spin text-indigo-500 dark:text-indigo-400" aria-hidden="true" />
            <p className="text-sm text-slate-600 dark:text-slate-300">Scoring your answer…</p>
          </div>
        )
      default:
        return (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              <button type="button" onClick={recorder.start} className="group inline-flex flex-col items-center gap-2 rounded-xl p-2">
                <span className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg ring-8 ring-indigo-100 dark:ring-indigo-950 transition group-hover:bg-indigo-500">
                  <Mic size={30} aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Start answering</span>
              </button>
              <p className="max-w-sm text-xs text-slate-500 dark:text-slate-400">
                You get a 3-second countdown. Aim for 1–2 minutes: situation, task, action, result.
              </p>
              {recorder.canTranscribe ? (
                <label className="flex max-w-sm items-start gap-2 text-left text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={liveTranscript}
                    onChange={(event) => setLiveTranscript(event.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-indigo-600"
                  />
                  <span>
                    <span className="font-medium">Live transcript</span>
                    <span className="block text-slate-400 dark:text-slate-500">
                      Uses your browser’s speech service, which sends your voice online (to Google in Chrome). Leave it
                      off to keep everything on this device.
                    </span>
                  </span>
                </label>
              ) : (
                <p className="max-w-sm text-xs text-amber-700 dark:text-amber-300">{NO_TRANSCRIPT_NOTE}</p>
              )}
            </div>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              Your recording stays in this tab and is never saved.
            </p>
          </div>
        )
    }
  }

  const renderType = () => (
    <div className="flex flex-col gap-3">
      {!recordingSupported ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Recording isn’t available in this browser, so type your answer instead.
        </p>
      ) : null}
      <div className="flex flex-col gap-1">
        <Field label="Your answer">
          <TextArea
            rows={8}
            value={typed}
            aria-describedby={typedHintId}
            placeholder="At my last job, our checkout page was slow and…"
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={onTypedKeyDown}
          />
        </Field>
        <p id={typedHintId} className="text-[11px] text-slate-400 dark:text-slate-500">
          Cover the situation, your task, what you did and the result. Ctrl+Enter scores it.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
        <label htmlFor={secondsId}>I spoke for</label>
        <input
          id={secondsId}
          type="number"
          inputMode="numeric"
          min={1}
          max={600}
          aria-label="I spoke for (seconds)"
          placeholder="90"
          value={typedSeconds}
          onChange={(e) => setTypedSeconds(e.target.value)}
          className="w-20 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1.5 text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-indigo-500"
        />
        <span>seconds</span>
        <span className="text-xs text-slate-400 dark:text-slate-500">(optional, for pace)</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500 dark:text-slate-400">{typedSummary}</p>
        <button type="button" onClick={submitTyped} disabled={typedWords === 0} className={primaryButton}>
          Score my answer
        </button>
      </div>
    </div>
  )

  const modeButton = (value: AnswerMode, label: string, Icon: typeof Mic) => (
    <button
      type="button"
      aria-pressed={mode === value}
      disabled={busy || (value === 'speak' && !recordingSupported)}
      title={value === 'speak' && !recordingSupported ? 'Recording isn’t available in this browser' : undefined}
      onClick={() => setMode(value)}
      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
        mode === value
          ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
          : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
      }`}
    >
      <Icon size={13} aria-hidden="true" /> {label}
    </button>
  )

  const answerCard = (
    <section className={`${cardClass} flex flex-col gap-4`} aria-labelledby="mock-interview-answer">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="mock-interview-answer" className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Your turn
        </h2>
        <div role="group" aria-label="Answer mode" className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
          {modeButton('speak', 'Speak', Mic)}
          {modeButton('type', 'Type', Keyboard)}
        </div>
      </div>
      {mode === 'speak' ? renderSpeak() : renderType()}
    </section>
  )

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-800">
      <ToolHeader
        icon={Mic}
        title="Mock Interview Booth"
        subtitle="Answer out loud, get instant feedback, and beat your best score."
      />
      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-4 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {questionCard}
          {result ? <ResultsCard result={result} onTryAgain={tryAgain} onNext={nextQuestion} /> : answerCard}
        </div>
        <HistoryPanel />
      </main>
    </div>
  )
}

export default MockInterviewApp
