import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { WorkoutApp } from './WorkoutApp'
import { STORAGE_KEY, useWorkoutStore } from './store'
import { createExercise, createWorkout, emptyDraft, type Workout } from './model'
import { useToastStore } from '../lib/toast'

const seedWorkout = (date: string, exercise: string, sets: { reps: number; weight: number }[]): Workout => {
  const workout = createWorkout({ date, name: 'Push', exercises: [{ ...createExercise(exercise), sets }] })
  useWorkoutStore.getState().addWorkout(workout)
  return workout
}

const clickUndo = () => {
  const undo = useToastStore.getState().toasts.at(-1)!.actions.find((action) => action.label === 'Undo')!
  act(() => undo.onClick!())
}

const addExercise = (name: string) => {
  fireEvent.change(screen.getByLabelText('Add exercise'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: /^Exercise$/i }))
}

beforeEach(() => {
  localStorage.clear()
  useWorkoutStore.setState({ workouts: [], draft: emptyDraft() })
  useToastStore.setState({ toasts: [] })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('WorkoutApp', () => {
  it('prompts when empty and requires an exercise', () => {
    render(<WorkoutApp />)
    expect(screen.getByText(/No workouts yet/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Save workout/i }))
    expect(screen.getByText(/No workouts yet/i)).toBeInTheDocument()
  })

  it('loads a template and saves a workout', () => {
    render(<WorkoutApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Push' }))
    expect(screen.getAllByLabelText('Exercise name')).toHaveLength(4)
    fireEvent.click(screen.getByRole('button', { name: /Save workout/i }))
    expect(screen.getByText(/Avg volume/i)).toBeInTheDocument()
    expect(screen.queryAllByLabelText('Exercise name')).toHaveLength(0)
  })

  it('adds a custom exercise', () => {
    render(<WorkoutApp />)
    addExercise('Pull-up')
    expect(screen.getByDisplayValue('Pull-up')).toBeInTheDocument()
  })

  it('labels the set row as reps then kg, with a real remove-set button', () => {
    render(<WorkoutApp />)
    addExercise('Squat')
    expect(screen.getByLabelText('Squat set 1 reps')).toHaveValue(10)
    expect(screen.getByLabelText('Squat set 1 weight in kg')).toHaveValue(0)
    const row = screen.getByLabelText('Squat set 1 reps').parentElement!
    expect(row).toHaveTextContent(/reps ×\s*kg/)
    expect(screen.getByRole('button', { name: 'Remove set 1 of Squat' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Add a set to Squat' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove set 2 of Squat' }))
    expect(screen.queryByLabelText('Squat set 2 reps')).not.toBeInTheDocument()
  })

  it('keeps the workout in progress across a reload', async () => {
    const { unmount } = render(<WorkoutApp />)
    addExercise('Deadlift')
    fireEvent.change(screen.getByLabelText('Deadlift set 1 weight in kg'), { target: { value: '140' } })
    unmount()
    const saved = localStorage.getItem(STORAGE_KEY)!
    expect(JSON.parse(saved).state.draft.exercises[0].sets[0].weight).toBe(140)

    // Simulate a fresh page: wipe memory, then load from storage again.
    useWorkoutStore.setState({ draft: emptyDraft() })
    localStorage.setItem(STORAGE_KEY, saved)
    await act(() => useWorkoutStore.persist.rehydrate())
    render(<WorkoutApp />)
    expect(screen.getByDisplayValue('Deadlift')).toBeInTheDocument()
    expect(screen.getByLabelText('Deadlift set 1 weight in kg')).toHaveValue(140)
  })

  it('discards the workout in progress, with undo', () => {
    render(<WorkoutApp />)
    addExercise('Row')
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
    expect(screen.queryByDisplayValue('Row')).not.toBeInTheDocument()
    clickUndo()
    expect(screen.getByDisplayValue('Row')).toBeInTheDocument()
  })

  it('undoes removing an exercise from the workout in progress', () => {
    render(<WorkoutApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Pull' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Pull-up' }))
    expect(screen.queryByDisplayValue('Pull-up')).not.toBeInTheDocument()
    clickUndo()
    expect(screen.getAllByLabelText('Exercise name').map((input) => (input as HTMLInputElement).value)).toEqual([
      'Deadlift',
      'Pull-up',
      'Barbell row',
      'Biceps curl',
    ])
  })

  it('undoes deleting a saved workout, restoring it exactly', () => {
    const original = seedWorkout('2026-03-10', 'Bench press', [{ reps: 5, weight: 80 }])
    render(<WorkoutApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete Push on 2026-03-10' }))
    expect(useWorkoutStore.getState().workouts).toHaveLength(0)
    clickUndo()
    expect(useWorkoutStore.getState().workouts).toEqual([original])
  })

  it('moves the date to the new day at midnight and saves under it', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 50))
    render(<WorkoutApp />)
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-20')
    addExercise('Squat')
    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-21')
    fireEvent.click(screen.getByRole('button', { name: /Save workout/i }))
    expect(useWorkoutStore.getState().workouts.map((workout) => workout.date)).toEqual(['2026-12-21'])
  })

  it('saves under the current day even before the clock tick catches up', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 50))
    render(<WorkoutApp />)
    addExercise('Squat')
    vi.setSystemTime(new Date(2026, 11, 21, 0, 0, 5))
    fireEvent.click(screen.getByRole('button', { name: /Save workout/i }))
    expect(useWorkoutStore.getState().workouts.map((workout) => workout.date)).toEqual(['2026-12-21'])
  })

  it('keeps a date the user picked when the day rolls over', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 50))
    render(<WorkoutApp />)
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-18' } })
    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-18')
  })

  it('shows last time and flags a set that beats the personal best', () => {
    seedWorkout('2026-03-01', 'Bench press', [{ reps: 5, weight: 70 }])
    seedWorkout('2026-03-08', 'Bench press', [
      { reps: 8, weight: 60 },
      { reps: 8, weight: 60 },
      { reps: 8, weight: 60 },
    ])
    render(<WorkoutApp />)
    addExercise('bench press ')
    expect(screen.getByText(/Last time: 3 × 8 @ 60 kg/)).toBeInTheDocument()
    expect(screen.getByText(/best 70 kg/)).toBeInTheDocument()
    expect(screen.queryByText('New personal best')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('bench press set 1 weight in kg'), { target: { value: '72.5' } })
    expect(screen.getByText('New personal best')).toBeInTheDocument()

    addExercise('Brand new lift')
    expect(screen.getAllByText(/Last time/)).toHaveLength(1)
  })

  it('charts weekly volume for recent weeks', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 20, 12)) // Sunday; the current week starts Mon 14 Dec
    seedWorkout('2026-12-15', 'Squat', [{ reps: 10, weight: 100 }])
    seedWorkout('2026-12-08', 'Squat', [{ reps: 5, weight: 100 }])
    seedWorkout('2026-01-01', 'Squat', [{ reps: 5, weight: 100 }])
    render(<WorkoutApp />)
    const table = screen.getByRole('table', { name: 'Weekly training volume' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(8)
    expect(rows.at(-1)).toHaveTextContent(/Dec 14\s*1,000\s*1/)
    expect(rows.at(-2)).toHaveTextContent(/Dec 7\s*500\s*1/)
    expect(rows[0]).toHaveTextContent(/Oct 26\s*0\s*0/)
  })
})
