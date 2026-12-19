/**
 * Salary Negotiation Simulator: a scripted, deterministic negotiation engine.
 *
 * Every function here is pure. `start` takes an explicit random source (only
 * used for "Surprise me"), and `choose` never mutates the state it is given.
 */

// ---------------------------------------------------------------------------
// Types and constants
// ---------------------------------------------------------------------------

export type RecruiterStyle = 'flexible' | 'tight' | 'hardball'
export type StyleOption = RecruiterStyle | 'surprise'

export const STYLES: readonly RecruiterStyle[] = ['flexible', 'tight', 'hardball']
export const STYLE_OPTIONS: readonly StyleOption[] = ['flexible', 'tight', 'hardball', 'surprise']

export const STYLE_INFO: Record<StyleOption, { label: string; blurb: string }> = {
  flexible: { label: 'Flexible', blurb: 'Has real room on base if you make a good case.' },
  tight: { label: 'Tight budget', blurb: 'Base is nearly fixed, but bonus, PTO and remote days can move.' },
  hardball: { label: 'Hardball', blurb: 'Some room, but does not like being pushed around.' },
  surprise: { label: 'Surprise me', blurb: 'Find out who you were dealing with at the end.' },
}

export const CURRENCIES = ['USD', 'GBP', 'EUR', 'CAD', 'AUD', 'INR'] as const
export type Currency = (typeof CURRENCIES)[number]

export const DEFAULT_BASE = 60000
export const START_GOODWILL = 70
/** Goodwill below this and the recruiter pulls the offer. */
export const RESCIND_BELOW = 20
/** Working days in a year, used to value a day of PTO. */
export const WORK_DAYS = 260
/** One weekly remote day is valued at this fraction of base (saved commuting, modestly). */
export const REMOTE_DAY_RATE = 0.01
export const RECRUITER_NAME = 'Sam'

export interface Setup {
  role: string
  base: number
  currency: Currency
  style: StyleOption
}

export const defaultSetup = (): Setup => ({ role: '', base: DEFAULT_BASE, currency: 'USD', style: 'flexible' })

export type Speaker = 'recruiter' | 'you'
export interface Line {
  speaker: Speaker
  text: string
}

export type TacticId =
  | 'no-instant-accept'
  | 'ask-for-time'
  | 'anchor-with-reason'
  | 'whole-package'
  | 'in-writing'
  | 'stay-warm'
  | 'no-bluff'

export const TACTIC_ORDER: readonly TacticId[] = [
  'no-instant-accept',
  'ask-for-time',
  'anchor-with-reason',
  'whole-package',
  'in-writing',
  'stay-warm',
  'no-bluff',
]

export const LESSONS: Record<TacticId, { title: string; tip: string }> = {
  'no-instant-accept': {
    title: "Don't accept on the spot",
    tip: 'Even a great offer deserves a pause. Saying yes straight away ends the negotiation before it starts.',
  },
  'ask-for-time': {
    title: 'Ask for time',
    tip: 'Asking for a day to review is normal. You come back calm, with your research ready.',
  },
  'anchor-with-reason': {
    title: 'Anchor high, with a reason',
    tip: 'Open 10-20% above the offer and back it with market data or your experience. A number without a reason is easy to dismiss.',
  },
  'whole-package': {
    title: 'Negotiate the whole package',
    tip: "Base isn't the only lever. A signing bonus, PTO and remote days can move when salary can't.",
  },
  'in-writing': {
    title: 'Get it in writing',
    tip: "A verbal yes isn't a contract. Ask for the final package in writing before you resign anywhere.",
  },
  'stay-warm': {
    title: 'Stay warm and collaborative',
    tip: "You'll be working with these people. Be firm on numbers and friendly in tone.",
  },
  'no-bluff': {
    title: "Don't bluff about walking away",
    tip: "Ultimatums you don't mean burn goodwill, and some recruiters will call your bluff.",
  },
}

export interface TacticMark {
  id: TacticId
  used: boolean
}

export interface Lesson extends TacticMark {
  title: string
  tip: string
}

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F'
export type EndKind = 'accepted' | 'rescinded'

export interface Outcome {
  kind: EndKind
  style: RecruiterStyle
  surprise: boolean
  /** Yearly package value achieved (0 if the offer was pulled). */
  value: number
  /** Value of the opening offer. */
  initialValue: number
  gain: number
  /** Gain in percent of the opening offer, one decimal place. */
  gainPct: number
  /** Best value reachable against this recruiter. */
  best: number
  bestGain: number
  bestGainPct: number
  leftOnTable: number
  grade: Grade
  lessons: Lesson[]
  /** The lesson to highlight: the first one missed, or the tone lesson if the offer was pulled. Null if none were missed. */
  takeaway: TacticId | null
}

