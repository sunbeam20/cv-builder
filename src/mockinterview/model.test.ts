import { describe, expect, it } from 'vitest'
import { QUESTION_BANK, ROLE_PACKS, CATEGORY_LABELS, type QuestionCategory } from '../interview/model'
import {
  EMPTY_ANSWER_TIP,
  HISTORY_LIMIT,
  MOCK_INTERVIEW_STORAGE_KEY,
  addAttempt,
  addPracticeDay,
  analyzeAnswer,
  bestScore,
  bestScoreFor,
  countWords,
  createAttempt,
  dayKeyFromIso,
  findFillers,
  findHedges,
  hasNumberOrMetric,
  historyStreak,
  lengthBand,
  localDayKey,
  paceBand,
  practiceStreak,
  practisedToday,
  questionPool,
  randomIndex,
  readMockInterviewSummary,
  resultSection,
  sanitizeHistory,
  scoreBand,
  starCoverage,
  type Attempt,
} from './model'

const words = (count: number): string => Array.from({ length: count }, () => 'word').join(' ')

const countOf = (text: string, word: string, finder = findFillers): number =>
  finder(text).find((item) => item.word === word)?.count ?? 0

/** Clean STAR answer, about 150 words, no fillers or hedges. */
const STRONG_ANSWER = [
  'At my last job, our checkout page was slow and customers were dropping off before paying.',
  'The situation was getting worse every week as traffic grew.',
  'My goal was to cut the load time before the holiday sale, which was six weeks away.',
  'I analysed the slowest requests and found three heavy database queries and a lot of oversized images.',
  'First I set up caching for the product data.',
  'Then I worked with the design team to compress and resize every image on the page.',
  'I also wrote a small dashboard so the whole team could watch load times each day.',
  'I shared progress in our weekly meeting and asked for feedback early.',
  'As a result, load time fell by 40% and conversions rose 12% that quarter.',
  'The sale was our best ever, and the dashboard is still in use today.',
].join(' ')

const RAMBLING_ANSWER =
  'Um, so, like, I basically, you know, um, did some stuff. Uh, I think maybe it was, like, fine? I guess.'

describe('countWords', () => {
  it('counts words, contractions and numbers once each', () => {
    expect(countWords("I'd say we cut it by 40% and saved $5,000.")).toBe(10)
    expect(countWords('  ')).toBe(0)
    expect(countWords('like-minded people')).toBe(2)
  })
})

describe('findFillers', () => {
  it('counts hesitations, including drawn-out spellings', () => {
    const fillers = findFillers('Um, so I, uh, started. Erm, er, ah. Umm, uhh, ahh.')
    expect(Object.fromEntries(fillers.map((item) => [item.word, item.count]))).toEqual({
      um: 2,
      uh: 2,
      ah: 2,
      erm: 1,
      er: 1,
    })
  })

  it('does not treat "err" as a filler', () => {
    expect(findFillers('To err is human.')).toEqual([])
  })

  it('counts basically, actually and literally', () => {
    const text = 'Basically we actually literally rebuilt it.'
    expect(countOf(text, 'basically')).toBe(1)
    expect(countOf(text, 'actually')).toBe(1)
    expect(countOf(text, 'literally')).toBe(1)
  })

  it('counts "you know" as a filler but not as a real question', () => {
    expect(countOf('It was, you know, hard.', 'you know')).toBe(1)
    expect(countOf('Do you know the answer?', 'you know')).toBe(0)
    expect(countOf("I'll let you know by Friday.", 'you know')).toBe(0)
    expect(countOf('It depends on what you know.', 'you know')).toBe(0)
  })

  it('counts "I mean" except "what I mean" and "I mean it"', () => {
    expect(countOf('I mean, it was fine.', 'I mean')).toBe(1)
    expect(countOf("That's what I mean.", 'I mean')).toBe(0)
    expect(countOf('I mean it.', 'I mean')).toBe(0)
  })

  it('counts "kind of" and "sort of" as softeners, not as nouns', () => {
    expect(countOf('I kind of led it.', 'kind of')).toBe(1)
    expect(countOf('It was sort of hard.', 'sort of')).toBe(1)
    expect(countOf('What kind of team do you have?', 'kind of')).toBe(0)
    expect(countOf('The kind of work I enjoy.', 'kind of')).toBe(0)
    expect(countOf('That is very kind of you.', 'kind of')).toBe(0)
    expect(countOf('It was kinda rough and sorta fun.', 'kind of')).toBe(1)
    expect(countOf('It was kinda rough and sorta fun.', 'sort of')).toBe(1)
  })

  it('orders by count, then by the filler list', () => {
    expect(findFillers('Um, um, like, uh.')).toEqual([
      { word: 'um', count: 2 },
      { word: 'uh', count: 1 },
      { word: 'like', count: 1 },
    ])
  })

  describe('"like"', () => {
    it.each([
      'I would like to lead the team.',
      "I'd like to lead the team.",
      'I’d like to lead the team.',
      'We used tools like React and Vue.',
      'It looks like the build failed.',
      'Like I said, we shipped on time.',
      'It felt like, a win.',
      'We hired like-minded people.',
      'I really like working with designers.',
      'Things like testing matter.',
    ])('is not a filler in "%s"', (text) => {
      expect(countOf(text, 'like')).toBe(0)
    })

    it.each([
      ['It was, like, a huge deal.', 1],
      ['It was like, um, hard.', 1],
      ['Like, nobody tested it.', 1],
      ['It was like totally broken.', 1],
      ['and like um we shipped', 1],
      ['It was — like — huge.', 1],
      ['It was - like - huge.', 1],
      ['It was like you know really hard', 1],
      ['It was, like, like, so hard.', 2],
    ] as const)('counts "%s" as %i filler(s)', (text, expected) => {
      expect(countOf(text, 'like')).toBe(expected)
    })

    it('still counts the other filler after a verb "like"', () => {
      const text = "I like, um, testing, and I don't like, you know, meetings."
      expect(countOf(text, 'like')).toBe(0)
      expect(countOf(text, 'um')).toBe(1)
      expect(countOf(text, 'you know')).toBe(1)
    })
  })
})

