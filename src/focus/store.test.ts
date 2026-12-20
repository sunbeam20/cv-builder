import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEY, useFocusStore } from './store'
import { DEFAULT_SETTINGS, IDLE_TIMER, createSession } from './model'

const MIN = 60_000
const T0 = 1_000_000

beforeEach(() => {
  localStorage.clear()
  useFocusStore.setState({ sessions: [], settings: DEFAULT_SETTINGS, timer: IDLE_TIMER })
})

describe('focus store', () => {
  it('logs a finished focus block once, however often it ticks', () => {
    const { start, tick } = useFocusStore.getState()
    start(T0)
    expect(tick(T0 + 25 * MIN + 500)).toHaveLength(1)
    expect(tick(T0 + 25 * MIN + 1500)).toHaveLength(0)
    const { sessions, timer } = useFocusStore.getState()
    expect(sessions).toHaveLength(1)
    expect(sessions[0]).toMatchObject({ phase: 'work', minutes: 25, completedAt: new Date(T0 + 25 * MIN).toISOString() })
    expect(timer).toMatchObject({ phase: 'short', completedWork: 1, endsAt: null })
  })

  it('does not log breaks', () => {
    useFocusStore.setState({ timer: { ...IDLE_TIMER, phase: 'short' } })
    useFocusStore.getState().start(T0)
    useFocusStore.getState().tick(T0 + 5 * MIN)
    expect(useFocusStore.getState().sessions).toHaveLength(0)
    expect(useFocusStore.getState().timer.phase).toBe('work')
  })

  it('persists the countdown so it survives a reload', () => {
    useFocusStore.getState().start(T0)
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(saved.state.timer).toMatchObject({ phase: 'work', endsAt: T0 + 25 * MIN })
  })

  it('clears the history and puts it back on undo', () => {
    const old = [createSession('work', 25), createSession('work', 50)]
    useFocusStore.setState({ sessions: old })
    const removed = useFocusStore.getState().clearSessions()
    expect(removed).toEqual(old)
    expect(useFocusStore.getState().sessions).toEqual([])
    const fresh = createSession('work', 10)
    useFocusStore.setState({ sessions: [fresh] })
    useFocusStore.getState().restoreSessions(removed)
    useFocusStore.getState().restoreSessions(removed)
    expect(useFocusStore.getState().sessions).toEqual([...old, fresh])
  })

  it('upgrades a save from before the persisted timer and sound option', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        state: { sessions: [], settings: { workMin: 40, shortBreakMin: 5, longBreakMin: 15, cyclesBeforeLong: 4, autoStart: true } },
        version: 1,
      }),
    )
    await useFocusStore.persist.rehydrate()
    const { settings, timer } = useFocusStore.getState()
    expect(settings).toEqual({ ...DEFAULT_SETTINGS, workMin: 40, autoStart: true, playSound: false })
    expect(timer).toEqual(IDLE_TIMER)
  })
})