type Stage = 'reaction' | 'counter' | 'anchor' | 'followup' | 'close' | 'done'

export interface NegotiationState {
  style: RecruiterStyle
  /** True when the style was picked by "Surprise me" and is hidden until the end. */
  surprise: boolean
  role: string
  currency: Currency
  initialBase: number
  base: number
  signingBonus: number
  extraPtoDays: number
  remoteDays: number
  /** 0-100; starts at 70. */
  goodwill: number
  /** How many replies you have given. */
  round: number
  stage: Stage
  /** Your counter, once you have made one. */
  ask: number | null
  /** Whether your counter came with a reason. */
  reason: boolean
  /** You took a day to prepare before countering. */
  prepared: boolean
  /** You asked about the whole package, so you know which levers exist. */
  askedPackage: boolean
  /** You already pushed once at the final offer. */
  pushed: boolean
  transcript: Line[]
  /** One entry per tactic, used or missed; filled in completely when the game ends. */
  tactics: TacticMark[]
  ended: boolean
  endKind: EndKind | null
  outcome: Outcome | null
}

export interface Choice {
  id: string
  label: string
}

export interface OfferPackage {
  base: number
  signingBonus: number
  extraPtoDays: number
  remoteDays: number
}

interface Profile {
  /** Highest base rise, as a fraction of the opening base. */
  baseCap: number
  /** Largest signing bonus, as a fraction of the opening base. */
  bonusCap: number
  ptoCap: number
  remoteCap: number
  /** Multiplier on goodwill losses. */
  harsh: number
  /** Share of the gap to your ask conceded at pushback, with and without a reason. */
  share: number
  plainShare: number
}

const PROFILES: Record<RecruiterStyle, Profile> = {
  flexible: { baseCap: 0.15, bonusCap: 0.05, ptoCap: 3, remoteCap: 2, harsh: 1, share: 0.6, plainShare: 0.4 },
  tight: { baseCap: 0.03, bonusCap: 0.1, ptoCap: 5, remoteCap: 2, harsh: 1, share: 0.5, plainShare: 0.3 },
  hardball: { baseCap: 0.1, bonusCap: 0.04, ptoCap: 2, remoteCap: 1, harsh: 2, share: 0.5, plainShare: 0.25 },
}

/** Extra share of the gap conceded when you took a day to prepare and gave a reason. */
const PREPARED_BONUS = 0.1

const ANCHORS = [
  { pct: 5, reason: false },
  { pct: 5, reason: true },
  { pct: 12, reason: false },
  { pct: 12, reason: true },
  { pct: 20, reason: false },
  { pct: 20, reason: true },
] as const

const ANCHOR_GOODWILL: Record<string, number> = {
  'anchor-5': 0,
  'anchor-5-reason': 2,
  'anchor-12': -4,
  'anchor-12-reason': 0,
  'anchor-20': -12,
  'anchor-20-reason': -6,
}

// ---------------------------------------------------------------------------
// Money helpers
// ---------------------------------------------------------------------------

const LOCALES: Record<Currency, string> = {
  USD: 'en-US',
  GBP: 'en-GB',
  EUR: 'en-IE',
  CAD: 'en-CA',
  AUD: 'en-AU',
  INR: 'en-IN',
}

export const isCurrency = (value: unknown): value is Currency =>
  typeof value === 'string' && (CURRENCIES as readonly string[]).includes(value)

export const isStyle = (value: unknown): value is RecruiterStyle =>
  typeof value === 'string' && (STYLES as readonly string[]).includes(value)

export const formatMoney = (value: number, currency: Currency = 'USD'): string =>
  new Intl.NumberFormat(LOCALES[currency] ?? 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value)

export const formatPct = (pct: number): string =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(pct)

/** "+$6,600 (11%)" style result line. */
export const formatGain = (gain: number, pct: number, currency: Currency = 'USD'): string =>
  `${gain < 0 ? '-' : '+'}${formatMoney(Math.abs(gain), currency)} (${formatPct(Math.abs(pct))}%)`

/** A positive whole number, or the default offer if the input is unusable. */
export const sanitizeBase = (base: number): number =>
  Number.isFinite(base) && base > 0 ? Math.round(base) : DEFAULT_BASE

/** Recruiters talk in round numbers. */
const roundMoney = (value: number, initialBase: number): number => {
  const unit = initialBase >= 10000 ? 100 : 10
  return Math.round(value / unit) * unit
}

/** Yearly value: base + signing bonus + PTO days at a day's pay + remote days valued modestly. */
export const packageValue = (pkg: OfferPackage): number =>
  Math.round(
    pkg.base + pkg.signingBonus + (pkg.extraPtoDays * pkg.base) / WORK_DAYS + pkg.remoteDays * pkg.base * REMOTE_DAY_RATE,
  )

