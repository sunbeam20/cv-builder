import { BULLETS } from './bullets'
import { puzzleLabel, puzzleNumber } from './progress'

/* ------------------------------------------------------------------ */
/* Scoring                                                             */
/* ------------------------------------------------------------------ */

export type RuleId = 'verb' | 'metric' | 'impact' | 'length' | 'opener' | 'person' | 'buzzwords'
export type RuleStatus = 'pass' | 'partial' | 'miss'

export interface RuleResult {
  id: RuleId
  label: string
  points: number
  max: number
  status: RuleStatus
  /** One-line explanation of what was found. */
  note: string
}

export interface BulletScore {
  total: number
  rules: RuleResult[]
  tips: string[]
  /** Five squares: verb, number, impact, length, clean language. */
  squares: RuleStatus[]
  emoji: string
  wordCount: number
  grade: string
}

export const RULE_MAX: Record<RuleId, number> = {
  verb: 25,
  metric: 25,
  impact: 20,
  length: 15,
  opener: 5,
  person: 5,
  buzzwords: 5,
}

export const RULE_LABELS: Record<RuleId, string> = {
  verb: 'Strong action verb',
  metric: 'A number',
  impact: 'An outcome',
  length: '10–28 words',
  opener: 'No weak opener',
  person: 'No I / my / we',
  buzzwords: 'No buzzwords',
}

export const IDEAL_WORDS = { min: 10, max: 28 } as const

/** Strong past-tense openers. Any other "-ed" verb not on the weak lists is accepted too. */
export const STRONG_VERBS: readonly string[] = [
  'accelerated', 'achieved', 'analysed', 'analyzed', 'architected', 'audited', 'automated', 'boosted',
  'built', 'championed', 'closed', 'coached', 'consolidated', 'converted', 'coordinated', 'created',
  'cultivated', 'cut', 'decreased', 'delivered', 'designed', 'developed', 'diagnosed', 'directed',
  'doubled', 'drafted', 'drove', 'earned', 'eliminated', 'engineered', 'established', 'exceeded',
  'expanded', 'forecast', 'founded', 'generated', 'grew', 'guided', 'halved', 'implemented', 'improved',
  'increased', 'initiated', 'introduced', 'launched', 'led', 'lifted', 'managed', 'mentored', 'migrated',
  'mobilised', 'modernised', 'modernized', 'negotiated', 'onboarded', 'optimised', 'optimized',
  'orchestrated', 'organised', 'organized', 'overhauled', 'oversaw', 'pioneered', 'prevented', 'processed',
  'produced', 'published', 'raised', 'ran', 'rebuilt', 'reconciled', 'recovered', 'recruited',
  'redesigned', 'reduced', 'refactored', 'resolved', 'restructured', 'revamped', 'rewrote', 'saved',
  'scaled', 'secured', 'shipped', 'shortened', 'simplified', 'slashed', 'sold', 'spearheaded',
  'standardised', 'standardized', 'streamlined', 'strengthened', 'taught', 'trained', 'transformed',
  'triaged', 'tripled', 'upgraded', 'won', 'wrote',
]

/** Irregular verbs: present, third-person and -ing forms mapped to the past tense. */
const IRREGULAR_PRESENT: Record<string, string> = {
  build: 'built', builds: 'built', building: 'built',
  drive: 'drove', drives: 'drove', driving: 'drove',
  grow: 'grew', grows: 'grew', growing: 'grew',
  lead: 'led', leads: 'led', leading: 'led',
  oversee: 'oversaw', oversees: 'oversaw', overseeing: 'oversaw',
  rebuild: 'rebuilt', rebuilds: 'rebuilt', rebuilding: 'rebuilt',
  rewrite: 'rewrote', rewrites: 'rewrote', rewriting: 'rewrote',
  run: 'ran', runs: 'ran', running: 'ran',
  sell: 'sold', sells: 'sold', selling: 'sold',
  teach: 'taught', teaches: 'taught', teaching: 'taught',
  win: 'won', wins: 'won', winning: 'won',
  write: 'wrote', writes: 'wrote', writing: 'wrote',
  cuts: 'cut', cutting: 'cut',
}

