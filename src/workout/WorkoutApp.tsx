import { useMemo, useState } from 'react'
import { Dumbbell, Plus, Trash2, X } from 'lucide-react'
import { ToolHeader } from '../components/ui/ToolHeader'
import { toast, useToastStore } from '../lib/toast'
import { localDateKey, useToday } from '../lib/useToday'
import { useWorkoutStore } from './store'
import { WeeklyVolumeChart } from './WeeklyVolumeChart'
import {
  WORKOUT_TEMPLATES,
  createWorkout,
  exerciseHistory,
  formatSets,
  formatShortDate,
  isDraftEmpty,
  isPersonalBest,
  sortByDateDesc,
  summarise,
  weeklyVolume,
  workoutSets,
  workoutVolume,
  type ExerciseHistory,
  type Workout,
  type WorkoutExercise,
} from './model'

const inputClass =
  'rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500'
const smallInput =
  'rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-sm text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500'

/** Store actions are stable; read them where they are used. */
const store = () => useWorkoutStore.getState()

const offerUndo = (message: string, undo: () => void) => {
  const id = useToastStore.getState().push({
    message,
    description: 'You can undo this for a few seconds.',
    variant: 'info',
    duration: 6000,
    actions: [
      {
        label: 'Undo',
        primary: true,
        onClick: () => {
          toast.dismiss(id)
          undo()
        },
      },
    ],
  })
}