const pctOf = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0)

const clampGoodwill = (value: number): number => Math.max(0, Math.min(100, Math.round(value)))

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`

const joinList = (items: string[]): string =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

// ---------------------------------------------------------------------------
// State helpers (all return new objects)
// ---------------------------------------------------------------------------

const markTactic = (tactics: TacticMark[], id: TacticId, used: boolean): TacticMark[] => [
  ...tactics.filter((t) => t.id !== id),
  { id, used },
]

const tacticState = (tactics: TacticMark[], id: TacticId): boolean | undefined =>
  tactics.find((t) => t.id === id)?.used

const withGoodwill = (state: NegotiationState, delta: number): NegotiationState => {
  const harsh = PROFILES[state.style].harsh
  return { ...state, goodwill: clampGoodwill(state.goodwill + (delta < 0 ? delta * harsh : delta)) }
}

const say = (state: NegotiationState, speaker: Speaker, ...texts: string[]): NegotiationState => ({
  ...state,
  transcript: [...state.transcript, ...texts.map((text) => ({ speaker, text }))],
})

const money = (state: NegotiationState, value: number): string => formatMoney(value, state.currency)

const roleName = (state: NegotiationState): string => state.role.trim()

const offerSummary = (state: NegotiationState): string => {
  const parts = [`${money(state, state.base)} base`]
  if (state.signingBonus > 0) parts.push(`a ${money(state, state.signingBonus)} signing bonus`)
  if (state.extraPtoDays > 0) parts.push(`${plural(state.extraPtoDays, 'extra day')} of PTO`)
  if (state.remoteDays > 0) parts.push(`${plural(state.remoteDays, 'remote day')} a week`)
  return joinList(parts)
}

const finalOfferLine = (state: NegotiationState): string =>
  state.style === 'hardball'
    ? `That's our final offer: ${offerSummary(state)}. I need an answer.`
    : `So here's where we've landed: ${offerSummary(state)}. Can we get this wrapped up?`

const cap = (state: NegotiationState): number =>
  roundMoney(state.initialBase * (1 + PROFILES[state.style].baseCap), state.initialBase)

const middle = (state: NegotiationState): number =>
  roundMoney((state.base + (state.ask ?? state.base)) / 2, state.initialBase)

// ---------------------------------------------------------------------------
// Start and choices
// ---------------------------------------------------------------------------

export const pickStyle = (random: () => number): RecruiterStyle => {
  const index = Math.floor(random() * STYLES.length)
  return STYLES[Math.max(0, Math.min(STYLES.length - 1, Number.isFinite(index) ? index : 0))]!
}

/**
 * Opens the call. `random` is only consulted when the style is "surprise", so
 * passing a fixed function makes the whole game reproducible.
 */
export function start(setup: Setup, random: () => number = Math.random): NegotiationState {
  const surprise = setup.style === 'surprise'
  const style: RecruiterStyle = surprise ? pickStyle(random) : isStyle(setup.style) ? setup.style : 'flexible'
  const initialBase = sanitizeBase(setup.base)
  const state: NegotiationState = {
    style,
    surprise,
    role: typeof setup.role === 'string' ? setup.role.trim().slice(0, 80) : '',
    currency: isCurrency(setup.currency) ? setup.currency : 'USD',
    initialBase,
    base: initialBase,
    signingBonus: 0,
    extraPtoDays: 0,
    remoteDays: 0,
    goodwill: START_GOODWILL,
    round: 0,
    stage: 'reaction',
    ask: null,
    reason: false,
    prepared: false,
    askedPackage: false,
    pushed: false,
    transcript: [],
    tactics: [],
    ended: false,
    endKind: null,
    outcome: null,
  }
  const role = roleName(state)
  return say(
    state,
    'recruiter',
    `Hi, it's ${RECRUITER_NAME} from the talent team. I've got good news: we're excited to offer you the ${
      role ? `${role} ` : ''
    }position! The base salary is ${money(state, initialBase)} a year, with our standard PTO, and the role is office-based. How does that sound?`,
  )
}

const anchorLabel = (state: NegotiationState, pct: number, reason: boolean): string => {
  const amount = money(state, roundMoney(state.initialBase * (1 + pct / 100), state.initialBase))
  return `Ask for ${amount} (+${pct}%)${reason ? ' and explain why' : ''}`
}