/** Openers that say "I was there" rather than "I did this". Score zero. */
const WEAK_VERBS = new Set([
  'am', 'are', 'assist', 'assisted', 'assisting', 'assists', 'attended', 'be', 'been', 'being',
  'contribute', 'contributed', 'contributing', 'dealt', 'did', 'do', 'does', 'doing', 'duties', 'duty',
  'get', 'getting', 'got', 'had', 'has', 'have', 'help', 'helped', 'helping', 'helps', 'involved', 'is',
  'made', 'make', 'makes', 'making', 'participate', 'participated', 'participating', 'responsible',
  'tasked', 'tried', 'try', 'trying', 'use', 'used', 'using', 'utilised', 'utilized', 'was', 'went',
  'were', 'work', 'worked', 'working', 'works',
])

/** Past-tense but flat: partial credit. */
const FLAT_VERBS = new Set([
  'answered', 'completed', 'conducted', 'ensured', 'handled', 'maintained', 'performed', 'provided', 'supported',
])

/** "-ed" words that are usually adjectives, not achievements. */
const NOT_VERBS = new Set([
  'accomplished', 'committed', 'dedicated', 'detailed', 'devoted', 'educated', 'experienced', 'interested',
  'motivated', 'qualified', 'seasoned', 'skilled', 'talented',
])

/** Rough stem so "reduce", "reduces", "reducing" and "reduced" line up. */
const stem = (word: string): string => {
  let base = word
  if (base.endsWith('ied') || base.endsWith('ies')) base = `${base.slice(0, -3)}y`
  else if (base.endsWith('ing')) base = base.slice(0, -3)
  else if (base.endsWith('ed') && !base.endsWith('eed')) base = base.slice(0, -2)
  else if (/(ss|sh|ch|x|z)es$/.test(base)) base = base.slice(0, -2)
  else if (base.endsWith('s') && !base.endsWith('ss')) base = base.slice(0, -1)
  if (base.length > 3 && base.endsWith('e')) base = base.slice(0, -1)
  const last = base.at(-1) ?? ''
  if (base.length > 3 && last === base.at(-2) && !'aeiou'.includes(last)) base = base.slice(0, -1)
  return base
}

const STRONG_SET = new Set(STRONG_VERBS)
const STEM_TO_PAST = new Map(
  STRONG_VERBS.filter((verb) => verb.endsWith('ed')).map((verb) => [stem(verb), verb] as const),
)

const capitalise = (word: string): string => (word ? word[0]!.toUpperCase() + word.slice(1) : word)

/** Lower-cased text with list markers and surrounding quotes removed. */
const normalise = (text: string): string =>
  text
    .trim()
    .replace(/^[\s\-–—•*·>]+/, '')
    .replace(/^["'“‘]+|["'”’]+$/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()

const countWords = (text: string): number => text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length

const firstWords = (normalised: string): string[] =>
  normalised
    .split(' ')
    .map((token) => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}-]+$/gu, ''))
    .filter(Boolean)

interface Found {
  points: number
  status: RuleStatus
  note: string
  tip?: string
}

const checkVerb = (words: string[]): Found & { weak: boolean } => {
  const max = RULE_MAX.verb
  let [word = ''] = words
  // Skip one filler adverb: "Successfully reduced…" still opens with a verb.
  if (word.endsWith('ly') && words.length > 1 && !STRONG_SET.has(word)) word = words[1] ?? ''
  const shown = capitalise(word)

  if (!word) return { points: 0, status: 'miss', note: 'No opening verb yet', weak: false, tip: 'Open with a strong past-tense verb like "Cut", "Led" or "Built".' }
  if (WEAK_VERBS.has(word)) {
    return {
      points: 0,
      status: 'miss',
      note: `"${shown}" is a weak opener`,
      weak: true,
      tip: `Swap "${shown}" for what you actually did: "Led", "Built", "Resolved"…`,
    }
  }
  if (STRONG_SET.has(word)) return { points: max, status: 'pass', note: `Opens with "${shown}"`, weak: false }
  if (FLAT_VERBS.has(word)) {
    return {
      points: 12,
      status: 'partial',
      note: `"${shown}" is a bit flat`,
      weak: false,
      tip: `"${shown}" works, but a sharper verb lands harder: try "Resolved", "Cut" or "Led".`,
    }
  }
  const adjective = NOT_VERBS.has(word) || /-(oriented|driven|focused|motivated|minded|rounded)$/.test(word)
  if (!adjective && word.length >= 5 && word.endsWith('ed') && !word.endsWith('eed')) {
    return { points: max, status: 'pass', note: `Opens with "${shown}"`, weak: false }
  }
  const past = IRREGULAR_PRESENT[word] ?? STEM_TO_PAST.get(stem(word))
  if (past && !adjective) {
    return {
      points: 12,
      status: 'partial',
      note: `"${shown}" isn't past tense`,
      weak: false,
      tip: `Use past tense: "${capitalise(past)}" reads stronger than "${shown}".`,
    }
  }
  return {
    points: 0,
    status: 'miss',
    note: `"${shown}" isn't an action verb`,
    weak: false,
    tip: 'Open with a strong past-tense verb like "Cut", "Led" or "Built".',
  }
}

