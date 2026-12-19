import { describe, expect, it } from 'vitest'
import { BULLETS } from './bullets'
import {
  bulletIndexForNumber,
  challengeForNumber,
  emojiRow,
  gradeFor,
  permutationStride,
  randomPracticeIndex,
  RULE_MAX,
  scoreBullet,
  shareText,
  todaysChallenge,
  type RuleId,
} from './model'

const rule = (text: string, id: RuleId) => scoreBullet(text).rules.find((item) => item.id === id)!

const PERFECT = 'Resolved 60+ customer emails a day, cutting first-reply time from 9 hours to 2 and lifting CSAT to 94%.'

describe('scoreBullet: totals', () => {
  it('scores an empty answer as zero with every rule missed', () => {
    const score = scoreBullet('   ')
    expect(score.total).toBe(0)
    expect(score.wordCount).toBe(0)
    expect(score.rules.every((item) => item.status === 'miss' && item.points === 0)).toBe(true)
    expect(score.emoji).toBe('⬜⬜⬜⬜⬜')
  })

  it('gives a model bullet 100 with five green squares and no tips', () => {
    const score = scoreBullet(PERFECT)
    expect(score.total).toBe(100)
    expect(score.emoji).toBe('🟩🟩🟩🟩🟩')
    expect(score.tips).toEqual([])
    expect(score.grade).toBe('Hire-worthy')
  })

  it('has rule maxima that add up to 100', () => {
    expect(Object.values(RULE_MAX).reduce((sum, value) => sum + value, 0)).toBe(100)
  })

  it('always returns an integer total between 0 and 100 that equals the rule points', () => {
    const pool = [
      'Led', 'helped', 'I', 'my', 'we', '2023', '40%', '$5K', 'team', 'player', 'cutting', 'costs', 'to', 'reduce',
      'synergy', 'passionate', 'responsible', 'for', 'customers', 'in', 'several', '3', 'hours', 'resulting',
      'image', 'Phase', 'from', '9', 'Built', '—', '•', 'Q3', 'and', 'the', 'hard-working', 'ninja', '',
    ]
    let seed = 42
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31
      return seed / 2 ** 31
    }
    for (let round = 0; round < 500; round += 1) {
      const length = Math.floor(random() * 60)
      const text = Array.from({ length }, () => pool[Math.floor(random() * pool.length)]).join(' ')
      const score = scoreBullet(text)
      expect(Number.isInteger(score.total)).toBe(true)
      expect(score.total).toBeGreaterThanOrEqual(0)
      expect(score.total).toBeLessThanOrEqual(100)
      expect(score.total).toBe(score.rules.reduce((sum, item) => sum + item.points, 0))
      expect([...score.emoji]).toHaveLength(5)
    }
  })

  it('ignores list markers and quotes around the bullet', () => {
    expect(scoreBullet(`• ${PERFECT}`).total).toBe(100)
    expect(scoreBullet(`- "${PERFECT}"`).total).toBe(100)
  })
})

describe('scoreBullet: action verb', () => {
  it('passes a strong past-tense verb from the list', () => {
    expect(rule('Spearheaded a pricing review', 'verb')).toMatchObject({ status: 'pass', points: 25 })
    expect(rule('Led a team of 5', 'verb').status).toBe('pass')
    expect(rule('Cut costs by 10%', 'verb').status).toBe('pass')
  })

  it('accepts any "-ed" verb that is not on a weak list', () => {
    expect(rule('Reorganised the stockroom', 'verb').status).toBe('pass')
    expect(rule('Digitised 4,000 patient records', 'verb').status).toBe('pass')
    expect(rule('Co-founded a coding club', 'verb').status).toBe('pass')
  })

  it('rejects weak "-ed" verbs and adjectives that end in "-ed"', () => {
    expect(rule('Helped the team', 'verb')).toMatchObject({ status: 'miss', points: 0 })
    expect(rule('Assisted with audits', 'verb').status).toBe('miss')
    expect(rule('Worked on billing', 'verb').status).toBe('miss')
    expect(rule('Experienced in retail', 'verb').status).toBe('miss')
    expect(rule('Self-motivated analyst', 'verb').status).toBe('miss')
    expect(rule('Exceed targets every month', 'verb').status).toBe('partial')
  })

  it('gives partial credit for present tense and suggests the past tense', () => {
    const manage = rule('Manage a team of 5', 'verb')
    expect(manage).toMatchObject({ status: 'partial', points: 12 })
    expect(scoreBullet('Manage a team of 5').tips.join(' ')).toContain('"Managed"')
    expect(scoreBullet('Leading weekly stand-ups').tips.join(' ')).toContain('"Led"')
    expect(rule('Reducing churn', 'verb').status).toBe('partial')
    expect(rule('Simplifies onboarding', 'verb').status).toBe('partial')
  })

  it('gives partial credit for flat verbs like "Handled"', () => {
    expect(rule('Handled 60 calls a day', 'verb')).toMatchObject({ status: 'partial', points: 12 })
  })

  it('looks past one leading adverb', () => {
    expect(rule('Successfully reduced churn', 'verb').status).toBe('pass')
  })

  it('misses nouns and pronouns', () => {
    expect(rule('Customer emails and calls', 'verb').status).toBe('miss')
    expect(rule('I reduced costs', 'verb').status).toBe('miss')
  })
})

