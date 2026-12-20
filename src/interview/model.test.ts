import { describe, expect, it } from 'vitest'
import {
  QUESTION_BANK,
  answerFilled,
  composeStar,
  emptyAnswer,
  feedbackFor,
  filterQuestions,
  hasUnsavedWork,
  randomQuestion,
} from './model'

describe('composeStar / answerFilled', () => {
  it('joins the filled sections', () => {
    const answer = { ...emptyAnswer('Q'), situation: 'S', action: 'A' }
    expect(composeStar(answer)).toBe('S\n\nA')
    expect(answerFilled(answer)).toBe(true)
  })

  it('is false when fewer than two sections are filled', () => {
    expect(answerFilled({ ...emptyAnswer('Q'), situation: 'S' })).toBe(false)
  })
})

describe('filterQuestions', () => {
  it('filters by category and has entries in every category', () => {
    expect(filterQuestions('all')).toHaveLength(QUESTION_BANK.length)
    expect(filterQuestions('technical').every((question) => question.category === 'technical')).toBe(true)
    expect(filterQuestions('technical').length).toBeGreaterThan(0)
  })

  it('filters by role pack keeping software and general questions', () => {
    const questions = filterQuestions('all', 'software')
    expect(questions.length).toBeGreaterThan(0)
    expect(
      questions.every(
        (question) => question.packs.includes('software') || question.packs.includes('general'),
      ),
    ).toBe(true)
  })
})

describe('feedbackFor', () => {
  it('scores an empty answer low and returns tips', () => {
    const feedback = feedbackFor(emptyAnswer('q'))
    expect(feedback.score).toBeLessThanOrEqual(1)
    expect(feedback.max).toBe(6)
    expect(feedback.tips.length).toBeGreaterThan(0)
  })

  it('scores a strong first-person quantified answer highly with no tips', () => {
    const strong = {
      ...emptyAnswer('Q'),
      situation: 'Our team was facing a serious reliability problem in production.',
      task: 'I was asked to lead the investigation and fix the root cause.',
      action:
        'I traced the failing requests, added monitoring, and shipped a targeted fix that reduced errors.',
      result: 'Error rates dropped by 42% within a week.',
    }
    const feedback = feedbackFor(strong)
    expect(feedback.score).toBeGreaterThanOrEqual(5)
    expect(feedback.tips).toHaveLength(0)
  })
})

describe('randomQuestion', () => {
  it('can exclude the current question', () => {
    const next = randomQuestion(QUESTION_BANK[0]!.text)
    expect(next.text).not.toBe(QUESTION_BANK[0]!.text)
  })

  it('only picks questions from the chosen role pack', () => {
    const pool = filterQuestions('all', 'sales').map((question) => question.text)
    for (let i = 0; i < 50; i += 1) {
      expect(pool).toContain(randomQuestion(pool[0], 'sales').text)
    }
    expect(pool.some((text) => /sales pipeline/.test(text))).toBe(true)
    expect(pool.some((text) => /URL shortener/.test(text))).toBe(false)
  })
})

describe('hasUnsavedWork', () => {
  it('is false for no draft or a new draft with no STAR text', () => {
    expect(hasUnsavedWork(null)).toBe(false)
    expect(hasUnsavedWork({ ...emptyAnswer('Q'), situation: '   ' })).toBe(false)
  })

  it('is true once a new draft has STAR text', () => {
    expect(hasUnsavedWork({ ...emptyAnswer('Q'), result: 'Shipped it' })).toBe(true)
  })

  it('compares an edit with its saved version', () => {
    const saved = { ...emptyAnswer('Q'), situation: 'Context' }
    expect(hasUnsavedWork({ ...saved }, saved)).toBe(false)
    expect(hasUnsavedWork({ ...saved, action: 'I did it' }, saved)).toBe(true)
    expect(hasUnsavedWork({ ...saved, question: 'Q2' }, saved)).toBe(true)
  })
})
