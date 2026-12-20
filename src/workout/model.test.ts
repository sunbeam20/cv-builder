import { describe, expect, it } from 'vitest'
import {
  createExercise,
  createWorkout,
  exerciseHistory,
  exerciseVolume,
  formatSets,
  isPersonalBest,
  lastPerformance,
  personalBest,
  startOfWeek,
  summarise,
  weeklyVolume,
  workoutSets,
  workoutVolume,
  type Workout,
} from './model'
import { useWorkoutStore } from './store'

const workout = (date: string, exercises = [createExercise('Squat')]): Workout => ({
  ...createWorkout({ date, name: 'Legs' }),
  exercises,
})

describe('volume maths', () => {
  it('sums reps × weight for an exercise', () => {
    const exercise = { ...createExercise('Bench'), sets: [{ reps: 10, weight: 60 }, { reps: 8, weight: 70 }] }
    expect(exerciseVolume(exercise)).toBe(1160)
  })

  it('totals a workout', () => {
    const entry = workout('2026-03-10')
    entry.exercises = [
      { ...createExercise('A'), sets: [{ reps: 5, weight: 100 }] },
      { ...createExercise('B'), sets: [{ reps: 10, weight: 20 }, { reps: 10, weight: 20 }] },
    ]
    expect(workoutVolume(entry)).toBe(900)
    expect(workoutSets(entry)).toBe(3)
  })
})

describe('summarise', () => {
  it('counts workouts and this week', () => {
    const summary = summarise(
      [workout('2026-03-10'), workout('2026-03-09'), workout('2026-02-01')],
      new Date(2026, 2, 10, 12),
    )
    expect(summary.total).toBe(3)
    expect(summary.thisWeek).toBe(2)
  })

  it('accepts today as a local date key', () => {
    const summary = summarise([workout('2026-03-10'), workout('2026-03-04'), workout('2026-03-03')], '2026-03-10')
    expect(summary.thisWeek).toBe(2)
  })
})

describe('personalBest', () => {
  it('finds the heaviest set for an exercise', () => {
    const first = workout('2026-03-01')
    first.exercises = [{ ...createExercise('Deadlift'), sets: [{ reps: 5, weight: 120 }] }]
    const second = workout('2026-03-08')
    second.exercises = [{ ...createExercise('Deadlift'), sets: [{ reps: 3, weight: 140 }] }]
    expect(personalBest([first, second], 'deadlift')).toBe(140)
    expect(personalBest([first, second], 'Squat')).toBe(0)
    expect(personalBest([first, second], ' Deadlift ')).toBe(140)
  })
})

const lift = (date: string, name: string, sets: { reps: number; weight: number }[], createdAt?: string): Workout => {
  const entry = workout(date)
  entry.exercises = [{ ...createExercise(name), sets }]
  if (createdAt) entry.createdAt = createdAt
  return entry
}

describe('lastPerformance', () => {
  it('picks the latest date, then the latest saved on that date', () => {
    const history = [
      lift('2026-03-01', 'Row', [{ reps: 5, weight: 50 }]),
      lift('2026-03-08', 'Row', [{ reps: 8, weight: 55 }], '2026-03-08T08:00:00.000Z'),
      lift('2026-03-08', 'row', [{ reps: 6, weight: 60 }], '2026-03-08T18:00:00.000Z'),
      lift('2026-03-09', 'Squat', [{ reps: 5, weight: 100 }]),
    ]
    expect(lastPerformance(history, ' ROW')).toEqual({ date: '2026-03-08', sets: [{ reps: 6, weight: 60 }] })
    expect(lastPerformance(history, 'Press')).toBeNull()
    expect(lastPerformance(history, '  ')).toBeNull()
  })
})