describe('scoreBullet: metric', () => {
  it('passes numbers, percentages, money, time and scale', () => {
    for (const text of [
      'Answered 45 calls',
      'Lifted margin 12%',
      'Saved $40,000',
      'Raised £1.2M',
      'Grew revenue 3x',
      'Cut setup to 15 minutes',
      'Served 1,200 guests',
      'Trained five new hires',
      'Doubled sign-ups',
      'Closed $250K in deals',
    ]) {
      expect(rule(text, 'metric').status, text).toBe('pass')
    }
  })

  it('ignores lone years', () => {
    expect(rule('Joined the team in 2023', 'metric')).toMatchObject({ status: 'miss', note: 'A year isn’t a result' })
    expect(rule('Ran the shop from 2019 to 2023', 'metric').status).toBe('miss')
    expect(rule('Promoted in March 2024, then led audits', 'metric').status).toBe('miss')
    expect(rule('2022', 'metric').status).toBe('miss')
  })

  it('still counts a year-shaped number when it counts something', () => {
    expect(rule('Answered 2000 calls a month', 'metric').status).toBe('pass')
    expect(rule('Grew sales in 2023 by 40%', 'metric').status).toBe('pass')
    expect(rule('Raised $2024 for charity', 'metric').status).toBe('pass')
  })

  it('does not count digits glued to words', () => {
    expect(rule('Owned the Q3 roadmap', 'metric').status).toBe('miss')
    expect(rule('Moved files to S3', 'metric').status).toBe('miss')
  })

  it('gives partial credit for vague amounts', () => {
    expect(rule('Trained several new hires', 'metric')).toMatchObject({ status: 'partial', points: 10 })
    expect(scoreBullet('Trained several new hires').tips.join(' ')).toContain('"several"')
  })
})

describe('scoreBullet: outcome', () => {
  it('passes result words and phrases', () => {
    for (const text of [
      'Reduced churn',
      'Rebuilt the form, increasing sign-ups',
      'Fixed the queue, saving 3 hours',
      'Cutting costs',
      'Growing the list',
      'Launched a rota resulting in fewer gaps',
      'Ran audits leading to a cleaner ledger',
      'Rewrote the guide so that new staff ramp faster',
      'Moved response time from 9 hours to 2',
      'Closed tickets 30% faster',
      'Built a dashboard to reduce churn',
    ]) {
      expect(rule(text, 'impact').status, text).toBe('pass')
    }
  })

  it('gives partial credit for "to <verb>" purpose clauses', () => {
    expect(rule('Built a dashboard to track churn', 'impact')).toMatchObject({ status: 'partial', points: 12 })
    expect(rule('Wrote scripts to quickly flag fraud', 'impact').status).toBe('partial')
  })

  it('misses when there is no outcome', () => {
    expect(rule('Answered customer emails', 'impact').status).toBe('miss')
    expect(rule('Talked to customers', 'impact').status).toBe('miss')
  })
})

describe('scoreBullet: length', () => {
  const words = (count: number) => Array.from({ length: count }, () => 'word').join(' ')

  it('passes 10 to 28 words', () => {
    expect(rule(words(10), 'length')).toMatchObject({ status: 'pass', points: 15 })
    expect(rule(words(28), 'length')).toMatchObject({ status: 'pass', points: 15 })
  })

  it('gives partial credit just outside the range', () => {
    expect(rule(words(9), 'length')).toMatchObject({ status: 'partial', points: 8 })
    expect(rule(words(29), 'length')).toMatchObject({ status: 'partial', points: 8 })
    expect(rule(words(5), 'length')).toMatchObject({ status: 'partial', points: 4 })
    expect(rule(words(40), 'length')).toMatchObject({ status: 'partial', points: 4 })
  })

  it('misses very short or very long bullets', () => {
    expect(rule(words(2), 'length')).toMatchObject({ status: 'miss', points: 0 })
    expect(rule(words(50), 'length')).toMatchObject({ status: 'miss', points: 0 })
  })

  it('does not count stray punctuation as words', () => {
    expect(scoreBullet('Led — the — team').wordCount).toBe(3)
  })
})

