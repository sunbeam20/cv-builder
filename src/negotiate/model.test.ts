import { describe, expect, it } from 'vitest'
import {
  DEFAULT_BASE,
  LESSONS,
  RESCIND_BELOW,
  START_GOODWILL,
  STYLES,
  TACTIC_ORDER,
  bestLine,
  bestPath,
  bestPossible,
  choices,
  choose,
  formatGain,
  formatMoney,
  gradeFor,
  nextStyle,
  packageValue,
  pickStyle,
  start,
  styleStats,
  type NegotiationState,
  type RecruiterStyle,
  type ResultRecord,
  type Setup,
} from './model'
import { STORAGE_KEY, readNegotiationSummary } from './summary'

const setup = (style: Setup['style'] = 'flexible', base = 60000, extra: Partial<Setup> = {}): Setup => ({
  role: '',
  base,
  currency: 'USD',
  style,
  ...extra,
})

const play = (state: NegotiationState, path: string[]): NegotiationState =>
  path.reduce((current, id) => {
    const next = choose(current, id)
    if (next === current) throw new Error(`"${id}" is not available at round ${current.round}`)
    return next
  }, state)

const ids = (state: NegotiationState): string[] => choices(state).map((choice) => choice.id)

/** Every finished game reachable from a fresh start. */
const allEndings = (style: RecruiterStyle, base = 60000): { path: string[]; state: NegotiationState }[] => {
  const endings: { path: string[]; state: NegotiationState }[] = []
  const walk = (state: NegotiationState, path: string[]) => {
    if (state.ended) {
      endings.push({ path, state })
      return
    }
    for (const choice of choices(state)) walk(choose(state, choice.id), [...path, choice.id])
  }
  walk(start(setup(style, base)), [])
  return endings
}

const deepFreeze = <T,>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key])
  }
  return value
}

/** The line a well-prepared negotiator would take against each recruiter. */
const IDEAL: Record<RecruiterStyle, string[]> = {
  flexible: ['ask-time', 'ask-package', 'anchor-20-reason', 'ask-bundle', 'accept-writing'],
  tight: ['ask-time', 'ask-package', 'anchor-12-reason', 'ask-bundle', 'push-again', 'accept-writing'],
  hardball: ['ask-time', 'ask-package', 'anchor-12-reason', 'ask-bundle', 'accept-writing'],
}

describe('start', () => {
  it('opens with the recruiter making the offer', () => {
    const state = start(setup('flexible', 60000, { role: 'Product Designer' }))
    expect(state.transcript).toHaveLength(1)
    expect(state.transcript[0]!.speaker).toBe('recruiter')
    expect(state.transcript[0]!.text).toContain("we're excited to offer you the Product Designer position")
    expect(state.transcript[0]!.text).toContain('$60,000')
    expect(state.goodwill).toBe(START_GOODWILL)
    expect(state.round).toBe(0)
    expect(state.ended).toBe(false)
    expect(state.outcome).toBeNull()
    expect(ids(state)).toEqual(['accept-now', 'ask-time', 'counter-now', 'ask-flex'])
  })

  it('formats money in the chosen currency', () => {
    expect(start(setup('tight', 1200000, { currency: 'INR' })).transcript[0]!.text).toContain('₹12,00,000')
    expect(start(setup('tight', 45000, { currency: 'GBP' })).transcript[0]!.text).toContain('£45,000')
  })

  it('falls back to safe defaults for bad input', () => {
    const state = start({ role: 42 as unknown as string, base: -5, currency: 'XYZ' as Setup['currency'], style: 'nope' as Setup['style'] })
    expect(state.initialBase).toBe(DEFAULT_BASE)
    expect(state.currency).toBe('USD')
    expect(state.style).toBe('flexible')
    expect(state.role).toBe('')
  })

  it('picks a hidden style for "Surprise me" from the injected random source', () => {
    expect(start(setup('surprise'), () => 0).style).toBe('flexible')
    expect(start(setup('surprise'), () => 0.5).style).toBe('tight')
    expect(start(setup('surprise'), () => 0.999).style).toBe('hardball')
    expect(start(setup('surprise'), () => 0.5).surprise).toBe(true)
    expect(start(setup('hardball'), () => 0).style).toBe('hardball')
    expect(start(setup('hardball')).surprise).toBe(false)
    expect(pickStyle(() => 1)).toBe('hardball')
    expect(pickStyle(() => Number.NaN)).toBe('flexible')
  })

  it('is reproducible', () => {
    const path = ['ask-flex', 'anchor-12-reason', 'meet-middle', 'accept-writing']
    expect(play(start(setup('surprise'), () => 0.4), path)).toEqual(play(start(setup('surprise'), () => 0.4), path))
  })
})