/** The replies available right now. Empty once the game has ended. */
export function choices(state: NegotiationState): Choice[] {
  if (state.ended) return []
  switch (state.stage) {
    case 'reaction':
      return [
        { id: 'accept-now', label: 'Accept on the spot' },
        { id: 'ask-time', label: 'Thank them and ask for a day to review' },
        { id: 'counter-now', label: 'Counter right away' },
        { id: 'ask-flex', label: 'Ask what flexibility there is' },
      ]
    case 'counter':
    case 'anchor': {
      const anchors = ANCHORS.map(({ pct, reason }) => ({
        id: `anchor-${pct}${reason ? '-reason' : ''}`,
        label: anchorLabel(state, pct, reason),
      }))
      return state.stage === 'counter'
        ? [...anchors, { id: 'ask-package', label: 'Ask about the whole package first' }]
        : anchors
    }
    case 'followup': {
      const ask = money(state, state.ask ?? state.base)
      const list: Choice[] = [
        { id: 'hold-firm', label: state.reason ? `Hold firm on ${ask} and restate your case` : `Hold firm on ${ask}` },
        { id: 'meet-middle', label: `Suggest meeting in the middle at ${money(state, middle(state))}` },
        { id: 'ask-bonus', label: 'Ask for a signing bonus instead' },
        { id: 'ask-perks', label: 'Ask for extra PTO or remote days' },
      ]
      // Knowing the whole package lets you bundle levers in one ask.
      if (state.askedPackage) list.push({ id: 'ask-bundle', label: 'Ask for a signing bonus plus a remote day' })
      list.push({ id: 'walk-away', label: `Say you'll walk away without ${ask}` })
      return list
    }
    case 'close': {
      const list: Choice[] = [
        { id: 'accept-writing', label: 'Accept and ask for it in writing' },
        { id: 'accept-verbal', label: 'Accept verbally' },
      ]
      if (!state.pushed) list.push({ id: 'push-again', label: 'Push once more' })
      return list
    }
    default:
      return []
  }
}

// ---------------------------------------------------------------------------
// Transitions
// ---------------------------------------------------------------------------

const end = (state: NegotiationState, kind: EndKind): NegotiationState => ({
  ...state,
  stage: 'done',
  ended: true,
  endKind: kind,
})

const rescind = (state: NegotiationState, afterBluff: boolean): NegotiationState =>
  end(
    say(
      state,
      'recruiter',
      afterBluff
        ? "Then I think it's best we part ways. We'll be withdrawing the offer. I'm sorry it didn't work out, and I wish you all the best."
        : "I'll be honest, this conversation hasn't felt like a good start, and the hiring manager has decided to withdraw the offer. I'm sorry it didn't work out.",
    ),
    'rescinded',
  )

function react(state: NegotiationState, id: string): NegotiationState {
  if (id === 'accept-now') {
    let next = withGoodwill(state, 5)
    let tactics = markTactic(next.tactics, 'no-instant-accept', false)
    tactics = markTactic(tactics, 'ask-for-time', false)
    next = { ...next, tactics: markTactic(tactics, 'in-writing', false) }
    next = say(next, 'you', "That's amazing, thank you! Yes, I accept.")
    next = say(next, 'recruiter', "Wonderful, welcome aboard! I'll let the hiring manager know and get things moving on our side.")
    return end(next, 'accepted')
  }

  let next = { ...state, stage: 'counter' as Stage, tactics: markTactic(state.tactics, 'no-instant-accept', true) }

  if (id === 'ask-time') {
    next = withGoodwill({ ...next, prepared: true, tactics: markTactic(next.tactics, 'ask-for-time', true) }, 5)
    next = say(
      next,
      'you',
      "Thank you so much, I'm really excited about this. Would it be okay if I took a day to look over everything and came back to you tomorrow?",
    )
    return say(
      next,
      'recruiter',
      "Of course, that's completely fair. Have a proper look and let's talk tomorrow.",
      'Hi again, thanks for calling back! Have you had a chance to look everything over?',
    )
  }

  next = { ...next, tactics: markTactic(next.tactics, 'ask-for-time', false) }

  if (id === 'counter-now') {
    next = withGoodwill(next, -3)
    next = say(next, 'you', "Thanks, I'm excited about the role! To be honest, I was hoping the base would be a bit higher.")
    return say(
      next,
      'recruiter',
      next.style === 'hardball'
        ? "Okay. I'll be straight with you, this offer is already competitive. What number are you thinking?"
        : 'Okay, I hear you. What number did you have in mind?',
    )
  }

  // ask-flex
  next = withGoodwill(next, 2)
  next = say(next, 'you', "Thank you, that's great to hear. Before I give you an answer, is there any flexibility in the offer?")
  const reply: Record<RecruiterStyle, string> = {
    flexible: 'There is some room on base, within reason. What did you have in mind?',
    tight:
      "Base is pretty locked to the salary band, honestly. There's sometimes a bit more give in other parts of the package. What were you hoping for?",
    hardball: 'We think this offer is already very competitive. But tell me what you had in mind.',
  }
  return say(next, 'recruiter', reply[next.style])
}