describe('findHedges', () => {
  it('counts each hedge', () => {
    const hedges = findHedges('I think maybe we should, I guess, probably wait. It was sort of risky.')
    expect(Object.fromEntries(hedges.map((item) => [item.word, item.count]))).toEqual({
      'I think': 1,
      maybe: 1,
      'I guess': 1,
      probably: 1,
      'sort of': 1,
    })
  })

  it('ignores "I think about" and "what I think"', () => {
    expect(findHedges('I think about users a lot. Here is what I think.')).toEqual([])
  })
})

describe('starCoverage', () => {
  it('finds all four parts in a full answer', () => {
    expect(starCoverage(STRONG_ANSWER)).toEqual({ situation: true, task: true, action: true, result: true })
  })

  it('reports missing parts', () => {
    expect(starCoverage('At my last job the team was busy. I decided to help.')).toEqual({
      situation: true,
      task: false,
      action: true,
      result: false,
    })
    expect(starCoverage('My goal was to ship faster. As a result we did.')).toEqual({
      situation: false,
      task: true,
      action: false,
      result: true,
    })
  })

  it('needs a subject or a number before an outcome verb counts as a result', () => {
    expect(starCoverage('It got harder as traffic grew.').result).toBe(false)
    expect(starCoverage('Costs fell by 20%.').result).toBe(true)
    expect(starCoverage('Conversions rose 12% that quarter.').result).toBe(true)
    expect(starCoverage('We reduced churn.').result).toBe(true)
    expect(starCoverage('Sign-ups doubled.').result).toBe(true)
  })

  it('is all false for empty text', () => {
    expect(starCoverage('')).toEqual({ situation: false, task: false, action: false, result: false })
  })
})

describe('hasNumberOrMetric / resultSection', () => {
  it.each([
    'We cut load time by 40%.',
    'It saved $5,000 a month.',
    'It saved 3 hours a week.',
    'Revenue doubled.',
    'Sign-ups grew twenty percent.',
    'We went from 4 seconds to 1.',
    'We reached 2000 users.',
    'It was twice as fast.',
  ])('finds a metric in "%s"', (text) => {
    expect(hasNumberOrMetric(text)).toBe(true)
  })

  it.each(['In 2019 we launched.', 'One day it just worked.', 'I double-checked everything.', 'The team was happier.'])(
    'finds no metric in "%s"',
    (text) => {
      expect(hasNumberOrMetric(text)).toBe(false)
    },
  )

  it('only looks at the result once a result cue appears', () => {
    const text = 'We had 3 engineers and 2 weeks. As a result the team was happier.'
    expect(resultSection(text)).toBe('as a result the team was happier')
    expect(analyzeAnswer({ transcript: text }).hasMetric).toBe(false)
    expect(analyzeAnswer({ transcript: `${text} Churn fell 15%.` }).hasMetric).toBe(true)
  })

  it('falls back to the whole answer when there is no result cue', () => {
    expect(resultSection('We shipped 3 features.')).toBe('we shipped 3 features')
  })
})

