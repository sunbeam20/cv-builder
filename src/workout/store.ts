import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import {
  createExercise,
  emptyDraft,
  uid,
  type Workout,
  type WorkoutDraft,
  type WorkoutExercise,
} from './model'

export const STORAGE_KEY = 'workout-logger-v1'

const cleanNumber = (value: number): number => (Number.isFinite(value) ? Math.max(0, value) : 0)

interface WorkoutState {
  workouts: Workout[]
  /** The workout being logged; persisted so a reload or a discarded tab keeps it. */
  draft: WorkoutDraft
  addWorkout: (workout: Workout) => void
  updateWorkout: (id: string, patch: Partial<Pick<Workout, 'name' | 'note' | 'date'>>) => void
  removeWorkout: (id: string) => void
  /** Puts a deleted workout back where it was. */
  restoreWorkout: (workout: Workout, index?: number) => void

  setDraftDate: (date: string | null) => void
  setDraftName: (name: string) => void
  setDraftNote: (note: string) => void
  loadDraftTemplate: (name: string, exercises: string[]) => void
  addDraftExercise: (name: string) => void
  renameDraftExercise: (exerciseId: string, name: string) => void
  removeDraftExercise: (exerciseId: string) => void
  restoreDraftExercise: (exercise: WorkoutExercise, index: number) => void
  addDraftSet: (exerciseId: string) => void
  removeDraftSet: (exerciseId: string, index: number) => void
  updateDraftSet: (exerciseId: string, index: number, patch: { reps?: number; weight?: number }) => void
  clearDraft: () => void
  restoreDraft: (draft: WorkoutDraft) => void

  addExercise: (workoutId: string, name: string) => void
  removeExercise: (workoutId: string, exerciseId: string) => void
  addSet: (workoutId: string, exerciseId: string) => void
  removeSet: (workoutId: string, exerciseId: string, index: number) => void
  updateSet: (workoutId: string, exerciseId: string, index: number, patch: { reps?: number; weight?: number }) => void
  clearAll: () => void
}

export const useWorkoutStore = create<WorkoutState>()(
  persist(
    immer((set) => ({
      workouts: [],
      draft: emptyDraft(),
      addWorkout: (workout) =>
        set((state) => {
          state.workouts.unshift(workout)
          state.workouts.sort((a, b) => b.date.localeCompare(a.date))
        }),
      updateWorkout: (id, patch) =>
        set((state) => {
          const workout = state.workouts.find((item) => item.id === id)
          if (workout) Object.assign(workout, patch)
        }),
      removeWorkout: (id) =>
        set((state) => {
          const index = state.workouts.findIndex((item) => item.id === id)
          if (index !== -1) state.workouts.splice(index, 1)
        }),
      restoreWorkout: (workout, index = 0) =>
        set((state) => {
          if (state.workouts.some((item) => item.id === workout.id)) return
          state.workouts.splice(Math.max(0, Math.min(index, state.workouts.length)), 0, workout)
          // Stable sort: the original position survives unless the dates disagree.
          state.workouts.sort((a, b) => b.date.localeCompare(a.date))
        }),

      setDraftDate: (date) =>
        set((state) => {
          state.draft.date = date
        }),
      setDraftName: (name) =>
        set((state) => {
          state.draft.name = name
        }),
      setDraftNote: (note) =>
        set((state) => {
          state.draft.note = note
        }),
      loadDraftTemplate: (name, exercises) =>
        set((state) => {
          state.draft.name = name
          state.draft.exercises = exercises.map((exercise) => createExercise(exercise))
        }),
      addDraftExercise: (name) =>
        set((state) => {
          if (name.trim()) state.draft.exercises.push(createExercise(name))
        }),
      renameDraftExercise: (exerciseId, name) =>
        set((state) => {
          const exercise = state.draft.exercises.find((item) => item.id === exerciseId)
          if (exercise) exercise.name = name
        }),
      removeDraftExercise: (exerciseId) =>
        set((state) => {
          state.draft.exercises = state.draft.exercises.filter((item) => item.id !== exerciseId)
        }),
      restoreDraftExercise: (exercise, index) =>
        set((state) => {
          if (state.draft.exercises.some((item) => item.id === exercise.id)) return
          state.draft.exercises.splice(Math.max(0, Math.min(index, state.draft.exercises.length)), 0, exercise)
        }),
      addDraftSet: (exerciseId) =>
        set((state) => {
          const exercise = state.draft.exercises.find((item) => item.id === exerciseId)
          if (exercise) exercise.sets.push({ ...(exercise.sets.at(-1) ?? { reps: 10, weight: 0 }) })
        }),
      removeDraftSet: (exerciseId, index) =>
        set((state) => {
          const exercise = state.draft.exercises.find((item) => item.id === exerciseId)
          if (exercise && exercise.sets.length > 1) exercise.sets.splice(index, 1)
        }),
      updateDraftSet: (exerciseId, index, patch) =>
        set((state) => {
          const setItem = state.draft.exercises.find((item) => item.id === exerciseId)?.sets[index]
          if (!setItem) return
          if (patch.reps !== undefined) setItem.reps = cleanNumber(patch.reps)
          if (patch.weight !== undefined) setItem.weight = cleanNumber(patch.weight)
        }),
      clearDraft: () =>
        set((state) => {
          state.draft = emptyDraft()
        }),
      restoreDraft: (draft) =>
        set((state) => {
          state.draft = draft
        }),

      addExercise: (workoutId, name) =>
        set((state) => {
          const workout = state.workouts.find((item) => item.id === workoutId)
          if (!workout || !name.trim()) return
          const exercise: WorkoutExercise = { id: uid(), name: name.trim(), sets: [{ reps: 10, weight: 0 }] }
          workout.exercises.push(exercise)
        }),
      removeExercise: (workoutId, exerciseId) =>
        set((state) => {
          const workout = state.workouts.find((item) => item.id === workoutId)
          if (!workout) return
          workout.exercises = workout.exercises.filter((exercise) => exercise.id !== exerciseId)
        }),
      addSet: (workoutId, exerciseId) =>
        set((state) => {
          const exercise = state.workouts
            .find((item) => item.id === workoutId)
            ?.exercises.find((item) => item.id === exerciseId)
          if (exercise) exercise.sets.push({ ...(exercise.sets.at(-1) ?? { reps: 10, weight: 0 }) })
        }),
      removeSet: (workoutId, exerciseId, index) =>
        set((state) => {
          const exercise = state.workouts
            .find((item) => item.id === workoutId)
            ?.exercises.find((item) => item.id === exerciseId)
          if (exercise && exercise.sets.length > 1) exercise.sets.splice(index, 1)
        }),
      updateSet: (workoutId, exerciseId, index, patch) =>
        set((state) => {
          const setItem = state.workouts
            .find((item) => item.id === workoutId)
            ?.exercises.find((item) => item.id === exerciseId)?.sets[index]
          if (!setItem) return
          if (patch.reps !== undefined) setItem.reps = Math.max(0, patch.reps)
          if (patch.weight !== undefined) setItem.weight = Math.max(0, patch.weight)
        }),
      clearAll: () =>
        set((state) => {
          state.workouts = []
        }),
    })),
    { name: STORAGE_KEY, storage: createJSONStorage(() => localStorage), version: 1 },
  ),
)