describe('first-round choices', () => {
  it.each(STYLES)('accepting on the spot ends the game at once (%s)', (style) => {
    const state = choose(start(setup(style)), 'accept-now')
    expect(state.ended).toBe(true)
    expect(state.endKind).toBe('accepted')
    expect(state.base).toBe(60000)
    expect(state.round).toBe(1)
    expect(state.transcript.map((line) => line.speaker)).toEqual(['recruiter', 'you', 'recruiter'])
    expect(choices(state)).toEqual([])
  })

  it.each(STYLES)('asking for a day buys time and goodwill (%s)', (style) => {
    const state = choose(start(setup(style)), 'ask-time')
    expect(state.ended).toBe(false)
    expect(state.goodwill).toBe(START_GOODWILL + 5)
    expect(state.prepared).toBe(true)
    expect(state.transcript.slice(1).map((line) => line.speaker)).toEqual(['you', 'recruiter', 'recruiter'])
    expect(state.tactics).toEqual(
      expect.arrayContaining([
        { id: 'no-instant-accept', used: true },
        { id: 'ask-for-time', used: true },
      ]),
    )
    expect(ids(state)).toEqual([
      'anchor-5',
      'anchor-5-reason',
      'anchor-12',
      'anchor-12-reason',
      'anchor-20',
      'anchor-20-reason',
      'ask-package',
    ])
  })

  it('countering right away costs a little goodwill, more with a hardball recruiter', () => {
    const flexible = choose(start(setup('flexible')), 'counter-now')
    const hardball = choose(start(setup('hardball')), 'counter-now')
    expect(flexible.goodwill).toBe(START_GOODWILL - 3)
    expect(hardball.goodwill).toBe(START_GOODWILL - 6)
    expect(flexible.tactics).toEqual(expect.arrayContaining([{ id: 'ask-for-time', used: false }]))
    expect(flexible.transcript.at(-1)!.text).toContain('What number')
    expect(ids(flexible)).toContain('ask-package')
  })

  it('asking about flexibility gets a style-specific hint', () => {
    const replies = STYLES.map((style) => choose(start(setup(style)), 'ask-flex'))
    expect(replies.every((state) => state.goodwill === START_GOODWILL + 2)).toBe(true)
    expect(replies[0]!.transcript.at(-1)!.text).toContain('room on base')
    expect(replies[1]!.transcript.at(-1)!.text).toContain('salary band')
    expect(replies[2]!.transcript.at(-1)!.text).toContain('already very competitive')
  })

  it('labels the anchors with real amounts', () => {
    const labels = choices(choose(start(setup('flexible')), 'ask-time')).map((choice) => choice.label)
    expect(labels).toContain('Ask for $63,000 (+5%)')
    expect(labels).toContain('Ask for $67,200 (+12%) and explain why')
    expect(labels).toContain('Ask for $72,000 (+20%)')
    expect(labels).toContain('Ask about the whole package first')
  })
})

