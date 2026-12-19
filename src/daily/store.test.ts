import { beforeEach, describe, expect, it } from 'vitest'
import { readDailyProgress, STORAGE_KEY, useDailyStore } from './store'

const JAN_1 = new Date(2027, 0, 1, 12) // puzzle #12

const memoryStorage = (value: string | null) => ({ getItem: (key: string) => (key === STORAGE_KEY ? value : null) })

const persisted = (history: unknown) => JSON.stringify({ state: { history, draft: { date: '', text: '' }, practice: { played: 0, best: 0 } }, version: 1 })

beforeEach(() => {
  localStorage.clear()
  useDailyStore.setState({ history: [], draft: { date: '', text: '' }, practice: { played: 0, best: 0 } })
})

describe('useDailyStore', () => {
  it('uses the agreed storage key', () => {
    expect(STORAGE_KEY).toBe('bullet-challenge-v1')
  })

  it('locks a day after one submission', () => {
    const { submitDaily } = useDailyStore.getState()
    expect(submitDaily({ date: '2027-01-01', number: 12, score: 86, text: 'first' })).toBe(true)
    expect(submitDaily({ date: '2027-01-01', number: 12, score: 99, text: 'second' })).toBe(false)
    expect(useDailyStore.getState().history).toEqual([{ date: '2027-01-01', number: 12, score: 86, text: 'first' }])
  })

  it('keeps history sorted, clamps scores and rejects bad dates', () => {
    const { submitDaily } = useDailyStore.getState()
    submitDaily({ date: '2027-01-03', number: 14, score: 120, text: 'c' })
    submitDaily({ date: '2027-01-02', number: 13, score: -4, text: 'b' })
    expect(submitDaily({ date: 'today', number: 1, score: 50, text: 'x' })).toBe(false)
    expect(useDailyStore.getState().history.map((entry) => [entry.date, entry.score])).toEqual([
      ['2027-01-02', 0],
      ['2027-01-03', 100],
    ])
  })

  it("clears today's draft after submitting", () => {
    const { setDraft, submitDaily } = useDailyStore.getState()
    setDraft('2027-01-01', 'Cut costs 10%')
    submitDaily({ date: '2027-01-01', number: 12, score: 40, text: 'Cut costs 10%' })
    expect(useDailyStore.getState().draft).toEqual({ date: '', text: '' })
  })

  it('tracks practice without touching the daily history', () => {
    const { recordPractice } = useDailyStore.getState()
    recordPractice(64)
    recordPractice(91)
    recordPractice(30)
    expect(useDailyStore.getState().practice).toEqual({ played: 3, best: 91 })
    expect(useDailyStore.getState().history).toEqual([])
  })

  it('persists in the zustand { state, version } shape', () => {
    useDailyStore.getState().submitDaily({ date: '2027-01-01', number: 12, score: 86, text: 'hi' })
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!)
    expect(saved.version).toBe(1)
    expect(saved.state.history).toEqual([{ date: '2027-01-01', number: 12, score: 86, text: 'hi' }])
    expect(saved.state).not.toHaveProperty('submitDaily')
  })

  it('sanitises tampered storage on rehydrate', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { history: [{ date: '2027-01-01', number: 12, score: 500, text: 7 }, 'junk'], draft: 3, practice: { played: -2, best: 'x' } }, version: 1 }),
    )
    await useDailyStore.persist.rehydrate()
    const state = useDailyStore.getState()
    expect(state.history).toEqual([{ date: '2027-01-01', number: 12, score: 100, text: '' }])
    expect(state.draft).toEqual({ date: '', text: '' })
    expect(state.practice).toEqual({ played: 0, best: 0 })
  })
})

describe('readDailyProgress', () => {
  it("still returns today's number when nothing is stored yet", () => {
    expect(readDailyProgress(memoryStorage(null), JAN_1)).toEqual({ number: 12, playedToday: false, todayScore: null, streak: 0 })
  })

  it('reports a played day and the streak', () => {
    const raw = persisted([
      { date: '2026-12-30', number: 10, score: 70, text: '' },
      { date: '2026-12-31', number: 11, score: 80, text: '' },
      { date: '2027-01-01', number: 12, score: 86, text: '' },
    ])
    expect(readDailyProgress(memoryStorage(raw), JAN_1)).toEqual({ number: 12, playedToday: true, todayScore: 86, streak: 3 })
  })

  it('keeps yesterday’s streak alive before today is played', () => {
    const raw = persisted([
      { date: '2026-12-30', number: 10, score: 70, text: '' },
      { date: '2026-12-31', number: 11, score: 80, text: '' },
    ])
    expect(readDailyProgress(memoryStorage(raw), JAN_1)).toEqual({ number: 12, playedToday: false, todayScore: null, streak: 2 })
  })

  it('resets the streak after a gap', () => {
    const raw = persisted([{ date: '2026-12-29', number: 9, score: 70, text: '' }])
    expect(readDailyProgress(memoryStorage(raw), JAN_1)?.streak).toBe(0)
  })

  it('returns null for unreadable JSON or the wrong shape', () => {
    for (const raw of ['{not json', 'null', '[]', '42', '"text"', JSON.stringify({ version: 1 }), JSON.stringify({ state: 'oops' })]) {
      expect(readDailyProgress(memoryStorage(raw), JAN_1), raw).toBeNull()
    }
  })

  it('treats a missing or broken history as no plays, and skips bad entries', () => {
    expect(readDailyProgress(memoryStorage(JSON.stringify({ state: {}, version: 1 })), JAN_1)).toEqual({ number: 12, playedToday: false, todayScore: null, streak: 0 })
    expect(readDailyProgress(memoryStorage(persisted('lots')), JAN_1)?.streak).toBe(0)
    const raw = persisted([{ date: '2027-01-01', score: 'NaN' }, { date: '2027-01-01', number: 12, score: 64, text: 'ok' }, null])
    expect(readDailyProgress(memoryStorage(raw), JAN_1)).toEqual({ number: 12, playedToday: true, todayScore: 64, streak: 1 })
  })

  it('returns null when storage throws or is unavailable', () => {
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError')
      },
    }
    expect(readDailyProgress(throwing, JAN_1)).toBeNull()
    expect(readDailyProgress(null, JAN_1)).toBeNull()
  })

  it('reads localStorage by default', () => {
    useDailyStore.getState().submitDaily({ date: '2027-01-01', number: 12, score: 77, text: 'x' })
    expect(readDailyProgress(undefined, JAN_1)).toEqual({ number: 12, playedToday: true, todayScore: 77, streak: 1 })
    expect(readDailyProgress()?.number).toBeTypeOf('number')
  })

  it('reports pre-launch days as number 0 or below', () => {
    expect(readDailyProgress(memoryStorage(null), new Date(2026, 11, 20, 9))?.number).toBe(0)
  })
})
