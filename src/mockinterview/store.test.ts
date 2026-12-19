import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEY, useMockInterviewStore } from './store'
import { HISTORY_LIMIT, MOCK_INTERVIEW_STORAGE_KEY, localDayKey, readMockInterviewSummary, type Attempt } from './model'

const attempt = (score: number, date = new Date()): Attempt => ({
  id: `a-${score}-${date.getTime()}`,
  question: 'Why do you want to work here?',
  score,
  wpm: 140,
  fillers: 2,
  date: date.toISOString(),
})

beforeEach(() => {
  localStorage.clear()
  useMockInterviewStore.setState({ attempts: [], days: [] })
})

describe('useMockInterviewStore', () => {
  it('uses the shared storage key', () => {
    expect(STORAGE_KEY).toBe('mock-interview-v1')
    expect(STORAGE_KEY).toBe(MOCK_INTERVIEW_STORAGE_KEY)
  })

  it('records attempts newest first and marks the practice day', () => {
    const today = new Date()
    useMockInterviewStore.getState().recordAttempt(attempt(40, today))
    useMockInterviewStore.getState().recordAttempt(attempt(70, today))
    const { attempts, days } = useMockInterviewStore.getState()
    expect(attempts.map((item) => item.score)).toEqual([70, 40])
    expect(days).toEqual([localDayKey(today)])
  })

  it('keeps only the last 30 attempts', () => {
    for (let index = 0; index < HISTORY_LIMIT + 3; index += 1) {
      useMockInterviewStore.getState().recordAttempt(attempt(index))
    }
    const { attempts } = useMockInterviewStore.getState()
    expect(attempts).toHaveLength(HISTORY_LIMIT)
    expect(attempts[0]?.score).toBe(HISTORY_LIMIT + 2)
  })

  it('persists only the history, in the shape the summary reader expects', () => {
    useMockInterviewStore.getState().recordAttempt(attempt(82))
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(stored.version).toBe(1)
    expect(Object.keys(stored.state).sort()).toEqual(['attempts', 'days'])
    expect(readMockInterviewSummary(localStorage)).toMatchObject({ attempts: 1, bestScore: 82, lastScore: 82, streak: 1 })
  })

  it('clears the history', () => {
    useMockInterviewStore.getState().recordAttempt(attempt(55))
    useMockInterviewStore.getState().clearHistory()
    expect(useMockInterviewStore.getState()).toMatchObject({ attempts: [], days: [] })
    expect(readMockInterviewSummary(localStorage)).toBeNull()
  })

  it('cleans up corrupt saved data on rehydrate', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { attempts: [{ score: 'x' }, attempt(64)], days: 'nope' }, version: 1 }),
    )
    await useMockInterviewStore.persist.rehydrate()
    const { attempts, days } = useMockInterviewStore.getState()
    expect(attempts.map((item) => item.score)).toEqual([64])
    expect(days).toEqual([])
  })
})
