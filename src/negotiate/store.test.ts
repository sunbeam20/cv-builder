import { beforeEach, describe, expect, it } from 'vitest'
import { MAX_RESULTS, STORAGE_KEY, readNegotiationSummary, useNegotiationStore } from './store'
import { defaultSetup } from './model'

const IDEAL_FLEXIBLE = ['ask-time', 'ask-package', 'anchor-20-reason', 'ask-bundle', 'accept-writing']

const playThrough = (path: string[]) => {
  const results = path.map((id) => useNegotiationStore.getState().makeChoice(id))
  return results.at(-1)!
}

beforeEach(() => {
  localStorage.clear()
  useNegotiationStore.setState({ setup: defaultSetup(), results: [], game: null })
})

describe('useNegotiationStore', () => {
  it('starts a game from the setup', () => {
    useNegotiationStore.getState().setSetup({ style: 'tight', base: 50000, role: 'Analyst' })
    useNegotiationStore.getState().startGame()
    const game = useNegotiationStore.getState().game!
    expect(game.style).toBe('tight')
    expect(game.initialBase).toBe(50000)
    expect(game.transcript[0]!.text).toContain('Analyst')
  })

  it('uses the injected random source for "Surprise me"', () => {
    useNegotiationStore.getState().setSetup({ style: 'surprise' })
    useNegotiationStore.getState().startGame(() => 0.99)
    expect(useNegotiationStore.getState().game).toMatchObject({ style: 'hardball', surprise: true })
  })

  it('records a result when the game ends and flags a new best', () => {
    useNegotiationStore.getState().startGame()
    expect(useNegotiationStore.getState().makeChoice('ask-time')).toEqual({ ended: false, newBest: false })
    const last = playThrough(IDEAL_FLEXIBLE.slice(1))
    expect(last).toEqual({ ended: true, newBest: true })
    const { results } = useNegotiationStore.getState()
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({ style: 'flexible', gainPct: 16.6, rescinded: false, grade: 'A', currency: 'USD' })

    useNegotiationStore.getState().startGame()
    expect(useNegotiationStore.getState().makeChoice('accept-now')).toEqual({ ended: true, newBest: false })
    expect(useNegotiationStore.getState().results).toHaveLength(2)
  })

  it('ignores unknown choices and choices with no game', () => {
    expect(useNegotiationStore.getState().makeChoice('ask-time')).toEqual({ ended: false, newBest: false })
    useNegotiationStore.getState().startGame()
    const before = useNegotiationStore.getState().game
    useNegotiationStore.getState().makeChoice('nonsense')
    expect(useNegotiationStore.getState().game).toBe(before)
  })

  it('persists the setup and history but not the conversation', () => {
    useNegotiationStore.getState().setSetup({ role: 'Engineer', currency: 'GBP' })
    useNegotiationStore.getState().startGame()
    playThrough(['accept-now'])
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!)
    expect(saved.version).toBe(1)
    expect(Object.keys(saved.state).sort()).toEqual(['results', 'setup'])
    expect(saved.state.setup).toMatchObject({ role: 'Engineer', currency: 'GBP' })
    expect(saved.state.results).toHaveLength(1)
    expect(JSON.stringify(saved)).not.toContain('transcript')
    expect(readNegotiationSummary()).toEqual({ games: 1, bestGainPct: 0 })
  })

  it('caps the history', () => {
    for (let i = 0; i < MAX_RESULTS + 3; i += 1) {
      useNegotiationStore.getState().startGame()
      useNegotiationStore.getState().makeChoice('accept-now')
    }
    expect(useNegotiationStore.getState().results).toHaveLength(MAX_RESULTS)
  })

  it('quits and clears', () => {
    useNegotiationStore.getState().startGame()
    playThrough(['accept-now'])
    useNegotiationStore.getState().quitGame()
    expect(useNegotiationStore.getState().game).toBeNull()
    useNegotiationStore.getState().clearResults()
    expect(useNegotiationStore.getState().results).toEqual([])
  })

  it('drops malformed saved data on rehydrate', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        state: {
          setup: { role: 7, base: 'lots', currency: 'XYZ', style: 'tight' },
          results: [
            { id: 'ok', at: 1, style: 'tight', surprise: false, currency: 'USD', initialBase: 60000, value: 61000, gain: 1000, gainPct: 1.7, rescinded: false, grade: 'C' },
            { id: 'bad', style: 'nope' },
            null,
          ],
        },
        version: 1,
      }),
    )
    await useNegotiationStore.persist.rehydrate()
    const state = useNegotiationStore.getState()
    expect(state.setup).toEqual({ ...defaultSetup(), style: 'tight' })
    expect(state.results.map((result) => result.id)).toEqual(['ok'])
    expect(state.game).toBeNull()
  })
})