describe('pace and length bands', () => {
  it('bands words per minute at 110 and 170', () => {
    expect(paceBand(109)).toBe('slow')
    expect(paceBand(110)).toBe('good')
    expect(paceBand(170)).toBe('good')
    expect(paceBand(171)).toBe('fast')
  })

  it('bands length at 60 and 120 seconds', () => {
    expect(lengthBand(59)).toBe('short')
    expect(lengthBand(60)).toBe('good')
    expect(lengthBand(120)).toBe('good')
    expect(lengthBand(121)).toBe('long')
  })
})

describe('analyzeAnswer', () => {
  it('computes words per minute from the duration', () => {
    expect(analyzeAnswer({ transcript: words(150), durationSec: 60 })).toMatchObject({ wpm: 150, pace: 'good' })
    expect(analyzeAnswer({ transcript: words(100), durationSec: 60 })).toMatchObject({ wpm: 100, pace: 'slow' })
    expect(analyzeAnswer({ transcript: words(90), durationSec: 30 })).toMatchObject({ wpm: 180, pace: 'fast' })
  })

  it('leaves pace unscored without a usable duration', () => {
    for (const durationSec of [undefined, null, 0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const analysis = analyzeAnswer({ transcript: words(50), durationSec })
      expect(analysis.wpm).toBeNull()
      expect(analysis.pace).toBeNull()
      expect(analysis.breakdown.find((rule) => rule.id === 'pace')?.applicable).toBe(false)
    }
  })

  it('estimates length from the word count when no time is given', () => {
    const analysis = analyzeAnswer({ transcript: words(140) })
    expect(analysis).toMatchObject({ lengthSec: 60, lengthEstimated: true, length: 'good' })
    expect(analyzeAnswer({ transcript: words(140), durationSec: 150 })).toMatchObject({
      lengthSec: 150,
      lengthEstimated: false,
      length: 'long',
    })
  })

  it('gives a clean, well-timed STAR answer full marks', () => {
    const wordCount = countWords(STRONG_ANSWER)
    const durationSec = Math.round((wordCount / 130) * 60)
    const analysis = analyzeAnswer({ transcript: STRONG_ANSWER, durationSec })
    expect(analysis.fillers).toEqual([])
    expect(analysis.hedges).toEqual([])
    expect(analysis.hasMetric).toBe(true)
    expect(analysis.starCount).toBe(4)
    expect(analysis.length).toBe('good')
    expect(analysis.pace).toBe('good')
    expect(analysis.score).toBe(100)
    expect(analysis.breakdown.reduce((sum, rule) => sum + rule.max, 0)).toBe(100)
    expect(analysis.tips).toHaveLength(2)
  })

  it('scores a rambling answer low and points at the fillers', () => {
    const analysis = analyzeAnswer({ transcript: RAMBLING_ANSWER, durationSec: 15 })
    expect(analysis.score).toBeLessThan(25)
    expect(analysis.fillerTotal).toBeGreaterThanOrEqual(7)
    expect(analysis.hedgeTotal).toBe(3)
    expect(analysis.tips.length).toBeGreaterThanOrEqual(2)
    expect(analysis.tips.length).toBeLessThanOrEqual(3)
  })

  it('returns zero and a single prompt for an empty answer', () => {
    const analysis = analyzeAnswer({ transcript: '   ', durationSec: 60 })
    expect(analysis.score).toBe(0)
    expect(analysis.wordCount).toBe(0)
    expect(analysis.tips).toEqual([EMPTY_ANSWER_TIP])
    expect(analysis.breakdown.every((rule) => rule.points === 0)).toBe(true)
  })

  it('keeps every score an integer from 0 to 100', () => {
    const transcripts = ['', 'Yes.', RAMBLING_ANSWER, STRONG_ANSWER, words(5), words(400), 'um '.repeat(200), `${STRONG_ANSWER} um`.repeat(5)]
    const durations = [null, 1, 10, 60, 90, 300, 10_000]
    for (const transcript of transcripts) {
      for (const durationSec of durations) {
        const { score, breakdown } = analyzeAnswer({ transcript, durationSec })
        expect(Number.isInteger(score)).toBe(true)
        expect(score).toBeGreaterThanOrEqual(0)
        expect(score).toBeLessThanOrEqual(100)
        for (const rule of breakdown) {
          expect(rule.points).toBeGreaterThanOrEqual(0)
          expect(rule.points).toBeLessThanOrEqual(rule.max)
        }
      }
    }
  })

  it('is deterministic', () => {
    expect(analyzeAnswer({ transcript: RAMBLING_ANSWER, durationSec: 40 })).toEqual(
      analyzeAnswer({ transcript: RAMBLING_ANSWER, durationSec: 40 }),
    )
  })

  it('does not give fluency credit to a one-word answer', () => {
    expect(analyzeAnswer({ transcript: 'Yes.' }).score).toBe(0)
  })

  it('scores pace on a slope outside the good band', () => {
    const pace = (wpm: number) =>
      analyzeAnswer({ transcript: words(wpm), durationSec: 60 }).breakdown.find((rule) => rule.id === 'pace')!.points
    expect(pace(140)).toBe(10)
    expect(pace(90)).toBe(5)
    expect(pace(70)).toBe(0)
    expect(pace(200)).toBe(5)
    expect(pace(230)).toBe(0)
  })

  describe('tips', () => {
    it('names the most used filler and its count', () => {
      const transcript = `${STRONG_ANSWER} ${'um '.repeat(12)}`
      const analysis = analyzeAnswer({ transcript, durationSec: 80 })
      expect(analysis.tips[0]).toBe('Swap fillers for a short pause. You said “um” 12 times.')
    })

    it('asks for the one missing STAR part', () => {
      const transcript = STRONG_ANSWER.replace(/As a result.*$/, 'We kept working on it for weeks.')
      const analysis = analyzeAnswer({ transcript, durationSec: 75 })
      expect(analysis.star.result).toBe(false)
      expect(analysis.tips).toContain('Finish with the result: “As a result…” and what changed.')
    })

    it('lists several missing STAR parts together', () => {
      const analysis = analyzeAnswer({ transcript: `At my last job I decided to help. ${words(140)}`, durationSec: 75 })
      expect(analysis.tips[0]).toBe('Cover all four STAR parts. Missing: task and result.')
    })

    it('flags a fast pace', () => {
      const analysis = analyzeAnswer({ transcript: STRONG_ANSWER, durationSec: 40 })
      expect(analysis.pace).toBe('fast')
      expect(analysis.tips.some((tip) => tip.startsWith('Slow down a touch'))).toBe(true)
    })

    it('flags a short typed answer with an estimated length', () => {
      const analysis = analyzeAnswer({ transcript: 'At my last job I decided to fix the build. As a result we saved 2 hours.' })
      expect(analysis.tips.some((tip) => tip.startsWith('Go a bit longer: about 7 s when spoken.'))).toBe(true)
    })

    it('never gives more than three tips', () => {
      const analysis = analyzeAnswer({ transcript: RAMBLING_ANSWER, durationSec: 300 })
      expect(analysis.tips).toHaveLength(3)
    })
  })
})

describe('scoreBand', () => {
  it('bands scores', () => {
    expect([100, 80, 79, 60, 59, 40, 39, 0].map(scoreBand)).toEqual([
      'great',
      'great',
      'good',
      'good',
      'fair',
      'fair',
      'low',
      'low',
    ])
  })
})

describe('questionPool / randomIndex', () => {
  it('returns the whole bank for all roles and categories', () => {
    expect(questionPool('all', 'all')).toEqual(QUESTION_BANK)
  })

  it('puts role-specific questions first and keeps general ones', () => {
    const pool = questionPool('software', 'technical')
    expect(pool[0]?.packs).toContain('software')
    expect(pool.every((question) => question.category === 'technical')).toBe(true)
    expect(pool.map((question) => question.id)).toEqual(expect.arrayContaining(['q6', 'q8', 'q9']))
    const firstGeneral = pool.findIndex((question) => !question.packs.includes('software'))
    expect(pool.slice(firstGeneral).every((question) => !question.packs.includes('software'))).toBe(true)
  })

  it('never leaves a role and category without questions', () => {
    for (const pack of [...ROLE_PACKS.map((role) => role.id), 'all' as const]) {
      for (const category of [...(Object.keys(CATEGORY_LABELS) as QuestionCategory[]), 'all' as const]) {
        expect(questionPool(pack, category).length).toBeGreaterThan(0)
      }
    }
  })

  it('picks a different index when it can', () => {
    for (let step = 0; step < 10; step += 1) {
      const random = () => step / 10
      expect(randomIndex(5, 2, random)).not.toBe(2)
      expect(randomIndex(5, 2, random)).toBeGreaterThanOrEqual(0)
      expect(randomIndex(5, 2, random)).toBeLessThan(5)
    }
    expect(randomIndex(1, 0)).toBe(0)
    expect(randomIndex(0)).toBe(0)
    expect(randomIndex(4, -1, () => 0.999)).toBe(3)
  })
})

const attemptOn = (date: Date, score = 50, question = 'Q'): Attempt => ({
  id: `${date.getTime()}-${score}`,
  question,
  score,
  wpm: 140,
  fillers: 1,
  date: date.toISOString(),
})

describe('history helpers', () => {
  it('creates an attempt from an analysis', () => {
    const analysis = analyzeAnswer({ transcript: RAMBLING_ANSWER, durationSec: 30 })
    const now = new Date(2026, 11, 20, 9, 30)
    const attempt = createAttempt('Why us?', analysis, now)
    expect(attempt).toMatchObject({
      question: 'Why us?',
      score: analysis.score,
      wpm: analysis.wpm,
      fillers: analysis.fillerTotal,
      date: now.toISOString(),
    })
  })

  it('keeps the newest attempts first, capped at the limit', () => {
    let attempts: Attempt[] = []
    for (let index = 0; index < HISTORY_LIMIT + 5; index += 1) {
      attempts = addAttempt(attempts, { ...attemptOn(new Date(2026, 0, 1), index), id: String(index) })
    }
    expect(attempts).toHaveLength(HISTORY_LIMIT)
    expect(attempts[0]?.id).toBe(String(HISTORY_LIMIT + 4))
  })

  it('finds the best score overall and per question', () => {
    const attempts = [attemptOn(new Date(), 40, 'A'), attemptOn(new Date(), 75, 'B'), attemptOn(new Date(), 60, 'A')]
    expect(bestScore(attempts)).toBe(75)
    expect(bestScore([])).toBe(0)
    expect(bestScoreFor(attempts, 'A')).toBe(60)
    expect(bestScoreFor(attempts, 'C')).toBeNull()
  })

  it('formats local day keys', () => {
    expect(localDayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(dayKeyFromIso(new Date(2026, 11, 20, 0, 1).toISOString())).toBe('2026-12-20')
    expect(dayKeyFromIso('not a date')).toBeNull()
  })

  it('adds practice days without duplicates, in order', () => {
    expect(addPracticeDay(['2026-12-19', '2026-12-17'], '2026-12-18')).toEqual(['2026-12-17', '2026-12-18', '2026-12-19'])
    expect(addPracticeDay(['2026-12-19'], '2026-12-19')).toEqual(['2026-12-19'])
    expect(addPracticeDay(['2026-12-18', '2026-12-19'], '2026-12-20', 2)).toEqual(['2026-12-19', '2026-12-20'])
  })
})

describe('practiceStreak', () => {
  const now = new Date(2026, 11, 20, 10, 0)

  it('counts consecutive days ending today', () => {
    expect(practiceStreak(['2026-12-18', '2026-12-19', '2026-12-20'], now)).toBe(3)
  })

  it('keeps yesterday’s streak alive until today is over', () => {
    expect(practiceStreak(['2026-12-18', '2026-12-19'], now)).toBe(2)
  })

  it('stops at a one-day gap', () => {
    expect(practiceStreak(['2026-12-15', '2026-12-16', '2026-12-18', '2026-12-19', '2026-12-20'], now)).toBe(3)
  })

  it('resets after missing a whole day', () => {
    expect(practiceStreak(['2026-12-17', '2026-12-18'], now)).toBe(0)
    expect(practiceStreak([], now)).toBe(0)
  })

  it('crosses month and year boundaries', () => {
    expect(practiceStreak(['2026-11-30', '2026-12-01'], new Date(2026, 11, 1, 8))).toBe(2)
    expect(practiceStreak(['2026-12-31', '2027-01-01'], new Date(2027, 0, 1, 8))).toBe(2)
  })

  it('combines stored days with attempt dates', () => {
    const history = {
      days: ['2026-12-18'],
      attempts: [attemptOn(new Date(2026, 11, 20, 8)), attemptOn(new Date(2026, 11, 19, 21))],
    }
    expect(historyStreak(history, now)).toBe(3)
  })

  it('knows whether today is done', () => {
    expect(practisedToday(['2026-12-20'], now)).toBe(true)
    expect(practisedToday(['2026-12-19'], now)).toBe(false)
  })
})

describe('sanitizeHistory', () => {
  it('drops malformed attempts and days and clamps scores', () => {
    const history = sanitizeHistory({
      attempts: [
        { id: 'a', question: 'Q', score: 140.4, wpm: 'fast', fillers: -2, date: '2026-12-20T10:00:00.000Z' },
        { id: 'b', score: 'high' },
        null,
        'nope',
        { score: -3 },
      ],
      days: ['2026-12-20', 'yesterday', 42, '2026-12-20'],
    })
    expect(history.attempts).toHaveLength(2)
    expect(history.attempts[0]).toMatchObject({ id: 'a', score: 100, wpm: null, fillers: 0 })
    expect(history.attempts[1]).toMatchObject({ score: 0, question: '', date: '' })
    expect(history.days).toEqual(['2026-12-20'])
  })

  it('returns an empty history for junk', () => {
    expect(sanitizeHistory(null)).toEqual({ attempts: [], days: [] })
    expect(sanitizeHistory({ attempts: 'x', days: {} })).toEqual({ attempts: [], days: [] })
  })
})

describe('readMockInterviewSummary', () => {
  const now = new Date(2026, 11, 20, 12)
  const storageWith = (value: string | null) => ({ getItem: (key: string) => (key === MOCK_INTERVIEW_STORAGE_KEY ? value : null) })

  it('returns null when nothing is stored', () => {
    expect(readMockInterviewSummary(storageWith(null), now)).toBeNull()
    expect(readMockInterviewSummary(storageWith(''), now)).toBeNull()
  })

  it('returns null for bad JSON or the wrong shape', () => {
    expect(readMockInterviewSummary(storageWith('{not json'), now)).toBeNull()
    expect(readMockInterviewSummary(storageWith('42'), now)).toBeNull()
    expect(readMockInterviewSummary(storageWith('null'), now)).toBeNull()
    expect(readMockInterviewSummary(storageWith('{"attempts":[{"score":80}]}'), now)).toBeNull()
    expect(readMockInterviewSummary(storageWith('{"state":{"attempts":"lots"},"version":1}'), now)).toBeNull()
    expect(readMockInterviewSummary(storageWith('{"state":{"attempts":[]},"version":1}'), now)).toBeNull()
  })

  it('returns null when storage throws', () => {
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError')
      },
    }
    expect(readMockInterviewSummary(throwing, now)).toBeNull()
  })

  it('summarises attempts, best, last and streak', () => {
    const state = {
      attempts: [
        attemptOn(new Date(2026, 11, 20, 9), 64),
        attemptOn(new Date(2026, 11, 19, 9), 81),
        attemptOn(new Date(2026, 11, 18, 9), 45),
        { score: 'bad' },
      ],
      days: ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'],
    }
    const summary = readMockInterviewSummary(storageWith(JSON.stringify({ state, version: 1 })), now)
    expect(summary).toEqual({ attempts: 3, bestScore: 81, lastScore: 64, streak: 4 })
  })

  it('reads localStorage by default', () => {
    localStorage.setItem(
      MOCK_INTERVIEW_STORAGE_KEY,
      JSON.stringify({ state: { attempts: [attemptOn(new Date(), 70)], days: [] }, version: 1 }),
    )
    expect(readMockInterviewSummary()).toMatchObject({ attempts: 1, bestScore: 70, lastScore: 70, streak: 1 })
    localStorage.removeItem(MOCK_INTERVIEW_STORAGE_KEY)
  })
})