describe('the script', () => {
  it('asking about the package unlocks a bundled ask and drops the package option', () => {
    const afterPackage = play(start(setup('tight')), ['ask-time', 'ask-package'])
    expect(ids(afterPackage)).not.toContain('ask-package')
    expect(afterPackage.transcript.at(-1)!.text).toContain('signing bonus')
    const followUp = choose(afterPackage, 'anchor-12-reason')
    expect(ids(followUp)).toEqual(['hold-firm', 'meet-middle', 'ask-bonus', 'ask-perks', 'ask-bundle', 'walk-away'])
    const noPackage = play(start(setup('tight')), ['ask-time', 'anchor-12-reason'])
    expect(ids(noPackage)).not.toContain('ask-bundle')
  })

  it('the recruiter pushes back below your ask, more for a tight budget', () => {
    const flexible = play(start(setup('flexible')), ['ask-time', 'anchor-12-reason'])
    const tight = play(start(setup('tight')), ['ask-time', 'anchor-12-reason'])
    expect(flexible.ask).toBe(67200)
    expect(flexible.base).toBeGreaterThan(60000)
    expect(flexible.base).toBeLessThan(67200)
    expect(tight.base).toBeLessThanOrEqual(61800)
    expect(tight.transcript.at(-1)!.text).toContain('salary band')
  })

  it('a hardball recruiter brushes off a big unexplained jump', () => {
    const state = play(start(setup('hardball')), ['ask-time', 'anchor-20'])
    expect(state.base).toBe(60000)
    expect(state.goodwill).toBe(START_GOODWILL + 5 - 24)
    expect(state.transcript.at(-1)!.text).toContain('well outside our range')
  })

  it('a reason makes the same anchor go further', () => {
    const plain = play(start(setup('flexible')), ['ask-time', 'anchor-12'])
    const reasoned = play(start(setup('flexible')), ['ask-time', 'anchor-12-reason'])
    expect(reasoned.base).toBeGreaterThan(plain.base)
    expect(reasoned.goodwill).toBeGreaterThan(plain.goodwill)
  })

  it('updates the offer as the recruiter concedes', () => {
    const state = play(start(setup('tight')), ['ask-time', 'anchor-12-reason', 'ask-perks'])
    expect(state.extraPtoDays).toBe(5)
    expect(state.remoteDays).toBe(2)
    expect(state.transcript.at(-1)!.text).toContain('5 extra days of PTO and 2 remote days a week')
    expect(ids(state)).toEqual(['accept-writing', 'accept-verbal', 'push-again'])
  })

  it('only lets you push once', () => {
    const state = play(start(setup('flexible')), ['ask-time', 'anchor-12-reason', 'meet-middle', 'push-again'])
    expect(state.ended).toBe(false)
    expect(state.pushed).toBe(true)
    expect(ids(state)).toEqual(['accept-writing', 'accept-verbal'])
  })

  it('records whether you got the offer in writing', () => {
    const base = ['ask-time', 'anchor-12-reason', 'meet-middle']
    const written = play(start(setup('flexible')), [...base, 'accept-writing'])
    const verbal = play(start(setup('flexible')), [...base, 'accept-verbal'])
    expect(written.outcome!.lessons.find((l) => l.id === 'in-writing')!.used).toBe(true)
    expect(verbal.outcome!.lessons.find((l) => l.id === 'in-writing')!.used).toBe(false)
    expect(written.outcome!.value).toBe(verbal.outcome!.value)
  })

  it('every game ends within seven replies', () => {
    for (const style of STYLES) {
      for (const { state } of allEndings(style)) {
        expect(state.round).toBeLessThanOrEqual(7)
        expect(state.outcome).not.toBeNull()
      }
    }
  })
})

describe('accepting on the spot', () => {
  it.each(STYLES)('leaves money on the table (%s)', (style) => {
    const state = choose(start(setup(style)), 'accept-now')
    const outcome = state.outcome!
    expect(outcome.kind).toBe('accepted')
    expect(outcome.gain).toBe(0)
    expect(outcome.gainPct).toBe(0)
    expect(outcome.best).toBe(bestPossible(style, 60000))
    expect(outcome.leftOnTable).toBe(outcome.best - 60000)
    expect(outcome.leftOnTable).toBeGreaterThan(0)
    expect(outcome.grade).toBe('D')
    const missed = outcome.lessons.filter((lesson) => !lesson.used).map((lesson) => lesson.id)
    expect(missed).toEqual(['no-instant-accept', 'ask-for-time', 'anchor-with-reason', 'whole-package', 'in-writing'])
    expect(outcome.takeaway).toBe('no-instant-accept')
  })
})