function askPackage(state: NegotiationState): NegotiationState {
  let next = withGoodwill(
    { ...state, stage: 'anchor', askedPackage: true, tactics: markTactic(state.tactics, 'whole-package', true) },
    3,
  )
  next = say(
    next,
    'you',
    "Before we talk numbers, could you walk me through the whole package? Signing bonus, time off, remote working. I'd like to look at it all together.",
  )
  const reply: Record<RecruiterStyle, string> = {
    flexible:
      "Sure! There's some room on base, and we can also look at a signing bonus, a few extra days of PTO or a remote day or two. What matters most to you?",
    tight:
      "Happy to. Honestly, base is tied to a fixed band, so there isn't much room there. But I do have some budget for a signing bonus, and we can be flexible on PTO and remote days.",
    hardball:
      "It's a standard package: base, PTO, office-based. We don't usually move much, but if there's something specific, ask.",
  }
  return say(next, 'recruiter', reply[next.style])
}

function anchor(state: NegotiationState, id: string): NegotiationState {
  const pct = Number(id.split('-')[1])
  const reason = id.endsWith('-reason')
  const profile = PROFILES[state.style]
  const ask = roundMoney(state.initialBase * (1 + pct / 100), state.initialBase)
  const highWithReason = reason && pct >= 12

  let next: NegotiationState = {
    ...state,
    ask,
    reason,
    stage: 'followup',
    tactics: markTactic(state.tactics, 'anchor-with-reason', highWithReason),
  }
  next = withGoodwill(next, ANCHOR_GOODWILL[id] ?? 0)

  const role = roleName(next)
  const marketFor = role ? `${role} roles` : 'similar roles'
  const yourLine = reason
    ? `Based on market data for ${marketFor} and my experience, I was hoping for something closer to ${money(next, ask)}. I'm really keen to make this work.`
    : pct >= 20
      ? `I'd need ${money(next, ask)} to make this work.`
      : `I was hoping for something closer to ${money(next, ask)}.`
  next = say(next, 'you', yourLine)
  if (next.goodwill < RESCIND_BELOW) return rescind(next, false)

  const askCapped = Math.min(ask, cap(next))
  const brushedOff = next.style === 'hardball' && pct >= 20 && !reason
  const share = reason ? profile.share + (next.prepared ? PREPARED_BONUS : 0) : profile.plainShare
  const pushback = brushedOff
    ? next.initialBase
    : roundMoney(next.initialBase + (askCapped - next.initialBase) * share, next.initialBase)
  next = { ...next, base: Math.max(next.initialBase, pushback) }

  const offer = money(next, next.base)
  let reply: string
  if (next.style === 'flexible') {
    reply = reason
      ? `Thanks for explaining, that's helpful. ${money(next, ask)} is a bit above what I'd planned, but I've spoken to the hiring manager and we can go to ${offer}.`
      : `Hmm, ${money(next, ask)} is above what we'd budgeted. I could probably get you to ${offer}.`
  } else if (next.style === 'tight') {
    reply = `I appreciate you being upfront. I have to be honest: base is tied to a fixed salary band, and ${offer} is about as far as I can stretch it.`
  } else if (brushedOff) {
    reply = `That's well outside our range, and frankly it's a bit of a surprise. Our offer stands at ${offer}.`
  } else {
    reply = `I hear you, but this offer is already competitive for the band. The best I can do is ${offer}.`
  }
  return say(next, 'recruiter', reply)
}

/** A signing bonus to bridge the gap between the current base and your ask. */
const bridgingBonus = (state: NegotiationState): number => {
  const full = state.goodwill >= 60 ? 1 : 0.5
  const gap = Math.max(0, (state.ask ?? state.base) - state.base)
  return roundMoney(Math.min(state.initialBase * PROFILES[state.style].bonusCap * full, gap), state.initialBase)
}

