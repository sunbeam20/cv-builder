import { useEffect, useMemo, useState } from 'react'
import { Pause, Play, RotateCcw, Timer } from 'lucide-react'
import { ToolHeader } from '../components/ui/ToolHeader'
import { BRAND } from '../home/config'
import { useToastStore } from '../lib/toast'
import { useFocusStore } from './store'
import { connectFocusClock, isFocusing, resetFocusTimer, resumeSoundscape, toggleFocusTimer, useFocusNow } from './clock'
import {
  PHASE_LABELS,
  clockSeconds,
  formatClock,
  phaseLengthMs,
  summarise,
  timeLeftMs,
  timerStatus,
  type FocusSettings,
} from './model'

const inputClass =
  'w-20 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500'

type NumberSettingKey = keyof Pick<FocusSettings, 'workMin' | 'shortBreakMin' | 'longBreakMin' | 'cyclesBeforeLong'>

/**
 * A whole-number setting that can be emptied while typing. Valid values apply
 * as you type; on blur an empty field returns to the saved value and anything
 * below the minimum is raised to it.
 */
function NumberSetting({ settingKey, label, min = 1 }: { settingKey: NumberSettingKey; label: string; min?: number }) {
  const value = useFocusStore((s) => s.settings[settingKey])
  const updateSettings = useFocusStore((s) => s.updateSettings)
  const [draft, setDraft] = useState<string | null>(null)

  const parse = (raw: string): number | null => {
    if (raw.trim() === '') return null
    const number = Number(raw)
    return Number.isFinite(number) ? Math.round(number) : null
  }

  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
      {label}
      <input
        aria-label={label}
        type="number"
        inputMode="numeric"
        min={min}
        step={1}
        className={inputClass}
        value={draft ?? String(value)}
        onChange={(e) => {
          setDraft(e.target.value)
          const next = parse(e.target.value)
          if (next !== null && next >= min) updateSettings({ [settingKey]: next })
        }}
        onBlur={() => {
          if (draft !== null) {
            const next = parse(draft)
            if (next !== null) updateSettings({ [settingKey]: Math.max(min, next) })
          }
          setDraft(null)
        }}
      />
    </label>
  )
}

export function FocusApp() {
  const sessions = useFocusStore((s) => s.sessions)
  const settings = useFocusStore((s) => s.settings)
  const timer = useFocusStore((s) => s.timer)
  const updateSettings = useFocusStore((s) => s.updateSettings)
  const clearSessions = useFocusStore((s) => s.clearSessions)
  const restoreSessions = useFocusStore((s) => s.restoreSessions)
  const now = useFocusNow()

  useEffect(() => {
    connectFocusClock()
  }, [])

  const summary = useMemo(() => summarise(sessions), [sessions])
  const { phase, completedWork } = timer
  const running = timer.endsAt !== null
  const remaining = clockSeconds(timeLeftMs(timer, settings, now))
  const clock = formatClock(remaining)

  // While counting down, the tab title shows the time left; the old title comes back afterwards.
  useEffect(() => {
    if (!running) return
    const previous = document.title
    return () => {
      document.title = previous
    }
  }, [running])
  useEffect(() => {
    if (running) document.title = `${clock} · ${PHASE_LABELS[phase]} — ${BRAND}`
  }, [running, clock, phase])

  const clearHistory = () => {
    const removed = clearSessions()
    if (removed.length === 0) return
    const id = useToastStore.getState().push({
      message: 'Focus history cleared',
      description: 'Your streak and totals are reset. You can undo this for a few seconds.',
      variant: 'info',
      duration: 6000,
      key: 'focus-history',
      actions: [
        {
          label: 'Undo',
          primary: true,
          onClick: () => {
            restoreSessions(removed)
            useToastStore.getState().dismiss(id)
          },
        },
      ],
    })
  }

  const total = clockSeconds(phaseLengthMs(timer, settings))
  const progress = total === 0 ? 0 : Math.min(100, Math.max(0, ((total - remaining) / total) * 100))
  const isWork = phase === 'work'

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-800">
      <ToolHeader icon={Timer} title="Focus Timer" subtitle="A Pomodoro timer that keeps a record of your deep work." />

      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <section className="flex flex-col items-center gap-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <span
            aria-live="polite"
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              isWork ? 'bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400' : 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {PHASE_LABELS[phase]}
          </span>

          <div className="relative grid h-48 w-48 place-items-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
              <circle cx="50" cy="50" r="45" fill="none" stroke="#e2e8f0" strokeWidth="6" />
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke={isWork ? '#6366f1' : '#10b981'}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 45}
                strokeDashoffset={2 * Math.PI * 45 * (1 - progress / 100)}
              />
            </svg>
            <span className="text-4xl font-bold tabular-nums text-slate-800 dark:text-slate-100" aria-label="Time remaining">
              {clock}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleFocusTimer}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-white ${
                running ? 'bg-slate-600 hover:bg-slate-500' : 'bg-indigo-600 hover:bg-indigo-500'
              }`}
            >
              {running ? <Pause size={15} /> : <Play size={15} />}
              {running ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              onClick={resetFocusTimer}
              title={timerStatus(timer) === 'idle' ? 'Start a new cycle from the first focus block' : 'Put this phase back to full length'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RotateCcw size={15} />
              Reset
            </button>
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-500">
            {completedWork} of {settings.cyclesBeforeLong} focus session{settings.cyclesBeforeLong === 1 ? '' : 's'} done this cycle
          </p>
        </section>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Focus today', value: `${summary.todayMinutes}m` },
            { label: 'Sessions today', value: String(summary.todaySessions) },
            { label: 'Total hours', value: `${summary.totalHours}h` },
            { label: 'Day streak', value: `${summary.streak}d` },
          ].map((card) => (
            <div key={card.label} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-center shadow-sm">
              <p className="text-lg font-bold text-slate-800 dark:text-slate-100">{card.value}</p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500">{card.label}</p>
            </div>
          ))}
        </section>

        <section className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <NumberSetting settingKey="workMin" label="Focus min" />
          <NumberSetting settingKey="shortBreakMin" label="Short break" />
          <NumberSetting settingKey="longBreakMin" label="Long break" />
          <NumberSetting settingKey="cyclesBeforeLong" label="Cycles" />
          <label className="inline-flex items-center gap-1.5 pb-2 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              aria-label="Auto-start next phase"
              checked={settings.autoStart}
              onChange={(e) => updateSettings({ autoStart: e.target.checked })}
            />
            Auto-start
          </label>
          <label className="inline-flex items-center gap-1.5 pb-2 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={settings.playSound}
              onChange={(e) => {
                updateSettings({ playSound: e.target.checked })
                // Turned on mid-focus: start now (this click is the gesture browsers need for audio).
                if (e.target.checked && isFocusing(timer)) resumeSoundscape()
              }}
            />
            Play my soundscape during focus
          </label>
          <button
            type="button"
            onClick={clearHistory}
            disabled={sessions.length === 0}
            className="ml-auto pb-1 text-xs text-slate-400 dark:text-slate-500 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-slate-400"
          >
            Clear history
          </button>
        </section>
      </main>
    </div>
  )
}

export default FocusApp