function ExerciseCard({ exercise, history }: { exercise: WorkoutExercise; history: ExerciseHistory }) {
  const label = exercise.name.trim() || 'Exercise'

  const remove = () => {
    const index = store().draft.exercises.findIndex((item) => item.id === exercise.id)
    store().removeDraftExercise(exercise.id)
    offerUndo(`Removed ${label}`, () => store().restoreDraftExercise(exercise, index))
  }

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5">
      <div className="flex items-center gap-2">
        <input
          aria-label="Exercise name"
          className={`${inputClass} flex-1`}
          value={exercise.name}
          onChange={(e) => store().renameDraftExercise(exercise.id, e.target.value)}
        />
        <button
          type="button"
          aria-label={`Remove ${label}`}
          onClick={remove}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-500 hover:border-red-300 hover:text-red-600 dark:hover:text-red-400"
        >
          <X size={14} />
        </button>
      </div>
      {history.last ? (
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          Last time: {formatSets(history.last.sets)}
          <span className="text-slate-400 dark:text-slate-500">
            {' '}
            ({formatShortDate(history.last.date)}){history.best > 0 ? ` · best ${history.best} kg` : ''}
          </span>
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {exercise.sets.map((set, index) => {
          const pb = isPersonalBest(history, set)
          return (
            <div
              key={index}
              className="inline-flex items-center gap-1 rounded-md bg-white dark:bg-slate-900 py-0.5 pl-2 text-xs text-slate-500 dark:text-slate-400"
            >
              <input
                aria-label={`${label} set ${index + 1} reps`}
                type="number"
                inputMode="numeric"
                min={0}
                className={`${smallInput} w-16`}
                value={set.reps}
                onChange={(e) => store().updateDraftSet(exercise.id, index, { reps: Number(e.target.value) })}
              />
              <span aria-hidden="true">reps ×</span>
              <input
                aria-label={`${label} set ${index + 1} weight in kg`}
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                className={`${smallInput} w-20`}
                value={set.weight}
                onChange={(e) => store().updateDraftSet(exercise.id, index, { weight: Number(e.target.value) })}
              />
              <span aria-hidden="true">kg</span>
              {pb ? (
                <span
                  title={`Heavier than your best of ${history.best} kg`}
                  className="rounded-full bg-amber-100 dark:bg-amber-950 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
                >
                  <span aria-hidden="true">PB</span>
                  <span className="sr-only">New personal best</span>
                </span>
              ) : null}
              <button
                type="button"
                aria-label={`Remove set ${index + 1} of ${label}`}
                disabled={exercise.sets.length <= 1}
                onClick={() => store().removeDraftSet(exercise.id, index)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 dark:text-slate-500 hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-600 dark:hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-slate-400"
              >
                <X size={14} />
              </button>
            </div>
          )
        })}
        <button
          type="button"
          aria-label={`Add a set to ${label}`}
          onClick={() => store().addDraftSet(exercise.id)}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-dashed border-slate-300 dark:border-slate-600 px-2 text-xs text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-900"
        >
          <Plus size={12} /> set
        </button>
      </div>
    </div>
  )
}

export function WorkoutApp() {
  const workouts = useWorkoutStore((s) => s.workouts)
  const draft = useWorkoutStore((s) => s.draft)

  const today = useToday()
  // draft.date is null while the form follows today, so it rolls over at midnight.
  const date = draft.date ?? today
  const [newExercise, setNewExercise] = useState('')

  const summary = useMemo(() => summarise(workouts, today), [workouts, today])
  const sorted = useMemo(() => sortByDateDesc(workouts), [workouts])
  const weeks = useMemo(() => weeklyVolume(workouts, today, 8), [workouts, today])
  const hasRecentVolume = weeks.some((week) => week.volume > 0)

  const pickDate = (value: string) => store().setDraftDate(value === localDateKey() ? null : value)

  const applyTemplate = (templateName: string) => {
    const template = WORKOUT_TEMPLATES.find((item) => item.name === templateName)
    if (!template) return
    const previous = store().draft
    store().loadDraftTemplate(template.name, template.exercises)
    if (previous.exercises.length > 0) {
      offerUndo(`Replaced your exercises with ${template.name}`, () => store().restoreDraft(previous))
    }
  }

  const addExercise = (exerciseName: string) => {
    if (!exerciseName.trim()) return
    store().addDraftExercise(exerciseName)
    setNewExercise('')
  }

  const save = () => {
    if (draft.exercises.length === 0) {
      toast.error('Add at least one exercise')
      return
    }
    const target = draft.date ?? localDateKey()
    if (!target) {
      toast.error('Pick a date first')
      return
    }
    const exercises = draft.exercises.map((exercise) => ({
      ...exercise,
      name: exercise.name.trim() || 'Exercise',
      sets: exercise.sets.map((set) => ({ ...set })),
    }))
    store().addWorkout(createWorkout({ date: target, name: draft.name || 'Workout', exercises, note: draft.note }))
    store().clearDraft()
    toast.success('Workout saved')
  }

  const discard = () => {
    const previous = store().draft
    store().clearDraft()
    offerUndo('Workout discarded', () => store().restoreDraft(previous))
  }

  const deleteWorkout = (workout: Workout) => {
    const index = store().workouts.findIndex((item) => item.id === workout.id)
    store().removeWorkout(workout.id)
    offerUndo(`Deleted ${workout.name} on ${workout.date}`, () => store().restoreWorkout(workout, index))
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-800">
      <ToolHeader icon={Dumbbell} title="Workout Logger" subtitle="Record your workouts and watch your progress add up." />

      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
        <section
          aria-label="Current workout"
          className="flex flex-col gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              Date
              <input aria-label="Date" type="date" className={inputClass} value={date} onChange={(e) => pickDate(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              Workout
              <input
                aria-label="Workout name"
                className={`${inputClass} w-44`}
                value={draft.name}
                placeholder="Push day"
                onChange={(e) => store().setDraftName(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {WORKOUT_TEMPLATES.map((template) => (
                <button
                  key={template.name}
                  type="button"
                  onClick={() => applyTemplate(template.name)}
                  className="rounded-full border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {template.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {draft.exercises.map((exercise) => (
              <ExerciseCard key={exercise.id} exercise={exercise} history={exerciseHistory(workouts, exercise.name)} />
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              Add exercise
              <input
                aria-label="Add exercise"
                className={inputClass}
                value={newExercise}
                placeholder="Squat"
                onChange={(e) => setNewExercise(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addExercise(newExercise)}
              />
            </label>
            <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              Note
              <input
                aria-label="Workout note"
                className={inputClass}
                value={draft.note}
                onChange={(e) => store().setDraftNote(e.target.value)}
              />
            </label>
            <button
              type="button"
              onClick={() => addExercise(newExercise)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus size={15} /> Exercise
            </button>
            {isDraftEmpty(draft) ? null : (
              <button
                type="button"
                onClick={discard}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-500 dark:text-slate-400 hover:border-red-300 hover:text-red-600 dark:hover:text-red-400"
              >
                Discard
              </button>
            )}
            <button
              type="button"
              onClick={save}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              Save workout
            </button>
          </div>
        </section>

        {summary.total > 0 ? (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Workouts', value: String(summary.total) },
              { label: 'Last 7 days', value: String(summary.thisWeek) },
              { label: 'Total sets', value: String(summary.totalSets) },
              { label: 'Avg volume', value: `${summary.averageVolume.toLocaleString()} kg` },
            ].map((card) => (
              <div key={card.label} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-sm">
                <p className="text-lg font-bold text-slate-800 dark:text-slate-100">{card.value}</p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500">{card.label}</p>
              </div>
            ))}
          </section>
        ) : null}

        {hasRecentVolume ? <WeeklyVolumeChart weeks={weeks} /> : null}

        <section className="flex flex-col gap-2">
          {sorted.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-400 dark:text-slate-500">
              No workouts yet. Pick a template or add an exercise to get started.
            </p>
          ) : (
            sorted.map((workout) => (
              <div key={workout.id} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-sm">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{workout.name}</span>
                  <span className="text-xs text-slate-400 dark:text-slate-500">{workout.date}</span>
                  <span className="rounded-full bg-indigo-50 dark:bg-indigo-950 px-2 py-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    {workoutSets(workout)} sets
                  </span>
                  <span className="text-xs text-slate-400 dark:text-slate-500">{workoutVolume(workout).toLocaleString()} kg</span>
                  <button
                    type="button"
                    aria-label={`Delete ${workout.name} on ${workout.date}`}
                    onClick={() => deleteWorkout(workout)}
                    className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:border-red-300 hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {workout.exercises.map((exercise) => (
                    <span key={exercise.id}>
                      {exercise.name}: {formatSets(exercise.sets)}
                    </span>
                  ))}
                </div>
                {workout.note ? <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{workout.note}</p> : null}
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  )
}

export default WorkoutApp