describe('scoreBullet: weak openers', () => {
  it.each([
    'Responsible for answering emails',
    'I was responsible for billing',
    'Helped with social media',
    'Assisted the manager',
    'Worked on the API',
    'Duties included stocking shelves',
    'Duties: stocking shelves',
    'Tasked with reporting',
    'Involved in hiring',
    'Participated in audits',
    'In charge of the till',
  ])('flags "%s"', (text) => {
    expect(rule(text, 'opener')).toMatchObject({ status: 'miss', points: 0 })
  })

  it('passes a direct opener and words that merely start the same way', () => {
    expect(rule('Led audits for 4 clients', 'opener').status).toBe('pass')
    expect(rule('Helpdesk lead for 400 staff', 'opener').status).toBe('pass')
  })

  it("doesn't repeat the verb tip when the opener tip already covers it", () => {
    const tips = scoreBullet('Helped with social media').tips
    expect(tips.some((tip) => tip.includes('Drop "helped"'))).toBe(true)
    expect(tips.some((tip) => tip.startsWith('Swap "Helped"'))).toBe(false)
  })
})

describe('scoreBullet: first person', () => {
  it.each(['I reduced costs', 'i reduced costs', 'Cut my team’s costs', 'Grew our revenue', 'We shipped 4 apps', 'Coached me and 3 others', "Led launches, I'm proud"])(
    'flags "%s"',
    (text) => {
      expect(rule(text, 'person')).toMatchObject({ status: 'miss', points: 0 })
    },
  )

  it.each([
    'Redesigned the image pipeline',
    'Ran the imagery team',
    'Met every mystery-shopper target',
    'Tracked weather data, i.e. rainfall',
    'Ran a Phase I trial',
    'Worked in a Level I trauma centre',
    'Tuned I/O throughput',
    'Shipped to Myanmar and Wellington',
  ])('does not flag "%s"', (text) => {
    expect(rule(text, 'person').status).toBe('pass')
  })
})

describe('scoreBullet: buzzwords', () => {
  it.each(['team player', 'hard-working', 'hardworking', 'synergy', 'results-driven', 'go-getter', 'detail-oriented', 'passionate'])(
    'flags "%s"',
    (word) => {
      expect(rule(`Cut costs 10% as a ${word} lead`, 'buzzwords')).toMatchObject({ status: 'miss', points: 0 })
    },
  )

  it('passes plain language', () => {
    expect(rule(PERFECT, 'buzzwords').status).toBe('pass')
  })
})

describe('emoji summary', () => {
  it('maps statuses to squares', () => {
    expect(emojiRow(['pass', 'partial', 'miss', 'pass', 'pass'])).toBe('🟩🟨⬜🟩🟩')
  })

  it('summarises verb, number, outcome, length and clean language in order', () => {
    // Present tense (partial), a number, no outcome, 6 words (partial), clean.
    expect(scoreBullet('Manage social media for 5 brands').emoji).toBe('🟨🟩⬜🟨🟩')
  })

  it('turns the clean square yellow for one issue and white for two or more', () => {
    const oneIssue = 'Cut our costs 30% by renegotiating 12 supplier contracts across 3 regions this year'
    const twoIssues = 'As a passionate lead, cut our costs 30% by renegotiating 12 supplier contracts across 3 regions'
    expect(scoreBullet(oneIssue).squares[4]).toBe('partial')
    expect(scoreBullet(twoIssues).squares[4]).toBe('miss')
  })
})

describe('gradeFor', () => {
  it('labels score bands', () => {
    expect(gradeFor(95)).toBe('Hire-worthy')
    expect(gradeFor(80)).toBe('Strong')
    expect(gradeFor(60)).toBe('Solid start')
    expect(gradeFor(30)).toBe('Getting there')
    expect(gradeFor(5)).toBe('Keep going')
  })
})