const YEAR_CONTEXT = new Set([
  'in', 'since', 'during', 'by', 'from', 'until', 'till', 'through', 'of', 'before', 'after', 'circa', 'fy',
  'spring', 'summer', 'autumn', 'fall', 'winter', 'class', 'january', 'february', 'march', 'april', 'may',
  'june', 'july', 'august', 'september', 'october', 'november', 'december', 'jan', 'feb', 'mar', 'apr',
  'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
])
const YEAR_FOLLOWERS = new Set(['and', 'or', 'to', 'through', 'until', 'onwards', 'onward'])

const NUMBER_PATTERN =
  /(?<![\p{L}\d.])([$£€¥₹])?\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?:\s?(%|percent|pp|bps|k|m|mm|bn|b|x|st|nd|rd|th|h|hrs?|mins?|ms|s|d|wks?|mo|yrs?|\+)(?![\p{L}]))?(?![\p{L}\d])/giu

const NUMBER_WORDS =
  /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|hundred|thousand|million|billion|dozen|doubled|doubling|tripled|tripling|quadrupled|halved|halving|zero)\b/
const VAGUE_AMOUNTS = /\b(several|many|multiple|numerous|various|countless|dozens|hundreds|thousands|millions|lots of|a number of|a few)\b/

/** True when a bare 1900–2099 number reads as a calendar year, not a count. */
const looksLikeYear = (text: string, start: number, end: number, digits: string): boolean => {
  if (!/^(19|20)\d\d$/.test(digits)) return false
  const before = text.slice(0, start).trim().split(/\s+/).at(-1)?.replace(/[^\p{L}]/gu, '') ?? ''
  if (YEAR_CONTEXT.has(before)) return true
  const after = text.slice(end).trimStart()
  if (after === '' || /^[.,;:!?)\]–—/-]/.test(after)) return true
  const next = after.split(/\s+/)[0]?.replace(/[^\p{L}]/gu, '') ?? ''
  return YEAR_FOLLOWERS.has(next)
}

const checkMetric = (lower: string): Found => {
  const max = RULE_MAX.metric
  let sawYear = false
  for (const match of lower.matchAll(NUMBER_PATTERN)) {
    const [whole, currency, digits = '', suffix] = match
    const start = match.index ?? 0
    if (!currency && !suffix && looksLikeYear(lower, start, start + whole.length, digits)) {
      sawYear = true
      continue
    }
    const shown = whole.trim()
    return { points: max, status: 'pass', note: `Has a number: ${shown}` }
  }
  const word = NUMBER_WORDS.exec(lower)
  if (word) return { points: max, status: 'pass', note: `Has a number: ${word[1]}` }
  const vague = VAGUE_AMOUNTS.exec(lower)
  if (vague) {
    return {
      points: 10,
      status: 'partial',
      note: `"${vague[1]}" is vague`,
      tip: `Swap "${vague[1]}" for a real number. Estimates are fine: "about 40".`,
    }
  }
  return {
    points: 0,
    status: 'miss',
    note: sawYear ? 'A year isn’t a result' : 'No number yet',
    tip: 'Add a number: how many, how much, how fast or how often?',
  }
}