function followUp(state: NegotiationState, id: string): NegotiationState {
  const profile = PROFILES[state.style]
  const ask = state.ask ?? state.base
  const askCapped = Math.min(ask, cap(state))
  const toward = (fraction: number, target = askCapped): number =>
    Math.max(state.base, roundMoney(state.base + (target - state.base) * fraction, state.initialBase))

  let next: NegotiationState = { ...state, stage: 'close' }
  let lead: string

  switch (id) {
    case 'hold-firm': {
      next = withGoodwill(next, state.reason ? -3 : -8)
      next = say(
        next,
        'you',
        state.reason
          ? `I understand budgets are tight, and I really appreciate you working on this. Given the market data and what I'll bring to the team, I still think ${money(next, ask)} is fair.`
          : `I appreciate that, but I really need ${money(next, ask)}.`,
      )
      if (next.goodwill < RESCIND_BELOW) return rescind(next, false)
      let base = state.base
      if (next.style === 'flexible') {
        base = state.reason ? (next.goodwill >= 68 ? askCapped : toward(0.5)) : toward(0.25)
      } else if (next.style === 'tight') {
        base = state.reason ? toward(0.5) : state.base
      } else {
        base = state.reason && next.goodwill >= 60 ? toward(0.5) : state.base
      }
      next = { ...next, base }
      if (base >= ask) lead = `You make a good case. I went back to the hiring manager and we can do ${money(next, base)}.`
      else if (base > state.base)
        lead =
          next.style === 'tight'
            ? `I understand, and I'd love to get you there. I've squeezed the band as far as it goes: ${money(next, base)}.`
            : `I hear you. I pushed internally and I can get to ${money(next, base)}, but that's the top of what I can do.`
      else lead = "I'm sorry, my answer is the same. I can't move base any further."
      break
    }
    case 'meet-middle': {
      next = withGoodwill(next, 2)
      const mid = middle(state)
      next = say(next, 'you', `I really appreciate you moving on this. Could we meet in the middle at ${money(next, mid)}?`)
      const target = Math.min(mid, cap(next))
      const base = next.style === 'hardball' && next.goodwill < 60 ? toward(0.5, target) : Math.max(state.base, target)
      next = { ...next, base }
      lead =
        base >= mid
          ? `That feels fair. Let me check... yes, I can do ${money(next, mid)}.`
          : `I can't get all the way to ${money(next, mid)}, but I can do ${money(next, base)}.`
      break
    }
    case 'ask-bonus': {
      next = { ...next, tactics: markTactic(next.tactics, 'whole-package', true) }
      next = say(next, 'you', 'I understand base is hard to move. Could we bridge the gap with a signing bonus instead?')
      const bonus = bridgingBonus(next)
      next = { ...next, signingBonus: next.signingBonus + bonus }
      lead =
        bonus <= 0
          ? "There's nothing left to bridge, honestly."
          : next.style === 'tight'
            ? `That I can do! I have some budget for a one-off signing bonus: ${money(next, bonus)}.`
            : next.style === 'flexible'
              ? `Good idea. I can add a one-off signing bonus of ${money(next, bonus)}.`
              : `I can find a small signing bonus: ${money(next, bonus)}.`
      break
    }
    case 'ask-perks': {
      next = { ...next, tactics: markTactic(next.tactics, 'whole-package', true) }
      next = say(next, 'you', "If base can't move much further, could we look at some extra PTO or a couple of remote days a week?")
      const full = next.goodwill >= 60
      const pto = full ? profile.ptoCap : Math.ceil(profile.ptoCap / 2)
      const remote = full ? profile.remoteCap : Math.floor(profile.remoteCap / 2)
      next = { ...next, extraPtoDays: next.extraPtoDays + pto, remoteDays: next.remoteDays + remote }
      const perks = [`${plural(pto, 'extra day')} of PTO`]
      if (remote > 0) perks.push(`${plural(remote, 'remote day')} a week`)
      lead = `We can do something there. I can add ${joinList(perks)}.`
      break
    }
    case 'ask-bundle': {
      next = withGoodwill({ ...next, tactics: markTactic(next.tactics, 'whole-package', true) }, -2)
      next = say(
        next,
        'you',
        'Thanks for walking me through the package earlier. If base is close to its limit, could we bridge the gap with a signing bonus, plus one remote day a week?',
      )
      const bonus = bridgingBonus(next)
      const remote = next.goodwill >= 60 && profile.remoteCap > next.remoteDays ? 1 : 0
      next = { ...next, signingBonus: next.signingBonus + bonus, remoteDays: next.remoteDays + remote }
      const gives: string[] = []
      if (bonus > 0) gives.push(`a ${money(next, bonus)} signing bonus`)
      if (remote > 0) gives.push('one remote day a week')
      lead =
        gives.length === 0
          ? "I'm sorry, I can't add anything there."
          : remote > 0
            ? `Since you've been so reasonable about this, I can do ${joinList(gives)}.`
            : `I can do ${joinList(gives)}, but the role needs to stay office-based.`
      break
    }
    default: {
      // walk-away
      next = withGoodwill({ ...next, tactics: markTactic(next.tactics, 'no-bluff', false) }, -25)
      next = say(next, 'you', `To be honest, if you can't do ${money(next, ask)}, I'll have to walk away.`)
      if (next.goodwill < RESCIND_BELOW) return rescind(next, true)
      if (next.style === 'flexible') {
        next = { ...next, base: toward(0.5) }
        lead = `I don't love ultimatums, to be honest. I can stretch to ${money(next, next.base)}, but that is the absolute ceiling.`
      } else if (next.style === 'tight') {
        lead = "I'm sorry, I can't change the band, whatever happens."
      } else {
        lead = "If that's how you feel, that's your call. I'm not moving."
      }
    }
  }
  return say(next, 'recruiter', `${lead} ${finalOfferLine(next)}`)
}