describe('bestPossible', () => {
  it.each(STYLES)('the best path reaches it (%s)', (style) => {
    const best = bestPossible(style, 60000)
    const path = bestPath(style, 60000)
    const state = play(start(setup(style)), path)
    expect(state.ended).toBe(true)
    expect(state.outcome!.value).toBe(best)
    expect(state.outcome!.leftOnTable).toBe(0)
  })

  it.each(STYLES)('the ideal, well-prepared line reaches it with every tactic used (%s)', (style) => {
    const state = play(start(setup(style)), IDEAL[style])
    const outcome = state.outcome!
    expect(outcome.value).toBe(bestPossible(style, 60000))
    expect(outcome.leftOnTable).toBe(0)
    expect(outcome.lessons.every((lesson) => lesson.used)).toBe(true)
    expect(outcome.grade).toBe('A')
    expect(outcome.takeaway).toBeNull()
  })

  it.each(STYLES)('no line beats it (%s)', (style) => {
    const best = bestPossible(style, 60000)
    const values = allEndings(style).map(({ state }) => state.outcome!.value)
    expect(Math.max(...values)).toBe(best)
  })

  it('matches the expected value for each recruiter', () => {
    // flexible: 66,300 base + 3,000 bonus + 1 remote day (663)
    expect(bestPossible('flexible', 60000)).toBe(69963)
    expect(bestPossible('flexible', 60000)).toBeGreaterThan(bestPossible('tight', 60000))
    expect(bestPossible('tight', 60000)).toBeGreaterThan(bestPossible('hardball', 60000))
  })

  it('scales with the offer and ignores currency', () => {
    expect(bestPossible('tight', 120000)).toBeGreaterThan(bestPossible('tight', 60000) * 1.9)
    const inr = play(start(setup('flexible', 60000, { currency: 'INR' })), IDEAL.flexible)
    expect(inr.outcome!.value).toBe(bestPossible('flexible', 60000))
  })

  it('describes the best line with player-facing labels', () => {
    const labels = bestLine('flexible', 60000)
    expect(labels[0]).toBe('Thank them and ask for a day to review')
    expect(labels).toContain('Ask for $72,000 (+20%) and explain why')
    expect(labels.at(-1)).toBe('Accept and ask for it in writing')
  })
})

describe('rescinded offers', () => {
  it('aggressive play under hardball gets the offer pulled', () => {
    const state = play(start(setup('hardball')), ['counter-now', 'anchor-20', 'walk-away'])
    expect(state.ended).toBe(true)
    expect(state.endKind).toBe('rescinded')
    expect(state.goodwill).toBeLessThan(RESCIND_BELOW)
    expect(state.transcript.at(-1)!.speaker).toBe('recruiter')
    expect(state.transcript.at(-1)!.text).toContain('withdrawing the offer')
    const outcome = state.outcome!
    expect(outcome.kind).toBe('rescinded')
    expect(outcome.value).toBe(0)
    expect(outcome.grade).toBe('F')
    expect(outcome.leftOnTable).toBe(outcome.best)
    const lesson = (id: string) => outcome.lessons.find((l) => l.id === id)!.used
    expect(lesson('no-bluff')).toBe(false)
    expect(lesson('stay-warm')).toBe(false)
    expect(lesson('in-writing')).toBe(false)
    expect(outcome.takeaway).toBe('no-bluff')
  })

  it('the same bluff with a flexible recruiter costs goodwill but keeps the offer', () => {
    const state = play(start(setup('flexible')), ['counter-now', 'anchor-20', 'walk-away'])
    expect(state.ended).toBe(false)
    expect(state.goodwill).toBe(START_GOODWILL - 3 - 12 - 25)
    expect(state.transcript.at(-1)!.text).toContain("I don't love ultimatums")
  })

  it('pushing again with low goodwill risks the offer', () => {
    const shaky = play(start(setup('hardball')), ['ask-time', 'anchor-20', 'hold-firm'])
    expect(shaky.ended).toBe(false)
    expect(shaky.goodwill).toBeLessThan(50)
    const pushed = choose(shaky, 'push-again')
    expect(pushed.endKind).toBe('rescinded')
    expect(pushed.outcome!.takeaway).toBe('stay-warm')
  })

  it.each(STYLES)('an offer is pulled exactly when goodwill drops below 20 (%s)', (style) => {
    for (const { state } of allEndings(style)) {
      expect(state.endKind === 'rescinded').toBe(state.goodwill < RESCIND_BELOW)
    }
  })

  it('hardball pulls far more offers than the other styles', () => {
    const pulled = (style: RecruiterStyle) => allEndings(style).filter(({ state }) => state.endKind === 'rescinded').length
    expect(pulled('hardball')).toBeGreaterThan(pulled('flexible') * 5)
  })
})