const IMPACT_FULL: RegExp[] = [
  /\b(increas|reduc|decreas|improv|boost|eliminat|accelerat|generat|exceed|surpass|outperform|minimi[sz]|maximi[sz]|slash|expand|shorten|quadrupl|recover|captur)\w*/,
  /\b(sav(e|es|ed|ing|ings)|cut|cuts|cutting|grow|grows|growing|growth|grew|grown|rais(ed|ing)|lift(ed|ing|s)?|lower(ed|ing)|doubl(ed|ing)|tripl(ed|ing)|halv(ed|ing)|sped|speeding|beat|beating|won|winning|earn(ed|ing)|prevent(ed|ing)|avoid(ed|ing)|fre(ed|eing)|enabling|allowing|ranked|rated|promoted|awarded)\b/,
  /\b(resulting in|leading to|led to|so that|ahead of schedule|under budget|on budget)\b/,
  /\bso (the |our )?(team|teams|staff|customers|clients|users|patients|students|they)\b/,
  /\b(up|down) (by )?[$£€]?\d/,
  /\bfrom [$£€]?\d[^.;]*?\bto [$£€]?\d/,
  /\d[\d,.]*\s?(%|x|k)?\s+(\w+\s+)?(faster|quicker|higher|fewer|less|lower|cheaper|more|better|shorter)\b/,
]

const PURPOSE_VERBS = new Set([
  'answer', 'attract', 'automate', 'book', 'build', 'catch', 'clear', 'close', 'cover', 'create', 'deliver',
  'drive', 'enable', 'engage', 'ensure', 'find', 'fix', 'flag', 'handle', 'help', 'hit', 'keep', 'launch',
  'make', 'manage', 'meet', 'modernise', 'modernize', 'monitor', 'organise', 'organize', 'plan', 'prepare',
  'protect', 'reach', 'resolve', 'retain', 'scale', 'secure', 'sell', 'serve', 'simplify', 'speed', 'spot',
  'standardise', 'standardize', 'stop', 'streamline', 'strengthen', 'support', 'track', 'train', 'win',
])

const checkImpact = (lower: string): Found => {
  const max = RULE_MAX.impact
  for (const pattern of IMPACT_FULL) {
    const match = pattern.exec(lower)
    if (match) return { points: max, status: 'pass', note: `Shows a result: "${match[0].trim()}"` }
  }
  for (const match of lower.matchAll(/\bto (?:\w+ly )?([a-z]+)\b/g)) {
    if (match[1] && PURPOSE_VERBS.has(match[1])) {
      return {
        points: 12,
        status: 'partial',
        note: `Has a purpose: "${match[0]}"`,
        tip: 'Good purpose. Now show the result: what went up, down or got saved?',
      }
    }
  }
  return {
    points: 0,
    status: 'miss',
    note: 'No outcome yet',
    tip: 'Show the result: what increased, dropped, or got saved because of you?',
  }
}

const checkLength = (wordCount: number): Found => {
  const { min, max: most } = IDEAL_WORDS
  const label = `${wordCount} word${wordCount === 1 ? '' : 's'}`
  if (wordCount >= min && wordCount <= most) return { points: RULE_MAX.length, status: 'pass', note: label }
  const short = wordCount < min
  const tip = short ? `Add detail: aim for ${min}–${most} words.` : `Trim it: aim for ${min}–${most} words.`
  if ((wordCount >= 7 && wordCount < min) || (wordCount > most && wordCount <= 35)) return { points: 8, status: 'partial', note: label, tip }
  if ((wordCount >= 4 && wordCount < 7) || (wordCount > 35 && wordCount <= 45)) return { points: 4, status: 'partial', note: label, tip }
  return { points: 0, status: 'miss', note: label, tip }
}

const LEADING_FILLER = new Set(['i', 'we', 'was', 'were', 'am', 'are', 'have', 'has', 'had', 'been', 'also', 'mainly', 'primarily'])
const WEAK_OPENERS = [
  'responsible for', 'helped', 'helping', 'help with', 'assisted', 'assisting', 'assist with', 'worked on',
  'working on', 'worked with', 'duties included', 'duties include', 'duties', 'tasked with', 'involved in',
  'participated in', 'in charge of',
]

const checkOpener = (normalised: string): Found => {
  const words = normalised.split(' ')
  let start = 0
  while (start < words.length - 1 && LEADING_FILLER.has(words[start]!.replace(/[^\p{L}]/gu, ''))) start += 1
  const rest = words.slice(start).join(' ')
  const hit = WEAK_OPENERS.find((phrase) => rest.startsWith(phrase) && !/[\p{L}]/u.test(rest.charAt(phrase.length)))
  if (hit) {
    return {
      points: 0,
      status: 'miss',
      note: `Starts with "${hit}"`,
      tip: `Drop "${hit}": say what you achieved, not what you were around for.`,
    }
  }
  return { points: RULE_MAX.opener, status: 'pass', note: 'Gets straight to the point' }
}