describe('isPersonalBest', () => {
  it('needs history and a heavier set', () => {
    const history = exerciseHistory([lift('2026-03-01', 'Row', [{ reps: 5, weight: 50 }])], 'Row')
    expect(isPersonalBest(history, { reps: 1, weight: 52.5 })).toBe(true)
    expect(isPersonalBest(history, { reps: 12, weight: 50 })).toBe(false)
    expect(isPersonalBest(exerciseHistory([], 'Row'), { reps: 5, weight: 200 })).toBe(false)
  })
})

describe('formatSets', () => {
  it('groups identical consecutive sets', () => {
    expect(formatSets([{ reps: 8, weight: 60 }, { reps: 8, weight: 60 }, { reps: 8, weight: 60 }])).toBe('3 × 8 @ 60 kg')
    expect(formatSets([{ reps: 8, weight: 60 }, { reps: 6, weight: 62.5 }])).toBe('1 × 8 @ 60 kg, 1 × 6 @ 62.5 kg')
    expect(formatSets([{ reps: 12, weight: 0 }, { reps: 12, weight: 0 }])).toBe('2 × 12')
  })
})

describe('weeklyVolume', () => {
  it('buckets volume into Monday-start weeks ending this week', () => {
    expect(startOfWeek(new Date(2026, 11, 20)).getDate()).toBe(14)
    expect(startOfWeek(new Date(2026, 11, 14)).getDate()).toBe(14)
    const weeks = weeklyVolume(
      [
        lift('2026-12-14', 'Squat', [{ reps: 10, weight: 100 }]),
        lift('2026-12-20', 'Squat', [{ reps: 1, weight: 100 }]),
        lift('2026-12-13', 'Squat', [{ reps: 2, weight: 100 }]),
        lift('2026-10-25', 'Squat', [{ reps: 9, weight: 100 }]),
        lift('2026-12-21', 'Squat', [{ reps: 9, weight: 100 }]),
      ],
      '2026-12-20',
      8,
    )
    expect(weeks).toHaveLength(8)
    expect(weeks[0]!.start).toBe('2026-10-26')
    expect(weeks.at(-1)).toEqual({ start: '2026-12-14', volume: 1100, workouts: 2 })
    expect(weeks.at(-2)).toEqual({ start: '2026-12-07', volume: 200, workouts: 1 })
    expect(weeks.reduce((sum, week) => sum + week.volume, 0)).toBe(1300)
  })

  it('keeps whole weeks across a daylight-saving change', () => {
    const weeks = weeklyVolume([lift('2026-03-30', 'Squat', [{ reps: 1, weight: 10 }])], '2026-04-01', 2)
    expect(weeks.map((week) => week.start)).toEqual(['2026-03-23', '2026-03-30'])
    expect(weeks[1]!.volume).toBe(10)
  })
})

describe('workout store draft', () => {
  it('edits the draft, clamps set values, and restores a deleted workout in place', () => {
    useWorkoutStore.setState({ workouts: [] })
    const store = () => useWorkoutStore.getState()
    store().clearDraft()
    store().addDraftExercise('  ')
    store().addDraftExercise('Squat')
    const id = store().draft.exercises[0]!.id
    store().updateDraftSet(id, 0, { reps: -3, weight: Number('') })
    store().updateDraftSet(id, 0, { weight: Number.NaN })
    expect(store().draft.exercises).toHaveLength(1)
    expect(store().draft.exercises[0]!.sets[0]).toEqual({ reps: 0, weight: 0 })

    const a = lift('2026-03-10', 'A', [{ reps: 1, weight: 1 }])
    const b = lift('2026-03-10', 'B', [{ reps: 1, weight: 1 }])
    const c = lift('2026-03-01', 'C', [{ reps: 1, weight: 1 }])
    useWorkoutStore.setState({ workouts: [a, b, c] })
    store().removeWorkout(b.id)
    store().restoreWorkout(b, 1)
    store().restoreWorkout(b, 1)
    expect(store().workouts.map((item) => item.id)).toEqual([a.id, b.id, c.id])
  })
})

describe('createExercise', () => {
  it('starts with a single default set', () => {
    expect(createExercise('Row').sets).toHaveLength(1)
  })
})