function close(state: NegotiationState, id: string): NegotiationState {
  if (id === 'accept-writing') {
    let next = { ...state, tactics: markTactic(state.tactics, 'in-writing', true) }
    next = say(
      next,
      'you',
      'That works for me. Thank you for going to bat for me! Could you send the full offer over in writing so I can review and sign?',
    )
    next = say(next, 'recruiter', "Absolutely. You'll have it in your inbox by the end of the day. Welcome to the team!")
    return end(next, 'accepted')
  }
  if (id === 'accept-verbal') {
    let next = { ...state, tactics: markTactic(state.tactics, 'in-writing', false) }
    next = say(next, 'you', 'Great, that works for me. I accept!')
    next = say(next, 'recruiter', "Wonderful, welcome aboard! I'll let everyone know.")
    return end(next, 'accepted')
  }

  // push-again
  let next = withGoodwill({ ...state, pushed: true }, -15)
  next = say(next, 'you', 'I really appreciate everything you have done. Is there any chance you could do a little better?')
  if (next.goodwill < RESCIND_BELOW) return rescind(next, false)
  if (next.style === 'flexible' && next.goodwill >= 60) {
    const extra = roundMoney(next.initialBase * 0.02, next.initialBase)
    next = { ...next, signingBonus: next.signingBonus + extra }
    return say(
      next,
      'recruiter',
      `Let me see... okay, I can add ${money(next, extra)} to the signing bonus. So that's ${offerSummary(next)}. That really is everything I've got.`,
    )
  }
  if (next.style === 'tight' && next.goodwill >= 60) {
    next = { ...next, extraPtoDays: next.extraPtoDays + 1 }
    return say(
      next,
      'recruiter',
      `I can't touch the money, but I can add one more day of PTO. So that's ${offerSummary(next)}. That's honestly everything.`,
    )
  }
  return say(
    next,
    'recruiter',
    next.style === 'hardball'
      ? "No. We're done negotiating. The offer is what it is."
      : "I'm sorry, that genuinely is our final offer. Shall I send it over?",
  )
}