const FIRST_PERSON = new Set(['i', 'i’m', "i'm", "i've", 'i’ve', "i'd", 'i’d', "i'll", 'i’ll', 'me', 'my', 'myself', 'mine', 'we', "we're", 'we’re', "we've", 'we’ve', 'our', 'ours', 'ourselves'])
/** "Phase I", "Level I trauma centre": a Roman numeral, not a pronoun. */
const NUMERAL_CONTEXT = new Set(['phase', 'level', 'tier', 'stage', 'type', 'part', 'grade', 'class', 'series', 'chapter', 'volume', 'act', 'title', 'schedule', 'appendix'])

const checkPerson = (text: string): Found => {
  const cleaned = text.replace(/\bi\.e\.?/gi, ' ').replace(/\bi\/o\b/gi, ' ')
  const tokens = cleaned.split(/[^\p{L}'’]+/u).filter(Boolean)
  const found: string[] = []
  tokens.forEach((token, index) => {
    const lower = token.toLowerCase()
    if (!FIRST_PERSON.has(lower)) return
    if (lower === 'i' && token === 'I' && NUMERAL_CONTEXT.has(tokens[index - 1]?.toLowerCase() ?? '')) return
    if (!found.includes(token)) found.push(token)
  })
  if (found.length > 0) {
    const list = found.map((word) => `"${word}"`).join(', ')
    return {
      points: 0,
      status: 'miss',
      note: `Uses ${list}`,
      tip: `Cut ${list}: CV bullets work without pronouns.`,
    }
  }
  return { points: RULE_MAX.person, status: 'pass', note: 'No pronouns' }
}

const BUZZWORDS: [RegExp, string][] = [
  [/\bteam[- ]?players?\b/, 'team player'],
  [/\bhard[- ]?working\b/, 'hard-working'],
  [/\bsynerg(y|ies|istic|ise|ize)\b/, 'synergy'],
  [/\bresults?[- ](driven|oriented|focused)\b/, 'results-driven'],
  [/\bgo[- ]?getter\b/, 'go-getter'],
  [/\bdetail[- ]oriented\b/, 'detail-oriented'],
  [/\bpassionate\b/, 'passionate'],
  [/\bself[- ]starter\b/, 'self-starter'],
  [/\boutside the box\b/, 'outside the box'],
  [/\bhighly motivated\b/, 'highly motivated'],
  [/\b(rock ?star|ninja|guru)s?\b/, 'rockstar'],
]

const checkBuzzwords = (lower: string): Found => {
  const found = BUZZWORDS.filter(([pattern]) => pattern.test(lower)).map(([, label]) => label)
  if (found.length > 0) {
    const list = found.map((word) => `"${word}"`).join(', ')
    return { points: 0, status: 'miss', note: `Uses ${list}`, tip: `Show it, don't claim it: remove ${list}.` }
  }
  return { points: RULE_MAX.buzzwords, status: 'pass', note: 'No clichés' }
}

export const gradeFor = (total: number): string => {
  if (total >= 90) return 'Hire-worthy'
  if (total >= 75) return 'Strong'
  if (total >= 50) return 'Solid start'
  if (total >= 25) return 'Getting there'
  return 'Keep going'
}

const SQUARE: Record<RuleStatus, string> = { pass: '🟩', partial: '🟨', miss: '⬜' }

export const emojiRow = (squares: RuleStatus[]): string => squares.map((status) => SQUARE[status]).join('')

/** Scores a CV bullet out of 100, with a per-rule breakdown and tips. Pure. */
export function scoreBullet(text: string): BulletScore {
  const normalised = normalise(text ?? '')
  const wordCount = countWords(normalised)

  if (wordCount === 0) {
    const rules = (Object.keys(RULE_MAX) as RuleId[]).map((id) => ({
      id,
      label: RULE_LABELS[id],
      points: 0,
      max: RULE_MAX[id],
      status: 'miss' as const,
      note: 'Start typing',
    }))
    const squares: RuleStatus[] = ['miss', 'miss', 'miss', 'miss', 'miss']
    return { total: 0, rules, tips: ['Rewrite the bullet above to get a score.'], squares, emoji: emojiRow(squares), wordCount, grade: gradeFor(0) }
  }

  const verb = checkVerb(firstWords(normalised))
  const found: Record<RuleId, Found> = {
    verb,
    metric: checkMetric(normalised),
    impact: checkImpact(normalised),
    length: checkLength(wordCount),
    opener: checkOpener(normalised),
    person: checkPerson((text ?? '').trim()),
    buzzwords: checkBuzzwords(normalised),
  }

  const rules: RuleResult[] = (Object.keys(RULE_MAX) as RuleId[]).map((id) => ({
    id,
    label: RULE_LABELS[id],
    points: found[id].points,
    max: RULE_MAX[id],
    status: found[id].status,
    note: found[id].note,
  }))
  const total = Math.min(100, Math.max(0, rules.reduce((sum, rule) => sum + rule.points, 0)))

  // A weak opener already explains the verb miss, so skip the duplicate tip.
  const tipOrder: RuleId[] = ['opener', 'verb', 'metric', 'impact', 'person', 'buzzwords', 'length']
  const tips = tipOrder
    .filter((id) => found[id].status !== 'pass')
    .filter((id) => !(id === 'verb' && found.opener.status === 'miss'))
    .flatMap((id) => (found[id].tip ? [found[id].tip] : []))

  const cleanMisses = (['opener', 'person', 'buzzwords'] as const).filter((id) => found[id].status !== 'pass').length
  const clean: RuleStatus = cleanMisses === 0 ? 'pass' : cleanMisses === 1 ? 'partial' : 'miss'
  const squares: RuleStatus[] = [found.verb.status, found.metric.status, found.impact.status, found.length.status, clean]

  return { total, rules, tips, squares, emoji: emojiRow(squares), wordCount, grade: gradeFor(total) }
}

/* ------------------------------------------------------------------ */
/* Daily puzzle                                                        */
/* ------------------------------------------------------------------ */

export interface Challenge {
  number: number
  role: string
  weak: string
  hint: string
}

export interface FullChallenge extends Challenge {
  index: number
  strong: string
}

const mod = (value: number, size: number): number => ((value % size) + size) % size

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

/**
 * Step between consecutive days' list positions: coprime with the list size
 * (so every bullet appears once per cycle) and never ±1 (so neighbouring
 * days never land on neighbouring list items).
 */
export const permutationStride = (size: number): number => {
  if (size < 5) return 1
  const start = Math.max(2, Math.round(size * 0.618))
  for (let stride = start; stride < start + size; stride += 1) {
    const step = stride % size
    if (gcd(stride, size) === 1 && step !== 1 && step !== size - 1) return stride
  }
  return 1
}

const OFFSET = 11

/** List position for a puzzle number: a fixed permutation, the same for everyone. */
export const bulletIndexForNumber = (number: number, size: number = BULLETS.length): number => {
  if (size <= 0) return 0
  return mod(permutationStride(size) * mod(number - 1, size) + OFFSET, size)
}

export const challengeForNumber = (number: number): FullChallenge => {
  const index = bulletIndexForNumber(number)
  const entry = BULLETS[index]!
  return { number, index, role: entry.role, weak: entry.weak, hint: entry.hint, strong: entry.strong }
}

/** Today's shared puzzle for the local day containing `date`. */
export function todaysChallenge(date: Date = new Date()): Challenge {
  const { number, role, weak, hint } = challengeForNumber(puzzleNumber(date))
  return { number, role, weak, hint }
}

/** A random list position for practice, avoiding `exclude` while there's any choice left. */
export const randomPracticeIndex = (
  exclude: number[] = [],
  random: () => number = Math.random,
  size: number = BULLETS.length,
): number => {
  const pool = Array.from({ length: size }, (_, index) => index).filter((index) => !exclude.includes(index))
  const options = pool.length > 0 ? pool : Array.from({ length: size }, (_, index) => index)
  const pick = Math.min(options.length - 1, Math.floor(Math.max(0, random()) * options.length))
  return options[pick] ?? 0
}

export interface ShareInput {
  number: number
  score: number
  emoji: string
  streak: number
  url: string
}

export const shareText = ({ number, score, emoji, streak, url }: ShareInput): string => {
  const label = number >= 1 ? puzzleLabel(number) : '(preview)'
  return `Daily Bullet ${label} · ${score}/100\n${emoji} · 🔥 ${streak}-day streak\n${url}`
}
