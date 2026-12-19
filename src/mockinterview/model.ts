import { QUESTION_BANK, type Question, type QuestionCategory, type RolePack } from '../interview/model'

/** Same value as `STORAGE_KEY` in ./store; kept here so the homepage summary needs no store import. */
export const MOCK_INTERVIEW_STORAGE_KEY = 'mock-interview-v1'

export const TARGET_MIN_SEC = 60
export const TARGET_MAX_SEC = 120
export const SLOW_WPM = 110
export const FAST_WPM = 170
/** Typical conversational pace, used to estimate length when no time is given. */
export const ESTIMATE_WPM = 140
export const HISTORY_LIMIT = 30
/** Practice days kept for the streak; well over a year. */
export const DAY_LIMIT = 400
/** Fluency credit (fillers, hedges) only counts in full once an answer has this many words. */
export const FLUENCY_FULL_WORDS = 40

// ---------------------------------------------------------------------------
// Tokenising
// ---------------------------------------------------------------------------

type Token = { kind: 'word' | 'punct'; value: string }

const TOKEN_RE = /[$£€₹]?\d+(?:[.,]\d+)*%?|\p{L}+(?:['-]\p{L}+)*|[,.;:!?]/gu

export const normalizeText = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    // Dashes and spaced hyphens set off asides the way commas do ("it was — like — huge").
    .replace(/[–—]|\s-\s/g, ' , ')

const tokenize = (text: string): Token[] =>
  Array.from(normalizeText(text).matchAll(TOKEN_RE), (match) => ({
    kind: /^[,.;:!?]$/.test(match[0]) ? 'punct' : 'word',
    value: match[0],
  }))

const wordAt = (tokens: Token[], index: number): string | null => {
  const token = tokens[index]
  return token?.kind === 'word' ? token.value : null
}

const punctAt = (tokens: Token[], index: number): string | null => {
  const token = tokens[index]
  return token?.kind === 'punct' ? token.value : null
}

export const countWords = (text: string): number =>
  tokenize(text).filter((token) => token.kind === 'word').length

// ---------------------------------------------------------------------------
// Fillers and hedges
// ---------------------------------------------------------------------------

export interface PhraseCount {
  word: string
  count: number
}

const HESITATIONS: { label: string; test: (word: string) => boolean }[] = [
  { label: 'um', test: (word) => /^u+h?m+$/.test(word) },
  { label: 'uh', test: (word) => /^u+h+$/.test(word) },
  { label: 'erm', test: (word) => /^e+r+m+$/.test(word) },
  // "err" is a real word, so only "er" and a drawn-out "errr" count.
  { label: 'er', test: (word) => word === 'er' || /^er{3,}$/.test(word) },
  { label: 'ah', test: (word) => /^a+h+$/.test(word) },
]

const isHesitation = (word: string | null): boolean =>
  word !== null && HESITATIONS.some((item) => item.test(word))

/** Words that make "like" a verb or a comparison ("I would like to", "looks like"). */
const LIKE_GUARDS = new Set([
  'i', 'you', 'we', 'they', 'he', 'she', 'people', 'would', "i'd", "you'd", "we'd", "they'd", "he'd", "she'd",
  'to', 'do', 'does', 'did', "don't", "doesn't", "didn't", 'really', 'also', 'not', 'just',
  'things', 'something', 'anything', 'nothing', 'look', 'looks', 'looked', 'looking',
  'feel', 'feels', 'felt', 'feeling', 'seem', 'seems', 'seemed', 'sound', 'sounds', 'sounded',
  'more', 'less', 'much', 'exactly',
])

/** Words after "like" that mark it as a filler ("it was like totally broken"). */
const LIKE_INTENSIFIERS = new Set([
  'totally', 'really', 'literally', 'basically', 'actually', 'honestly', 'so', 'super', 'very', 'just',
])

/** "do you know", "let you know", "what you know" are questions or content, not fillers. */
const YOU_KNOW_GUARDS = new Set([
  'do', 'does', 'did', "don't", "doesn't", "didn't", 'if', 'as', 'would', 'will', 'whether',
  'what', 'that', 'who', 'all', 'everything', 'anything', 'let', 'make',
])

/** "a kind of", "the sort of", "what kind of" use the noun, not the filler. */
const KIND_OF_GUARDS = new Set([
  'a', 'an', 'the', 'this', 'that', 'these', 'those', 'what', 'which', 'any', 'some', 'every', 'each',
  'one', 'same', 'my', 'your', 'our', 'their', 'his', 'her', 'its', 'no', 'right', 'wrong', 'different',
  'certain', 'similar', 'other', 'new', 'best', 'worst', 'first', 'very',
])

const isLikeFiller = (tokens: Token[], index: number): boolean => {
  const prevWord = wordAt(tokens, index - 1)
  if (prevWord !== null && LIKE_GUARDS.has(prevWord)) return false
  const nextWord = wordAt(tokens, index + 1)
  if (punctAt(tokens, index - 1) === ',' || punctAt(tokens, index + 1) === ',') return true
  if (isHesitation(prevWord) || isHesitation(nextWord)) return true
  const afterNext = wordAt(tokens, index + 2)
  if ((nextWord === 'you' && afterNext === 'know') || (nextWord === 'i' && afterNext === 'mean')) return true
  return nextWord !== null && LIKE_INTENSIFIERS.has(nextWord)
}

/** "kind of" / "sort of" as a softener, not "the kind of team". */
const isSoftener = (tokens: Token[], index: number): boolean => {
  const prevWord = wordAt(tokens, index - 1)
  if (prevWord !== null && KIND_OF_GUARDS.has(prevWord)) return false
  const nextWord = wordAt(tokens, index + 2)
  return !(nextWord !== null && ['you', 'him', 'her', 'them'].includes(nextWord))
}

const pairAt = (tokens: Token[], index: number, first: string, second: string): boolean =>
  wordAt(tokens, index) === first && wordAt(tokens, index + 1) === second

export const FILLER_ORDER = [
  'um', 'uh', 'erm', 'er', 'ah', 'like', 'you know', 'I mean', 'basically', 'actually', 'literally', 'kind of', 'sort of',
] as const

export const HEDGE_ORDER = ['I think', 'maybe', 'I guess', 'probably', 'sort of'] as const

const tally = (labels: string[], order: readonly string[]): PhraseCount[] => {
  const counts = new Map<string, number>()
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1)
  return [...counts.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || order.indexOf(a.word) - order.indexOf(b.word))
}

export function findFillers(text: string): PhraseCount[] {
  const tokens = tokenize(text)
  const found: string[] = []
  tokens.forEach((token, index) => {
    if (token.kind !== 'word') return
    const word = token.value
    const hesitation = HESITATIONS.find((item) => item.test(word))
    if (hesitation) found.push(hesitation.label)
    else if (word === 'basically' || word === 'actually' || word === 'literally') found.push(word)
    else if (word === 'like' && isLikeFiller(tokens, index)) found.push('like')
    else if (word === 'kinda') found.push('kind of')
    else if (word === 'sorta') found.push('sort of')
    else if (pairAt(tokens, index, 'you', 'know')) {
      const prevWord = wordAt(tokens, index - 1)
      if (prevWord === null || !YOU_KNOW_GUARDS.has(prevWord)) found.push('you know')
    } else if (pairAt(tokens, index, 'i', 'mean')) {
      const prevWord = wordAt(tokens, index - 1)
      const nextWord = wordAt(tokens, index + 2)
      if (prevWord !== 'what' && prevWord !== 'do' && nextWord !== 'it') found.push('I mean')
    } else if (pairAt(tokens, index, 'kind', 'of') && isSoftener(tokens, index)) found.push('kind of')
    else if (pairAt(tokens, index, 'sort', 'of') && isSoftener(tokens, index)) found.push('sort of')
  })
  return tally(found, FILLER_ORDER)
}

export function findHedges(text: string): PhraseCount[] {
  const tokens = tokenize(text)
  const found: string[] = []
  tokens.forEach((token, index) => {
    if (token.kind !== 'word') return
    const word = token.value
    if (word === 'maybe' || word === 'probably') found.push(word)
    else if (word === 'sorta') found.push('sort of')
    else if (pairAt(tokens, index, 'i', 'guess')) found.push('I guess')
    else if (pairAt(tokens, index, 'i', 'think')) {
      const prevWord = wordAt(tokens, index - 1)
      const nextWord = wordAt(tokens, index + 2)
      if (prevWord !== 'what' && !(nextWord && ['about', 'of', 'through', 'back'].includes(nextWord))) {
        found.push('I think')
      }
    } else if (pairAt(tokens, index, 'sort', 'of') && isSoftener(tokens, index)) found.push('sort of')
  })
  return tally(found, HEDGE_ORDER)
}

const sumCounts = (items: PhraseCount[]): number => items.reduce((sum, item) => sum + item.count, 0)

// ---------------------------------------------------------------------------
// STAR coverage and metrics
// ---------------------------------------------------------------------------

export const STAR_PARTS = ['situation', 'task', 'action', 'result'] as const
export type StarPart = (typeof STAR_PARTS)[number]
export type StarCoverage = Record<StarPart, boolean>

export const STAR_LABELS: Record<StarPart, string> = {
  situation: 'Situation',
  task: 'Task',
  action: 'Action',
  result: 'Result',
}

const STAR_CUES: Record<StarPart, RegExp[]> = {
  situation: [
    /\b(?:at|in) my (?:last|previous|current|old|first) (?:job|role|company|team|position|internship|startup)\b/,
    /\b(?:when|while) i (?:was|worked)\b/,
    /\bwhile working\b/,
    /\bback in\b/,
    /\b(?:last|this) (?:year|quarter|month|summer|spring|autumn|fall|winter)\b/,
    /\b(?:years|months|weeks) ago\b/,
    /\bthe (?:situation|context|background|challenge|problem|issue) (?:was|is)\b/,
    /\bthere was (?:a|an)\b/,
    /\bat the time\b/,
    /\bwe were (?:working|building|facing|trying|launching|running|about|behind)\b/,
    /\bour team (?:was|had)\b/,
    /\bi was working\b/,
  ],
  task: [
    /\bmy (?:goal|task|job|role|responsibility|aim|objective|mission) (?:was|is)\b/,
    /\bi was (?:responsible|tasked|asked|in charge|hired|brought in)\b/,
    /\bresponsible for\b/,
    /\b(?:i|we) (?:needed|had) to\b/,
    /\bthe (?:goal|task|aim|objective|target|brief) (?:was|is)\b/,
    /\basked me to\b/,
    /\bit was (?:up to me|my job)\b/,
    /\bi owned\b/,
  ],
  action: [
    /\bi (?:then |also |first |quickly |personally |immediately )?(?:decided|led|built|created|organi[sz]ed|set up|started|proposed|designed|wrote|implemented|introduced|analy[sz]ed|met|scheduled|ran|drove|coordinated|took|made|focused|changed|fixed|suggested|asked|listened|used|collaborated|mentored|negotiated|prioriti[sz]ed|rewrote|refactored|launched|shipped|automated|tested|reached out|talked|spoke|worked with|brought|gathered|interviewed|researched|presented|planned|investigated|documented|trained|redesigned|simplified|broke|paired|sat down|called|reviewed)\b/,
    /\b(?:so|then|next|first|after that) i\b/,
    /\bmy approach was\b/,
    /\bwhat i did\b/,
  ],
  result: [
    /\bas a result\b/,
    /\bthe result\b/,
    /\bresult(?:s|ed)? in\b/,
    /\boutcome\b/,
    /\bin the end\b/,
    /\bby the end\b/,
    /\bultimately\b/,
    /\b(?:which|that|this|it) led to\b/,
    /\bwe (?:achieved|hit|won|delivered|exceeded|beat)\b/,
    // Outcome verbs need a clear subject or a number, so "as traffic grew" (context) doesn't count.
    /\b(?:we|i|it|this|that|which|they) (?:increased|reduced|improved|saved|grew|boosted|lowered|raised|cut)\b/,
    /\b(?:increased|reduced|improved|saved|grew|boosted|lowered|raised|cut|fell|rose|dropped|jumped|climbed)(?: [\p{L}'-]+){0,3} [$£€₹]?\d/u,
    /\b(?:doubled|tripled|halved)\b/,
    /\b(?:i|we) learned\b/,
    /\bthe impact\b/,
  ],
}

const joinedWords = (text: string): string =>
  tokenize(text)
    .filter((token) => token.kind === 'word')
    .map((token) => token.value)
    .join(' ')

export function starCoverage(text: string): StarCoverage {
  const joined = joinedWords(text)
  return {
    situation: STAR_CUES.situation.some((cue) => cue.test(joined)),
    task: STAR_CUES.task.some((cue) => cue.test(joined)),
    action: STAR_CUES.action.some((cue) => cue.test(joined)),
    result: STAR_CUES.result.some((cue) => cue.test(joined)),
  }
}

// "one" is left out: "one day", "one of" are rarely metrics.
const NUMBER_WORDS =
  'two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion'
const UNIT_WORDS =
  'percent|per cent|times|x|k|m|bn|million|thousand|hundred|billion|hours?|days?|weeks?|months?|years?|minutes?|seconds?|users?|customers?|clients?|people|members?|engineers?|tickets?|bugs?|deals?|points?|leads?|accounts?|sales|downloads?|signups?|stars?'

const WORD_METRIC_RE = new RegExp(
  `\\b(?:doubled|tripled|quadrupled|halved|twice as)\\b(?!-)|\\b(?:${NUMBER_WORDS}) (?:${UNIT_WORDS})\\b`,
)
const UNIT_AFTER_RE = new RegExp(`^ (?:${UNIT_WORDS})\\b`)
const NUMBER_TOKEN_RE = /[$£€₹]?\d+(?:[.,]\d+)*%?/g

/**
 * True when the text has a number or metric. A bare year ("in 2019") does not
 * count unless a unit follows it ("2000 users").
 */
export function hasNumberOrMetric(text: string): boolean {
  const joined = joinedWords(text)
  if (WORD_METRIC_RE.test(joined)) return true
  for (const match of joined.matchAll(NUMBER_TOKEN_RE)) {
    const token = match[0]
    if (/^[$£€₹]|%$/.test(token)) return true
    const value = Number(token.replace(/,/g, ''))
    const looksLikeYear = /^\d{4}$/.test(token) && value >= 1900 && value <= 2099
    if (!looksLikeYear) return true
    const after = joined.slice((match.index ?? 0) + token.length)
    if (UNIT_AFTER_RE.test(after)) return true
  }
  return false
}

/** The part of the answer from the first result cue onwards, or all of it. */
export function resultSection(text: string): string {
  const joined = joinedWords(text)
  let start = -1
  for (const cue of STAR_CUES.result) {
    const index = joined.search(cue)
    if (index !== -1 && (start === -1 || index < start)) start = index
  }
  return start === -1 ? joined : joined.slice(start)
}

// ---------------------------------------------------------------------------
// Analysis
// ---------------------------------------------------------------------------

export type PaceBand = 'slow' | 'good' | 'fast'
export type LengthBand = 'short' | 'good' | 'long'
export type RuleId = 'star' | 'metric' | 'fillers' | 'hedges' | 'length' | 'pace'

export interface RuleResult {
  id: RuleId
  label: string
  points: number
  max: number
  /** False when the rule can't be judged (pace without a time). */
  applicable: boolean
  note: string
}

export interface AnswerInput {
  transcript: string
  /** Seconds spoken, or null when unknown. */
  durationSec?: number | null
}

export interface Analysis {
  wordCount: number
  durationSec: number | null
  /** Seconds used for the length check: the real time, or an estimate from the word count. */
  lengthSec: number
  lengthEstimated: boolean
  length: LengthBand
  wpm: number | null
  pace: PaceBand | null
  fillers: PhraseCount[]
  fillerTotal: number
  hedges: PhraseCount[]
  hedgeTotal: number
  star: StarCoverage
  starCount: number
  hasMetric: boolean
  score: number
  breakdown: RuleResult[]
  tips: string[]
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

export const paceBand = (wpm: number): PaceBand => (wpm < SLOW_WPM ? 'slow' : wpm > FAST_WPM ? 'fast' : 'good')

export const lengthBand = (seconds: number): LengthBand =>
  seconds < TARGET_MIN_SEC ? 'short' : seconds > TARGET_MAX_SEC ? 'long' : 'good'

const validDuration = (value: number | null | undefined): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null

const quote = (word: string): string => `“${word}”`

const listJoin = (items: string[]): string =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`

const STAR_TIPS: Record<StarPart, string> = {
  situation: 'Open with the situation: a sentence or two on where you were and what was at stake.',
  task: 'Name your task, e.g. “My goal was…” or “I was responsible for…”.',
  action: 'Say what you did, in the first person: “I decided…”, “I built…”.',
  result: 'Finish with the result: “As a result…” and what changed.',
}

const tipFor = (id: RuleId, analysis: Omit<Analysis, 'score' | 'breakdown' | 'tips'>): string => {
  switch (id) {
    case 'star': {
      const missing = STAR_PARTS.filter((part) => !analysis.star[part])
      if (missing.length === 1) return STAR_TIPS[missing[0]!]
      return `Cover all four STAR parts. Missing: ${listJoin(missing)}.`
    }
    case 'metric':
      return 'Put a number on the result, like “cut costs by 20%” or “saved 5 hours a week”.'
    case 'fillers': {
      const top = analysis.fillers[0]
      return top
        ? `Swap fillers for a short pause. You said ${quote(top.word)} ${plural(top.count, 'time')}.`
        : 'Swap fillers for a short pause.'
    }
    case 'hedges': {
      const top = analysis.hedges[0]
      return top
        ? `Sound more certain: you hedged ${plural(analysis.hedgeTotal, 'time')}, mostly with ${quote(top.word)}.`
        : 'Sound more certain: state what you did plainly.'
    }
    case 'length': {
      const about = analysis.lengthEstimated ? `about ${analysis.lengthSec} s when spoken` : `${analysis.lengthSec} s`
      return analysis.length === 'short'
        ? `Go a bit longer: ${about}. Aim for ${TARGET_MIN_SEC}–${TARGET_MAX_SEC} s with a clear result.`
        : `Tighten it up: ${about}. Aim for ${TARGET_MIN_SEC}–${TARGET_MAX_SEC} s and trim the backstory.`
    }
    case 'pace':
      return analysis.pace === 'fast'
        ? `Slow down a touch: ${analysis.wpm} words a minute. Pause between each part.`
        : `Pick up the pace a little: ${analysis.wpm} words a minute. Aim for ${SLOW_WPM}–${FAST_WPM}.`
  }
}

const GROWTH_TIPS = [
  'Record it again and try to beat this score.',
  'Try a new category to stretch yourself.',
]

export const EMPTY_ANSWER_TIP = 'Say or type your answer, then score it.'

/**
 * Scores an answer out of 100 with a per-rule breakdown. Every rule is
 * deterministic: STAR cues (40), a number in the result (10), fillers (15),
 * hedges (10), length (15) and pace (10, only when a time is known). The score
 * is the share of points earned across the rules that apply.
 */
export function analyzeAnswer({ transcript, durationSec }: AnswerInput): Analysis {
  const wordCount = countWords(transcript)
  const duration = validDuration(durationSec)
  const fillers = findFillers(transcript)
  const hedges = findHedges(transcript)
  const fillerTotal = sumCounts(fillers)
  const hedgeTotal = sumCounts(hedges)
  const star = starCoverage(transcript)
  const starCount = STAR_PARTS.filter((part) => star[part]).length
  const hasMetric = hasNumberOrMetric(resultSection(transcript))
  const lengthEstimated = duration === null
  const lengthSec = Math.round(duration ?? (wordCount / ESTIMATE_WPM) * 60)
  const wpm = duration !== null && wordCount > 0 ? Math.round(wordCount / (duration / 60)) : null
  const pace = wpm === null ? null : paceBand(wpm)

  const base = {
    wordCount,
    durationSec: duration === null ? null : Math.round(duration),
    lengthSec,
    lengthEstimated,
    length: lengthBand(lengthSec),
    wpm,
    pace,
    fillers,
    fillerTotal,
    hedges,
    hedgeTotal,
    star,
    starCount,
    hasMetric,
  }

  const fluency = clamp01(wordCount / FLUENCY_FULL_WORDS)
  const fillerRate = wordCount > 0 ? (fillerTotal / wordCount) * 100 : 0
  const hedgeRate = wordCount > 0 ? (hedgeTotal / wordCount) * 100 : 0

  let lengthPoints = 15
  if (lengthSec < TARGET_MIN_SEC) lengthPoints = 15 * clamp01(lengthSec / TARGET_MIN_SEC)
  else if (lengthSec > TARGET_MAX_SEC) lengthPoints = 15 * clamp01(1 - (lengthSec - TARGET_MAX_SEC) / TARGET_MAX_SEC)

  let pacePoints = 0
  if (wpm !== null) {
    if (pace === 'good') pacePoints = 10
    else if (pace === 'slow') pacePoints = 10 * clamp01((wpm - 70) / (SLOW_WPM - 70))
    else pacePoints = 10 * clamp01((230 - wpm) / (230 - FAST_WPM))
  }

  const breakdown: RuleResult[] = [
    {
      id: 'star',
      label: 'STAR structure',
      points: starCount * 10,
      max: 40,
      applicable: true,
      note: `${starCount} of 4 parts`,
    },
    {
      id: 'metric',
      label: 'Number in the result',
      points: hasMetric ? 10 : 0,
      max: 10,
      applicable: true,
      note: hasMetric ? 'Found one' : 'None yet',
    },
    {
      id: 'fillers',
      label: 'Filler words',
      points: Math.round(15 * clamp01((8 - fillerRate) / 6) * fluency),
      max: 15,
      applicable: true,
      note: `${plural(fillerTotal, 'filler')}${wordCount > 0 ? `, ${fillerRate.toFixed(1)} per 100 words` : ''}`,
    },
    {
      id: 'hedges',
      label: 'Confident wording',
      points: Math.round(10 * clamp01((5 - hedgeRate) / 4) * fluency),
      max: 10,
      applicable: true,
      note: plural(hedgeTotal, 'hedge'),
    },
    {
      id: 'length',
      label: 'Length',
      points: Math.round(lengthPoints),
      max: 15,
      applicable: true,
      note: `${lengthEstimated ? 'About ' : ''}${lengthSec} s (target ${TARGET_MIN_SEC}–${TARGET_MAX_SEC} s)`,
    },
    {
      id: 'pace',
      label: 'Pace',
      points: Math.round(pacePoints),
      max: 10,
      applicable: wpm !== null,
      note: wpm === null ? 'Add your time to score pace' : `${wpm} words a minute`,
    },
  ]

  if (wordCount === 0) {
    return {
      ...base,
      score: 0,
      breakdown: breakdown.map((rule) => ({ ...rule, points: 0 })),
      tips: [EMPTY_ANSWER_TIP],
    }
  }

  const applicable = breakdown.filter((rule) => rule.applicable)
  const earned = applicable.reduce((sum, rule) => sum + rule.points, 0)
  const possible = applicable.reduce((sum, rule) => sum + rule.max, 0)
  const score = Math.max(0, Math.min(100, Math.round((earned / possible) * 100)))

  const tips = applicable
    .map((rule, order) => ({ rule, order, lost: rule.max - rule.points }))
    .filter((item) => item.lost > 0)
    .sort((a, b) => b.lost - a.lost || a.order - b.order)
    .slice(0, 3)
    .map((item) => tipFor(item.rule.id, base))
  for (const growth of GROWTH_TIPS) {
    if (tips.length >= 2) break
    tips.push(growth)
  }

  return { ...base, score, breakdown, tips }
}

export type ScoreBand = 'great' | 'good' | 'fair' | 'low'

export const scoreBand = (score: number): ScoreBand =>
  score >= 80 ? 'great' : score >= 60 ? 'good' : score >= 40 ? 'fair' : 'low'

export const SCORE_HEADLINES: Record<ScoreBand, string> = {
  great: 'Interview ready',
  good: 'Strong answer',
  fair: 'Good start',
  low: 'Keep going',
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

/** Questions for a role pack and category; role-specific ones come first. */
export function questionPool(pack: RolePack | 'all', category: QuestionCategory | 'all'): Question[] {
  const matches = QUESTION_BANK.filter(
    (question) =>
      (category === 'all' || question.category === category) &&
      (pack === 'all' || question.packs.includes(pack) || question.packs.includes('general')),
  )
  if (pack === 'all' || pack === 'general') return matches
  return [
    ...matches.filter((question) => question.packs.includes(pack)),
    ...matches.filter((question) => !question.packs.includes(pack)),
  ]
}

/** A random index in [0, length), never `exclude` when there is a choice. */
export function randomIndex(length: number, exclude = -1, random: () => number = Math.random): number {
  if (length <= 1) return 0
  if (exclude < 0 || exclude >= length) return Math.min(length - 1, Math.floor(random() * length))
  const pick = Math.min(length - 2, Math.floor(random() * (length - 1)))
  return pick >= exclude ? pick + 1 : pick
}

// ---------------------------------------------------------------------------
// History and streaks
// ---------------------------------------------------------------------------

export interface Attempt {
  id: string
  question: string
  score: number
  wpm: number | null
  fillers: number
  /** ISO timestamp. */
  date: string
}

export interface PersistedHistory {
  attempts: Attempt[]
  days: string[]
}

const newId = (): string => Math.random().toString(36).slice(2, 11)

export const createAttempt = (question: string, analysis: Analysis, now = new Date()): Attempt => ({
  id: newId(),
  question,
  score: analysis.score,
  wpm: analysis.wpm,
  fillers: analysis.fillerTotal,
  date: now.toISOString(),
})

/** Newest first, capped at `limit`. */
export const addAttempt = (attempts: Attempt[], attempt: Attempt, limit = HISTORY_LIMIT): Attempt[] =>
  [attempt, ...attempts].slice(0, limit)

export const bestScore = (attempts: Attempt[]): number =>
  attempts.reduce((best, attempt) => Math.max(best, attempt.score), 0)

export const bestScoreFor = (attempts: Attempt[], question: string): number | null => {
  const scores = attempts.filter((attempt) => attempt.question === question).map((attempt) => attempt.score)
  return scores.length > 0 ? Math.max(...scores) : null
}

const pad2 = (value: number): string => String(value).padStart(2, '0')

/** `YYYY-MM-DD` in local time. */
export const localDayKey = (date: Date): string =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`

export const dayKeyFromIso = (iso: string): string | null => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : localDayKey(date)
}

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

/** Sorted, unique, capped list of practice days. */
export const addPracticeDay = (days: string[], key: string, limit = DAY_LIMIT): string[] =>
  [...new Set([...days, key])].sort().slice(-limit)

/**
 * Consecutive local days with at least one attempt, ending today, or
 * yesterday if today has no attempt yet (so the streak survives until midnight).
 */
export function practiceStreak(dayKeys: Iterable<string>, now = new Date()): number {
  const days = new Set(dayKeys)
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (!days.has(localDayKey(cursor))) cursor.setDate(cursor.getDate() - 1)
  let streak = 0
  while (days.has(localDayKey(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const toAttempt = (value: unknown): Attempt | null => {
  if (!isRecord(value)) return null
  const score = value.score
  if (typeof score !== 'number' || !Number.isFinite(score)) return null
  const wpm = value.wpm
  const fillers = value.fillers
  return {
    id: typeof value.id === 'string' && value.id ? value.id : newId(),
    question: typeof value.question === 'string' ? value.question : '',
    score: Math.max(0, Math.min(100, Math.round(score))),
    wpm: typeof wpm === 'number' && Number.isFinite(wpm) ? Math.round(wpm) : null,
    fillers: typeof fillers === 'number' && Number.isFinite(fillers) ? Math.max(0, Math.round(fillers)) : 0,
    date: typeof value.date === 'string' ? value.date : '',
  }
}

/** Cleans whatever was stored into a valid history, dropping anything malformed. */
export function sanitizeHistory(value: unknown): PersistedHistory {
  const state = isRecord(value) ? value : {}
  const attempts = Array.isArray(state.attempts)
    ? state.attempts.map(toAttempt).filter((attempt): attempt is Attempt => attempt !== null).slice(0, HISTORY_LIMIT)
    : []
  const days = Array.isArray(state.days)
    ? [...new Set(state.days.filter((day): day is string => typeof day === 'string' && DAY_KEY_RE.test(day)))]
        .sort()
        .slice(-DAY_LIMIT)
    : []
  return { attempts, days }
}

/** True when `days` includes today (local time). */
export const practisedToday = (days: string[], now = new Date()): boolean => days.includes(localDayKey(now))

/** Streak from stored practice days plus the attempts' own dates. */
export const historyStreak = (history: PersistedHistory, now = new Date()): number =>
  practiceStreak(
    [
      ...history.days,
      ...history.attempts.map((attempt) => dayKeyFromIso(attempt.date)).filter((key): key is string => key !== null),
    ],
    now,
  )

export interface MockInterviewSummary {
  attempts: number
  bestScore: number
  lastScore: number | null
  streak: number
}

/**
 * Reads the persisted Mock Interview history (zustand shape `{ state, version }`)
 * for the homepage. Returns null when nothing usable is stored.
 */
export function readMockInterviewSummary(
  storage?: Pick<Storage, 'getItem'>,
  now = new Date(),
): MockInterviewSummary | null {
  let raw: string | null
  try {
    raw = (storage ?? globalThis.localStorage)?.getItem(MOCK_INTERVIEW_STORAGE_KEY) ?? null
  } catch {
    return null
  }
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(parsed) || !isRecord(parsed.state)) return null
  const history = sanitizeHistory(parsed.state)
  if (history.attempts.length === 0) return null
  return {
    attempts: history.attempts.length,
    bestScore: bestScore(history.attempts),
    lastScore: history.attempts[0]?.score ?? null,
    streak: historyStreak(history, now),
  }
}