/** Applies a reply without scoring the result. Used by `choose` and by the tree search. */
function advance(state: NegotiationState, choiceId: string): NegotiationState {
  if (state.ended || !choices(state).some((choice) => choice.id === choiceId)) return state
  const next = { ...state, round: state.round + 1 }
  switch (state.stage) {
    case 'reaction':
      return react(next, choiceId)
    case 'counter':
    case 'anchor':
      return choiceId === 'ask-package' ? askPackage(next) : anchor(next, choiceId)
    case 'followup':
      return followUp(next, choiceId)
    case 'close':
      return close(next, choiceId)
    default:
      return state
  }
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

/** Every tactic marked used or missed, in teaching order. */
export function finalTactics(state: NegotiationState): TacticMark[] {
  // Warm means the offer survived, goodwill stayed at 50 or more, and you never made a threat.
  const warm =
    state.endKind === 'accepted' && state.goodwill >= 50 && tacticState(state.tactics, 'no-bluff') !== false
  return TACTIC_ORDER.map((id) => {
    const marked = tacticState(state.tactics, id)
    if (id === 'no-bluff') return { id, used: marked ?? true }
    if (id === 'stay-warm') return { id, used: warm }
    return { id, used: marked ?? false }
  })
}

export const offerOf = (state: NegotiationState): OfferPackage => ({
  base: state.base,
  signingBonus: state.signingBonus,
  extraPtoDays: state.extraPtoDays,
  remoteDays: state.remoteDays,
})

const achievedValue = (state: NegotiationState): number =>
  state.endKind === 'accepted' ? packageValue(offerOf(state)) : 0

interface Best {
  value: number
  lessons: number
  path: string[]
}

const bestCache = new Map<string, Best>()

function explore(state: NegotiationState): Best {
  if (state.ended) {
    return { value: achievedValue(state), lessons: finalTactics(state).filter((t) => t.used).length, path: [] }
  }
  let best: Best | null = null
  for (const choice of choices(state)) {
    const sub = explore(advance(state, choice.id))
    if (!best || sub.value > best.value || (sub.value === best.value && sub.lessons > best.lessons)) {
      best = { ...sub, path: [choice.id, ...sub.path] }
    }
  }
  return best ?? { value: achievedValue(state), lessons: 0, path: [] }
}

function searchBest(style: RecruiterStyle, initialBase: number): Best {
  const base = sanitizeBase(initialBase)
  const key = `${style}:${base}`
  const cached = bestCache.get(key)
  if (cached) return cached
  const result = explore(start({ role: '', base, currency: 'USD', style }))
  bestCache.set(key, result)
  return result
}

/** Highest package value reachable against this recruiter, found by exploring every line of the script. */
export const bestPossible = (style: RecruiterStyle, initialBase: number): number => searchBest(style, initialBase).value

/** The replies (choice ids) that reach `bestPossible`, preferring the line that uses the most good tactics. */
export const bestPath = (style: RecruiterStyle, initialBase: number): string[] => [...searchBest(style, initialBase).path]

/** The labels of the best line, as the player would see them. */
export function bestLine(style: RecruiterStyle, initialBase: number, currency: Currency = 'USD'): string[] {
  let state = start({ role: '', base: initialBase, currency, style })
  const labels: string[] = []
  for (const id of bestPath(style, initialBase)) {
    labels.push(choices(state).find((choice) => choice.id === id)?.label ?? id)
    state = advance(state, id)
  }
  return labels
}

export function gradeFor(kind: EndKind, captured: number, lessonsUsed: number): Grade {
  if (kind === 'rescinded') return 'F'
  const score = Math.max(0, Math.min(1, captured)) * 60 + (lessonsUsed / TACTIC_ORDER.length) * 40
  if (score >= 95) return 'A'
  if (score >= 80) return 'B'
  if (score >= 60) return 'C'
  return 'D'
}

/** Scores a finished game. */
export function scoreGame(state: NegotiationState): Outcome {
  const kind: EndKind = state.endKind ?? 'accepted'
  const initialValue = state.initialBase
  const value = achievedValue({ ...state, endKind: kind })
  const best = bestPossible(state.style, state.initialBase)
  const gain = value - initialValue
  const bestGain = best - initialValue
  const marks = finalTactics({ ...state, endKind: kind })
  const lessons = marks.map((mark) => ({ ...mark, ...LESSONS[mark.id] }))
  const used = marks.filter((mark) => mark.used).length
  const captured = bestGain > 0 ? gain / bestGain : 1
  const missed = (id: TacticId): TacticId | undefined => marks.find((mark) => mark.id === id && !mark.used)?.id
  const firstMissed = marks.find((mark) => !mark.used)?.id ?? null
  // A pulled offer is about tone, so lead with that lesson.
  const takeaway = kind === 'rescinded' ? (missed('no-bluff') ?? missed('stay-warm') ?? firstMissed) : firstMissed
  return {
    kind,
    style: state.style,
    surprise: state.surprise,
    value,
    initialValue,
    gain,
    gainPct: pctOf(gain, initialValue),
    best,
    bestGain,
    bestGainPct: pctOf(bestGain, initialValue),
    leftOnTable: Math.max(0, best - value),
    grade: gradeFor(kind, captured, used),
    lessons,
    takeaway,
  }
}

/** Your reply, and the recruiter's response. Returns the same state for an unknown choice or a finished game. */
export function choose(state: NegotiationState, choiceId: string): NegotiationState {
  const next = advance(state, choiceId)
  if (next === state || !next.ended) return next
  return { ...next, tactics: finalTactics(next), outcome: scoreGame(next) }
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

export interface ResultRecord {
  id: string
  at: number
  style: RecruiterStyle
  surprise: boolean
  currency: Currency
  initialBase: number
  value: number
  gain: number
  gainPct: number
  rescinded: boolean
  grade: Grade
}

export const resultFromOutcome = (state: NegotiationState, outcome: Outcome, id: string, at: number): ResultRecord => ({
  id,
  at,
  style: outcome.style,
  surprise: outcome.surprise,
  currency: state.currency,
  initialBase: state.initialBase,
  value: outcome.value,
  gain: outcome.gain,
  gainPct: outcome.gainPct,
  rescinded: outcome.kind === 'rescinded',
  grade: outcome.grade,
})

export interface StyleStat {
  style: RecruiterStyle
  played: number
  /** Best accepted result by gain %, or null if every game against this style ended with the offer pulled. */
  best: ResultRecord | null
}

export const styleStats = (results: ResultRecord[]): StyleStat[] =>
  STYLES.map((style) => {
    const games = results.filter((result) => result.style === style)
    const best = games
      .filter((result) => !result.rescinded)
      .reduce<ResultRecord | null>((top, result) => (!top || result.gainPct > top.gainPct ? result : top), null)
    return { style, played: games.length, best }
  })

/** The style after this one, for "Try another recruiter style". */
export const nextStyle = (style: RecruiterStyle): RecruiterStyle =>
  STYLES[(STYLES.indexOf(style) + 1) % STYLES.length]!