describe('bullet content', () => {
  it('has at least 60 complete, unique entries across many roles', () => {
    expect(BULLETS.length).toBeGreaterThanOrEqual(60)
    for (const entry of BULLETS) {
      expect(entry.role.trim(), JSON.stringify(entry)).not.toBe('')
      expect(entry.weak.trim()).not.toBe('')
      expect(entry.hint.trim()).not.toBe('')
      expect(entry.strong.trim()).not.toBe('')
    }
    expect(new Set(BULLETS.map((entry) => entry.weak)).size).toBe(BULLETS.length)
    expect(new Set(BULLETS.map((entry) => entry.role)).size).toBeGreaterThanOrEqual(50)
  })

  it.each(BULLETS.map((entry) => [entry.role, entry.strong] as const))('scores the %s model rewrite at least 80', (_role, strong) => {
    expect(scoreBullet(strong).total).toBeGreaterThanOrEqual(80)
  })

  it.each(BULLETS.map((entry) => [entry.role, entry.weak] as const))('scores the %s weak bullet at most 40', (_role, weak) => {
    expect(scoreBullet(weak).total).toBeLessThanOrEqual(40)
  })
})

describe('daily puzzle selection', () => {
  const size = BULLETS.length

  it('walks every bullet once per cycle', () => {
    const seen = new Set(Array.from({ length: size }, (_, offset) => bulletIndexForNumber(offset + 1)))
    expect(seen.size).toBe(size)
  })

  it('never gives neighbouring days neighbouring list items', () => {
    for (let number = -size; number <= size * 3; number += 1) {
      const gap = Math.abs(bulletIndexForNumber(number) - bulletIndexForNumber(number + 1))
      expect([0, 1, size - 1]).not.toContain(gap)
    }
  })

  it('is deterministic and handles pre-launch numbers', () => {
    expect(bulletIndexForNumber(12)).toBe(bulletIndexForNumber(12))
    expect(bulletIndexForNumber(1 + size)).toBe(bulletIndexForNumber(1))
    const preview = bulletIndexForNumber(0)
    expect(preview).toBeGreaterThanOrEqual(0)
    expect(preview).toBeLessThan(size)
  })

  it('picks a stride that terminates and stays valid for awkward list sizes', () => {
    expect(permutationStride(60) % 60).not.toBe(1)
    for (const n of [1, 2, 3, 4, 5, 6, 7, 10, 12, 61, 72, 97]) {
      const stride = permutationStride(n)
      const positions = new Set(Array.from({ length: n }, (_, k) => (stride * k) % n))
      expect(positions.size).toBe(n)
    }
  })

  it('returns the same challenge all day and a new one tomorrow', () => {
    const morning = todaysChallenge(new Date(2027, 0, 1, 0, 0, 1))
    const night = todaysChallenge(new Date(2027, 0, 1, 23, 59, 59))
    const tomorrow = todaysChallenge(new Date(2027, 0, 2, 0, 0, 0))
    expect(night).toEqual(morning)
    expect(morning.number).toBe(12)
    expect(tomorrow.number).toBe(13)
    expect(tomorrow.weak).not.toBe(morning.weak)
  })

  it('exposes only number, role, weak and hint for today', () => {
    const challenge = todaysChallenge(new Date(2026, 11, 21, 9))
    expect(Object.keys(challenge).sort()).toEqual(['hint', 'number', 'role', 'weak'])
    expect(challenge.number).toBe(1)
    const full = challengeForNumber(1)
    expect(full.weak).toBe(challenge.weak)
    expect(BULLETS[full.index]!.strong).toBe(full.strong)
  })
})

describe('randomPracticeIndex', () => {
  it('avoids excluded bullets', () => {
    for (let step = 0; step < 50; step += 1) {
      const random = () => step / 50
      expect([3, 7]).not.toContain(randomPracticeIndex([3, 7], random))
    }
  })

  it('stays in range at the edges of the random source', () => {
    expect(randomPracticeIndex([], () => 0)).toBe(0)
    expect(randomPracticeIndex([], () => 0.999999)).toBe(BULLETS.length - 1)
    expect(randomPracticeIndex([0], () => 0, 1)).toBe(0)
  })
})

describe('shareText', () => {
  it('formats the result for pasting', () => {
    expect(shareText({ number: 12, score: 86, emoji: '🟩🟩🟩🟨⬜', streak: 4, url: 'https://example.test/daily' })).toBe(
      'Daily Bullet #12 · 86/100\n🟩🟩🟩🟨⬜ · 🔥 4-day streak\nhttps://example.test/daily',
    )
  })

  it('labels pre-launch days as a preview', () => {
    expect(shareText({ number: 0, score: 50, emoji: '⬜⬜⬜⬜⬜', streak: 1, url: 'u' })).toMatch(/^Daily Bullet \(preview\) · 50\/100/)
  })
})