describe('packageValue', () => {
  it('is just the base with nothing else', () => {
    expect(packageValue({ base: 60000, signingBonus: 0, extraPtoDays: 0, remoteDays: 0 })).toBe(60000)
  })

  it('values a PTO day at base / 260', () => {
    expect(packageValue({ base: 52000, signingBonus: 0, extraPtoDays: 1, remoteDays: 0 })).toBe(52200)
  })

  it('adds bonus, PTO and a modest value for remote days', () => {
    // 60,000 + 3,000 + 2 x 230.77 + 1% of base per weekly remote day
    expect(packageValue({ base: 60000, signingBonus: 3000, extraPtoDays: 2, remoteDays: 1 })).toBe(64062)
  })

  it('feeds the outcome gain and percentage', () => {
    const outcome = play(start(setup('flexible')), IDEAL.flexible).outcome!
    expect(outcome.value).toBe(69963)
    expect(outcome.gain).toBe(9963)
    expect(outcome.gainPct).toBe(16.6)
    expect(outcome.initialValue).toBe(60000)
  })
})

describe('formatting', () => {
  it('formats money and the result line', () => {
    expect(formatMoney(66000)).toBe('$66,000')
    expect(formatMoney(600000, 'INR')).toBe('₹6,00,000')
    expect(formatGain(6600, 11, 'USD')).toBe('+$6,600 (11%)')
    expect(formatGain(9963, 16.6, 'EUR')).toBe('+€9,963 (16.6%)')
    expect(formatGain(-500, -1, 'USD')).toBe('-$500 (1%)')
  })
})

describe('immutability', () => {
  it('never mutates the state it is given', () => {
    let state = deepFreeze(start(setup('tight')))
    for (const id of IDEAL.tight) {
      const before = JSON.stringify(state)
      const next = choose(state, id)
      expect(JSON.stringify(state)).toBe(before)
      expect(next).not.toBe(state)
      expect(next.transcript).not.toBe(state.transcript)
      state = deepFreeze(next)
    }
    expect(state.ended).toBe(true)
  })

  it('returns the same state for an unknown choice or a finished game', () => {
    const state = start(setup())
    expect(choose(state, 'nonsense')).toBe(state)
    expect(choose(state, 'accept-writing')).toBe(state)
    const done = choose(state, 'accept-now')
    expect(choose(done, 'ask-time')).toBe(done)
  })
})

describe('grading and lessons', () => {
  it('lists all seven lessons in teaching order', () => {
    const outcome = choose(start(setup()), 'accept-now').outcome!
    expect(outcome.lessons.map((lesson) => lesson.id)).toEqual([...TACTIC_ORDER])
    expect(outcome.lessons[0]!.title).toBe(LESSONS['no-instant-accept'].title)
  })

  it('grades on money captured and tactics used', () => {
    expect(gradeFor('accepted', 1, 7)).toBe('A')
    expect(gradeFor('accepted', 1, 6)).toBe('B')
    expect(gradeFor('accepted', 0.5, 7)).toBe('C')
    expect(gradeFor('accepted', 0, 2)).toBe('D')
    expect(gradeFor('rescinded', 1, 7)).toBe('F')
  })

  it('drops a grade for a verbal-only acceptance of the best deal', () => {
    const path = [...IDEAL.flexible.slice(0, -1), 'accept-verbal']
    const outcome = play(start(setup('flexible')), path).outcome!
    expect(outcome.leftOnTable).toBe(0)
    expect(outcome.grade).toBe('B')
    expect(outcome.takeaway).toBe('in-writing')
  })

  it('marks a walk-away bluff even when the offer survives', () => {
    const state = play(start(setup('flexible')), ['ask-time', 'anchor-12-reason', 'walk-away', 'accept-writing'])
    const lesson = (id: string) => state.outcome!.lessons.find((l) => l.id === id)!.used
    expect(state.outcome!.kind).toBe('accepted')
    expect(lesson('no-bluff')).toBe(false)
    expect(lesson('stay-warm')).toBe(false)
  })

  it('reveals the recruiter style in the outcome', () => {
    const outcome = choose(start(setup('surprise'), () => 0.9), 'accept-now').outcome!
    expect(outcome.style).toBe('hardball')
    expect(outcome.surprise).toBe(true)
  })
})

