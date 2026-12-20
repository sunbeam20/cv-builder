export interface WorkoutSet {
  reps: number
  weight: number
}

export interface WorkoutExercise {
  id: string
  name: string
  sets: WorkoutSet[]
}

export interface Workout {
  id: string
  /** YYYY-MM-DD */
  date: string
  name: string
  exercises: WorkoutExercise[]
  note: string
  createdAt: string
}

export const WORKOUT_TEMPLATES: { name: string; exercises: string[] }[] = [
  { name: 'Push', exercises: ['Bench press', 'Overhead press', 'Incline press', 'Triceps pushdown'] },
  { name: 'Pull', exercises: ['Deadlift', 'Pull-up', 'Barbell row', 'Biceps curl'] },
  { name: 'Legs', exercises: ['Squat', 'Romanian deadlift', 'Leg press', 'Calf raise'] },
  { name: 'Full body', exercises: ['Squat', 'Bench press', 'Barbell row', 'Plank'] },
]

export const dateKey = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Local midnight for a YYYY-MM-DD key (`new Date('YYYY-MM-DD')` would be UTC). */
export const parseDateKey = (key: string): Date => {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year || 1970, (month || 1) - 1, day || 1)
}

const toDate = (value: Date | string): Date => (typeof value === 'string' ? parseDateKey(value) : value)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Dec 14" for a YYYY-MM-DD key. */
export const formatShortDate = (key: string): string => {
  const date = parseDateKey(key)
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`
}

export const addDays = (date: Date, days: number): Date => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export const uid = (): string => Math.random().toString(36).slice(2, 11)

export const exerciseVolume = (exercise: WorkoutExercise): number =>
  exercise.sets.reduce((sum, set) => sum + set.reps * set.weight, 0)

export const workoutVolume = (workout: Workout): number =>
  workout.exercises.reduce((sum, exercise) => sum + exerciseVolume(exercise), 0)

export const workoutSets = (workout: Workout): number =>
  workout.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0)

export const sortByDateDesc = (workouts: Workout[]): Workout[] =>
  [...workouts].sort((a, b) => b.date.localeCompare(a.date))

export const createExercise = (name: string): WorkoutExercise => ({
  id: uid(),
  name: name.trim(),
  sets: [{ reps: 10, weight: 0 }],
})

export const createWorkout = (input: {
  date: string
  name: string
  exercises?: WorkoutExercise[]
  note?: string
}): Workout => ({
  id: uid(),
  date: input.date,
  name: input.name.trim() || 'Workout',
  exercises: input.exercises ?? [],
  note: input.note?.trim() ?? '',
  createdAt: new Date().toISOString(),
})

export interface WorkoutSummary {
  total: number
  thisWeek: number
  totalVolume: number
  totalSets: number
  averageVolume: number
}

/** `today` may be a Date or a local YYYY-MM-DD key (as from `useToday`). */
export function summarise(workouts: Workout[], todayInput: Date | string = new Date()): WorkoutSummary {
  const today = toDate(todayInput)
  const weekStart = dateKey(addDays(today, -6))
  const totalVolume = workouts.reduce((sum, workout) => sum + workoutVolume(workout), 0)
  return {
    total: workouts.length,
    thisWeek: workouts.filter((workout) => workout.date >= weekStart && workout.date <= dateKey(today)).length,
    totalVolume,
    totalSets: workouts.reduce((sum, workout) => sum + workoutSets(workout), 0),
    averageVolume: workouts.length ? Math.round(totalVolume / workouts.length) : 0,
  }
}

/** Exercise names match ignoring case and surrounding spaces. */
export const sameExercise = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase()

/** Personal best weight logged for a given exercise name. */
export function personalBest(workouts: Workout[], exerciseName: string): number {
  let best = 0
  for (const workout of workouts) {
    for (const exercise of workout.exercises) {
      if (!sameExercise(exercise.name, exerciseName)) continue
      for (const set of exercise.sets) best = Math.max(best, set.weight)
    }
  }
  return best
}

export interface Performance {
  date: string
  sets: WorkoutSet[]
}

/** The most recent saved sets for an exercise (latest date, then latest saved). */
export function lastPerformance(workouts: Workout[], exerciseName: string): Performance | null {
  if (!exerciseName.trim()) return null
  let found: { workout: Workout; sets: WorkoutSet[] } | null = null
  for (const workout of workouts) {
    const exercise = workout.exercises.find((item) => sameExercise(item.name, exerciseName))
    if (!exercise || exercise.sets.length === 0) continue
    const newer =
      !found ||
      workout.date > found.workout.date ||
      (workout.date === found.workout.date && workout.createdAt > found.workout.createdAt)
    if (newer) found = { workout, sets: exercise.sets }
  }
  return found ? { date: found.workout.date, sets: found.sets } : null
}

export interface ExerciseHistory {
  last: Performance | null
  /** Heaviest weight ever saved for the exercise (0 if none). */
  best: number
}

export const exerciseHistory = (workouts: Workout[], exerciseName: string): ExerciseHistory => ({
  last: lastPerformance(workouts, exerciseName),
  best: personalBest(workouts, exerciseName),
})

/** A set is a PB when the exercise has history and the set is heavier than anything saved. */
export const isPersonalBest = (history: ExerciseHistory, set: WorkoutSet): boolean =>
  history.last !== null && set.weight > history.best

/** "3 × 8 @ 60 kg", grouping identical consecutive sets: "2 × 8 @ 60 kg, 1 × 6 @ 65 kg". */
export function formatSets(sets: WorkoutSet[]): string {
  const groups: { count: number; reps: number; weight: number }[] = []
  for (const set of sets) {
    const last = groups.at(-1)
    if (last && last.reps === set.reps && last.weight === set.weight) last.count += 1
    else groups.push({ count: 1, reps: set.reps, weight: set.weight })
  }
  return groups
    .map(({ count, reps, weight }) => `${count} × ${reps}${weight > 0 ? ` @ ${weight} kg` : ''}`)
    .join(', ')
}

/** Monday of the week containing `date`, at local midnight. */
export const startOfWeek = (date: Date): Date => {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  return start
}

export interface WeekVolume {
  /** Monday of the week, YYYY-MM-DD. */
  start: string
  volume: number
  workouts: number
}

/** Total volume per Monday-start week, oldest first, ending with the current week. */
export function weeklyVolume(workouts: Workout[], todayInput: Date | string = new Date(), weeks = 8): WeekVolume[] {
  const first = addDays(startOfWeek(toDate(todayInput)), -7 * (weeks - 1))
  const buckets: WeekVolume[] = Array.from({ length: weeks }, (_, index) => ({
    start: dateKey(addDays(first, 7 * index)),
    volume: 0,
    workouts: 0,
  }))
  for (const workout of workouts) {
    // Round so a DST change (23h or 25h day) still counts whole days.
    const days = Math.round((parseDateKey(workout.date).getTime() - first.getTime()) / 86_400_000)
    const bucket = days >= 0 ? buckets[Math.floor(days / 7)] : undefined
    if (!bucket) continue
    bucket.volume += workoutVolume(workout)
    bucket.workouts += 1
  }
  return buckets
}

/** The workout being logged, kept in the store so it survives reloads. */
export interface WorkoutDraft {
  /** A date the user picked, or null to follow today. */
  date: string | null
  name: string
  note: string
  exercises: WorkoutExercise[]
}

export const emptyDraft = (): WorkoutDraft => ({ date: null, name: '', note: '', exercises: [] })

export const isDraftEmpty = (draft: WorkoutDraft): boolean =>
  draft.date === null && !draft.name.trim() && !draft.note.trim() && draft.exercises.length === 0