describe('history helpers', () => {
  const record = (style: RecruiterStyle, gainPct: number, rescinded = false): ResultRecord => ({
    id: `${style}-${gainPct}`,
    at: 0,
    style,
    surprise: false,
    currency: 'USD',
    initialBase: 60000,
    value: rescinded ? 0 : 60000 + gainPct * 600,
    gain: rescinded ? -60000 : gainPct * 600,
    gainPct: rescinded ? -100 : gainPct,
    rescinded,
    grade: rescinded ? 'F' : 'B',
  })

  it('keeps the best accepted result per style', () => {
    const stats = styleStats([record('flexible', 5), record('flexible', 12), record('hardball', 0, true)])
    expect(stats.find((s) => s.style === 'flexible')).toMatchObject({ played: 2, best: { gainPct: 12 } })
    expect(stats.find((s) => s.style === 'hardball')).toMatchObject({ played: 1, best: null })
    expect(stats.find((s) => s.style === 'tight')).toMatchObject({ played: 0, best: null })
  })

  it('cycles to the next style', () => {
    expect(nextStyle('flexible')).toBe('tight')
    expect(nextStyle('tight')).toBe('hardball')
    expect(nextStyle('hardball')).toBe('flexible')
  })
})

describe('readNegotiationSummary', () => {
  const storageWith = (raw: string | null): Pick<Storage, 'getItem'> => ({
    getItem: (key: string) => (key === STORAGE_KEY ? raw : null),
  })

  it('returns null when nothing is saved', () => {
    expect(readNegotiationSummary(storageWith(null))).toBeNull()
    expect(readNegotiationSummary(storageWith(''))).toBeNull()
    expect(readNegotiationSummary(undefined)).toBeNull()
  })

  it('returns null for bad JSON or the wrong shape', () => {
    for (const raw of ['{not json', '42', 'null', '[]', '"text"', '{"state":null}', '{"state":{"results":"lots"}}', '{}']) {
      expect(readNegotiationSummary(storageWith(raw))).toBeNull()
    }
  })

  it('returns null when storage throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied')
      },
    }
    expect(readNegotiationSummary(broken)).toBeNull()
  })

  it('counts games and finds the best gain, skipping pulled offers and junk', () => {
    const raw = JSON.stringify({
      state: {
        results: [
          { gainPct: 5 },
          { gainPct: 12.5 },
          { gainPct: 40, rescinded: true },
          { gainPct: 'lots' },
          { gainPct: null },
          null,
          3,
          'x',
        ],
      },
      version: 1,
    })
    expect(readNegotiationSummary(storageWith(raw))).toEqual({ games: 5, bestGainPct: 12.5 })
  })

  it('reports null best when every offer was pulled', () => {
    const raw = JSON.stringify({ state: { results: [{ gainPct: -100, rescinded: true }] } })
    expect(readNegotiationSummary(storageWith(raw))).toEqual({ games: 1, bestGainPct: null })
  })

  it('handles an empty history', () => {
    expect(readNegotiationSummary(storageWith('{"state":{"results":[]}}'))).toEqual({ games: 0, bestGainPct: null })
  })

  it('reads localStorage by default', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { results: [{ gainPct: 8 }] }, version: 1 }))
    try {
      expect(readNegotiationSummary()).toEqual({ games: 1, bestGainPct: 8 })
    } finally {
      localStorage.removeItem(STORAGE_KEY)
    }
  })
})
