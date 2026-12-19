import { extractKeywords, matchTextToJob } from '../lib/match'

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

export type Severity = 'high' | 'medium' | 'low'

export interface RuleContext {
  salary: SalaryInfo
}

export interface RedFlagRule {
  id: string
  label: string
  severity: Severity
  /** Must carry the `g` flag; almost all are also case-insensitive. */
  pattern: RegExp
  why: string
  ask: string
  /** Fire only when the phrase appears at least this many times. */
  minCount?: number
  /** Extra condition on the whole ad, e.g. "only when no salary is stated". */
  when?: (ctx: RuleContext) => boolean
  /** Drop a single match, given the match and the text just before it. */
  reject?: (match: string, before: string) => boolean
}

export interface GreenFlagRule {
  id: string
  label: string
  pattern: RegExp
  note: string
  /** Suppress the flag entirely when the ad contradicts it ("we cannot sponsor visas"). */
  unless?: RegExp
}

export interface RedFlag {
  id: string
  label: string
  severity: Severity
  /** The first matched phrase, as written in the ad. */
  phrase: string
  count: number
  why: string
  ask: string
}

export interface GreenFlag {
  id: string
  label: string
  phrase: string
  note: string
}

export type SalaryPeriod = 'year' | 'month' | 'week' | 'day' | 'hour'
export type CurrencyCode = 'USD' | 'GBP' | 'EUR'

export interface SalaryInfo {
  stated: boolean
  min: number | null
  max: number | null
  isRange: boolean
  currency: CurrencyCode | null
  period: SalaryPeriod | null
  /** True when the period was assumed (large figure, no "per year"). */
  periodInferred: boolean
  /** Normalised, e.g. "£70k – £85k a year", or "Not stated". */
  display: string
  note: string
  /** The matched text and its position in the ad; empty / -1 when not stated. */
  raw: string
  start: number
}

export interface ExperienceInfo {
  /** Highest minimum "N+ years" figure the ad asks for. */
  years: number | null
  /** Normalised phrase for display, e.g. "5+ years" or "3–5 years". */
  phrase: string | null
  /** Position of that phrase in the ad; -1 when not found. */
  start: number
  end: number
}

export type Seniority = 'intern' | 'junior' | 'mid' | 'senior' | 'lead' | 'principal'

export interface SeniorityInfo {
  level: Seniority | null
  basis: 'title' | 'years' | 'text' | null
  /** Set when the ad says junior / entry-level but asks for 3+ years. */
  contradiction: string | null
}

export interface Requirements {
  mustHaves: string[]
  niceToHaves: string[]
}

export type Light = 'green' | 'amber' | 'red' | 'none'

export interface Verdict {
  score: number
  light: Light
  label: string
  summary: string
}

export interface Segment {
  text: string
  kind: 'red' | 'green' | null
  flagId?: string
}

export interface DecodedAd {
  empty: boolean
  wordCount: number
  title: string | null
  redFlags: RedFlag[]
  greenFlags: GreenFlag[]
  salary: SalaryInfo
  experience: ExperienceInfo
  seniority: SeniorityInfo
  requirements: Requirements
  topSkills: string[]
  verdict: Verdict
  highlights: Segment[]
}

/* -------------------------------------------------------------------------- */
/* Red-flag rules                                                             */
/* -------------------------------------------------------------------------- */

const NEGATED = /\b(?:never|no|not|don['’]t|won['’]t|without|zero)\b[^.\n]{0,12}$/i
const rejectNegated = (_match: string, before: string) => NEGATED.test(before)
const noSalary = (ctx: RuleContext) => !ctx.salary.stated

export const RED_FLAG_RULES: RedFlagRule[] = [
  {
    id: 'rockstar',
    label: 'Rockstar, ninja or guru',
    severity: 'low',
    pattern: /\b(?:rock ?stars?|ninjas?|gurus?|wizards?|jedis?|superstars?|super ?heroes?|code monkeys?)\b/gi,
    why: 'Playful titles can hide a role nobody has properly scoped yet.',
    ask: 'What would a great first six months in this role actually look like?',
  },
  {
    id: 'unicorn',
    label: 'Looking for a unicorn',
    severity: 'medium',
    pattern: /\bunicorns?\b/gi,
    why: 'A "unicorn" usually means several specialist jobs folded into one salary.',
    ask: 'Which of these skills matters most, and who covers the rest?',
  },
  {
    id: 'work-hard-play-hard',
    label: 'Work hard, play hard',
    severity: 'medium',
    pattern: /\bwork hard,?\s*(?:and\s+)?play (?:hard(?:er)?)\b/gi,
    why: 'Often shorthand for long hours, with Friday drinks as the trade-off.',
    ask: 'What time do people usually log off, and how often does that slip?',
  },
  {
    id: 'family',
    label: '"We\'re a family"',
    severity: 'medium',
    pattern:
      /\b(?:we(?:['’]re| are)\s+(?:like\s+)?(?:a|one)\s+(?:big\s+)?(?:happy\s+)?family|(?:feels like|treated like|more like|like)\s+(?:a\s+|one\s+)?(?:big\s+)?(?:happy\s+)?family|part of (?:the|our) family)\b/gi,
    why: 'Families do not have boundaries, budgets or exit interviews. Jobs should.',
    ask: 'How does the team protect time off when things get busy?',
  },
  {
    id: 'fast-paced',
    label: 'Fast-paced environment',
    severity: 'low',
    pattern: /\bfast[- ]paced\b/gi,
    why: 'Could mean energetic; could mean permanent fire-fighting with no time to plan.',
    ask: 'How are priorities set, and how often do they change mid-week?',
  },
  {
    id: 'many-hats',
    label: 'Wear many hats',
    severity: 'medium',
    pattern: /\bwear(?:s|ing)?\s+(?:many|multiple|lots of|a lot of|several|different|all the)\s+hats\b/gi,
    why: 'Variety is fun until it is three jobs for one salary.',
    ask: 'Which responsibilities take most of the week, and is anyone hired to share them?',
  },
  {
    id: 'unlimited-pto',
    label: 'Unlimited PTO',
    severity: 'medium',
    pattern: /\bunlimited\s+(?:pto|paid time off|vacation|holidays?|leave|time off|annual leave|days off)\b/gi,
    why: 'Without a minimum, people often end up taking less leave, not more.',
    ask: 'How many days off did the team actually take last year?',
  },
  {
    id: 'competitive-salary',
    label: '"Competitive salary" with no number',
    severity: 'medium',
    pattern: /\bcompetitive\s+(?:salary|pay|compensation|package|rates?|remuneration|wages?|base)\b/gi,
    when: noSalary,
    why: 'Every ad says competitive; only a number tells you whether it is true.',
    ask: 'What is the salary range for this role?',
  },
  {
    id: 'doe',
    label: 'Salary DOE',
    severity: 'medium',
    // "DOE" stays case-sensitive so "John Doe" doesn't trip it.
    pattern: /\bDOE\b|\b[Dd]epend(?:ing|ent|s) [Oo]n [Ee]xperience\b|\b[Cc]ommensurate (?:[Ww]ith )?[Ee]xperience\b/g,
    when: noSalary,
    why: 'Pay "depending on experience" with no range means negotiating blind.',
    ask: 'What is the budgeted range, and where would my experience put me in it?',
  },
  {
    id: 'other-duties',
    label: 'Other duties as assigned',
    severity: 'low',
    pattern: /\b(?:any )?other (?:duties|tasks|responsibilities)(?: as)? (?:assigned|required|needed|directed|necessary|reasonably required)\b/gi,
    why: 'A catch-all line that lets the job quietly grow over time.',
    ask: 'What kind of extra tasks has this role picked up in the past?',
  },
  {
    id: 'under-pressure',
    label: 'Thrive under pressure',
    severity: 'medium',
    pattern:
      /\b(?:thrive|thrives|thriving|work well|works well|perform|performs|excel|excels|cope|copes|comfortable working)\s+under\s+pressure\b|\bhigh[- ]pressure\b/gi,
    why: 'Some pressure is normal; needing to thrive in it constantly is not.',
    ask: 'What causes the most pressure on this team, and how is it handled?',
  },
  {
    id: 'ground-running',
    label: 'Hit the ground running',
    severity: 'low',
    pattern: /\bhit(?:s|ting)? the ground running\b/gi,
    why: 'Can mean there is little onboarding, or the team is already stretched.',
    ask: 'What does onboarding look like in the first month?',
  },
  {
    id: 'evenings-weekends',
    label: 'Evenings and weekends',
    severity: 'high',
    pattern:
      /\b(?:available|availability|work(?:ing)?|flexib(?:le|ility))\b[^.\n]{0,30}?\b(?:evenings?|weekends?|nights?|late nights|overnight)\b/gi,
    reject: rejectNegated,
    why: 'Out-of-hours work should be occasional and paid, not the default.',
    ask: 'How often is evening or weekend work needed, and is it paid or given back?',
  },
  {
    id: 'on-call',
    label: 'On call',
    severity: 'medium',
    pattern: /\bon[- ]call\b/gi,
    reject: rejectNegated,
    why: 'On-call is fine with a fair rota and extra pay; without them it wears people down.',
    ask: 'How is the on-call rota shared, and is it paid?',
  },
  {
    id: 'uncapped-commission',
    label: 'Uncapped commission',
    severity: 'medium',
    pattern: /\b(?:uncapped|unlimited)\s+(?:commission|earnings?|earning potential|bonus(?:es)?|OTE)\b|\bearn as much as you want\b/gi,
    why: '"Uncapped" often means the base is low and the targets are high.',
    ask: 'What did the median person in this role actually earn last year?',
  },
  {
    id: 'commission-only',
    label: 'Commission only',
    severity: 'high',
    pattern: /\bcommission[- ]only\b|\bcommission[- ]based (?:pay|role|position|compensation|income)\b|\bno base (?:salary|pay)\b|\b100% commission\b/gi,
    why: 'With no base pay, all the risk of a slow month sits with you.',
    ask: 'Is there any base pay or draw while I ramp up?',
  },
  {
    id: 'unpaid',
    label: 'Unpaid work',
    severity: 'high',
    pattern: /\bunpaid\b|\bfor (?:the )?exposure\b|\bvoluntary (?:position|role)\b|\b(?:no|without) pay\b/gi,
    why: 'Unpaid work for a real job is rarely fair and often not legal.',
    ask: 'Can this be paid, and if not, what exactly do I get in return?',
  },
  {
    id: 'trial-period',
    label: 'Trial period',
    severity: 'medium',
    pattern: /\btrial (?:period|days?|shifts?|weeks?|months?|task|project)\b/gi,
    why: 'A long trial can turn into free work before you have an offer.',
    ask: 'Is the trial paid, how long is it, and what are the pass criteria?',
  },
  {
    id: 'self-starter',
    label: 'Self-starter',
    severity: 'low',
    pattern: /\bself[- ]?(?:starter|starting|motivated|directed|managing)\b/gi,
    why: 'Fine in moderation; can also mean you will get very little guidance.',
    ask: 'Who will I go to for help, and how often will we meet?',
  },
  {
    id: 'not-9-to-5',
    label: '"Not a 9-to-5"',
    severity: 'medium',
    pattern:
      /\b(?:not|no|isn['’]t|never|beyond|forget)\s+(?:a\s+|the\s+|your\s+(?:typical\s+|average\s+|usual\s+)?)?(?:9|nine)(?:[\s\-–—]*to[\s\-–—]*|\s*[-–—]\s*)(?:5|five)(?:\s*job)?\b/gi,
    why: 'Usually means the hours run longer than the salary assumes.',
    ask: 'What are the core hours, and how often do people work past them?',
  },
  {
    id: 'hustle',
    label: 'Hustle and grind',
    severity: 'medium',
    pattern: /\bhustl(?:e|es|er|ers|ing)\b|\bgrind(?:set|ing)?\b/gi,
    why: 'Hustle culture tends to reward hours over good work.',
    ask: 'How do you measure a good week here: output or hours?',
  },
  {
    id: 'passion-overload',
    label: 'Passion, passion, passion',
    severity: 'low',
    pattern: /\bpassion(?:ate|ately)?\b/gi,
    minCount: 3,
    why: 'Asking for passion over and over can mean it is expected to stand in for pay or boundaries.',
    ask: 'How does the team avoid burnout when people care this much?',
  },
  {
    id: 'long-hours',
    label: 'Long hours',
    severity: 'high',
    pattern:
      /\b(?:long|extended|extra|unsociable|antisocial|anti-social)\s+hours\b|\b(?:4[5-9]|[5-8]\d)\+?\s*(?:hours?|hrs)\s*(?:a|per|\/)\s*week\b/gi,
    why: 'Long hours in the ad rarely come with long pay to match.',
    ask: 'What does a normal week look like in hours for the team?',
  },
  {
    id: 'above-and-beyond',
    label: 'Whatever it takes',
    severity: 'low',
    pattern: /\bwhatever it takes\b|\bgo(?:es|ing)? the extra mile\b|\babove and beyond\b/gi,
    why: '"Above and beyond" as a requirement just means "beyond", every week.',
    ask: 'Can you share a time someone went the extra mile here, and how it was recognised?',
  },
  {
    id: 'equity-for-pay',
    label: 'Equity instead of salary',
    severity: 'high',
    pattern:
      /\b(?:equity|stock(?: options)?|shares)\s+(?:in lieu of|instead of|in place of)\s+(?:salary|pay|cash|wages)\b|\bsweat equity\b|\bbelow[- ]market (?:salary|pay|rates?)\b/gi,
    why: 'Equity only pays the rent if the company sells or lists.',
    ask: 'What is the cash salary, and what are the latest valuation and strike price?',
  },
  {
    id: 'urgent-hire',
    label: 'Urgent hire',
    severity: 'low',
    pattern:
      /\bimmediate start\b|\bstart (?:immediately|asap|right away)\b|\burgent(?:ly)? (?:hiring|hire|need|requirement|vacancy|role)\b|\bneeded (?:asap|yesterday|immediately)\b/gi,
    why: 'A rushed hire can point to high turnover or a sudden departure.',
    ask: 'Why is the role open, and what happened to the last person in it?',
  },
  {
    id: 'one-person-team',
    label: 'One-person department',
    severity: 'medium',
    pattern: /\bjack of all trades\b|\bone[- ](?:person|man|woman) (?:team|band|army|show)\b|\bsole (?:developer|designer|engineer|marketer|it person)\b|\bdo it all\b/gi,
    why: 'Covering a whole function alone means no backup and awkward holidays.',
    ask: 'Who covers this work when I am off sick or on leave?',
  },
  {
    id: 'thick-skin',
    label: 'Thick skin required',
    severity: 'medium',
    pattern: /\bthick[- ]skin(?:ned)?\b|\bdifficult personalities\b|\bdemanding (?:boss|founder|manager|ceo|clients?)\b|\btough love\b/gi,
    why: 'Asking for thick skin can hint that harsh feedback is the norm.',
    ask: 'How does the team handle disagreement and feedback?',
  },
  {
    id: 'always-on',
    label: 'Always on',
    severity: 'medium',
    pattern: /\balways (?:on|available|reachable|connected|online)\b|\b24\/7\b|\bround[- ]the[- ]clock\b|\bwork[- ]life (?:blend|integration)\b/gi,
    why: 'Blurry boundaries tend to blur in the company\'s favour.',
    ask: 'Are people expected to answer messages after hours?',
  },
  {
    id: 'young-team',
    label: '"Young, dynamic team"',
    severity: 'high',
    pattern:
      /\byoung,?\s+(?:and\s+)?(?:(?:dynamic|energetic|vibrant|fun|hungry),?\s+(?:and\s+)?)?(?:team|company|crew|culture)\b|\bdigital natives?\b|\byoung blood\b|\brecent graduates? only\b/gi,
    why: 'Age-coded wording can signal a narrow culture, and in many places it is unlawful.',
    ask: 'How varied is the team in age and background?',
  },
  {
    id: 'office-perks',
    label: 'Snacks as a selling point',
    severity: 'low',
    pattern: /\bping[- ]?pong\b|\bfoosball\b|\btable football\b|\bbeer (?:fridge|fridays?|on tap)\b|\bfree (?:snacks|pizza|beer)\b|\bpizza fridays?\b|\bkegerator\b|\bnap pods?\b/gi,
    why: 'Snacks are lovely, but they are not a substitute for pay, leave or progression.',
    ask: 'Beyond the office perks, what does the benefits package include?',
  },
  {
    id: 'own-equipment',
    label: 'Bring your own kit',
    severity: 'medium',
    pattern:
      /\b(?:your|their|own)\s+(?:own\s+)?(?:laptop|computer|car|vehicle|equipment|tools|phone|device)\b[^.\n]{0,20}?\b(?:required|needed|essential|necessary|a must)\b|\bmust (?:have|provide|bring|use) (?:your|their) own\b|\bbring your own (?:laptop|device|equipment|tools)\b|\bBYOD\b/gi,
    why: 'If you supply the kit, check who pays when it breaks.',
    ask: 'Is equipment provided, or is there an allowance for it?',
  },
  {
    id: 'heavy-travel',
    label: 'Heavy travel',
    severity: 'medium',
    pattern: /\b(?:travel|on the road)\s+(?:up to\s+)?(?:[4-9]\d|100)\s?%|\b(?:[4-9]\d|100)\s?% travel\b|\bextensive (?:travel|travelling|traveling)\b/gi,
    why: 'Heavy travel quietly eats evenings and weekends, even when the ad does not say so.',
    ask: 'How many nights a month away from home is typical?',
  },
  {
    id: 'overtime',
    label: 'Expected overtime',
    severity: 'high',
    pattern: /\b(?:unpaid|mandatory|compulsory|unlimited)\s+overtime\b|\bovertime (?:as|when|if) (?:required|needed|necessary)\b/gi,
    why: 'Overtime should be voluntary or paid, and ideally both.',
    ask: 'How is overtime tracked, and how is it paid?',
  },
  {
    id: 'chaos',
    label: 'Chaos as a feature',
    severity: 'medium',
    pattern:
      /\b(?:(?:organi[sz]ed|controlled|beautiful|creative) )?chaos\b|\bchaotic\b|\b(?:embrace|comfortable with|thrive (?:in|on)|tolerance for) ambiguity\b/gi,
    why: 'Some ambiguity is normal; selling chaos can mean nothing is planned.',
    ask: 'How far ahead is the roadmap planned, and who owns it?',
  },
  {
    id: 'training-repayment',
    label: 'Pay back your training',
    severity: 'high',
    pattern:
      /\b(?:repay|reimburse|pay back)\s+(?:the\s+|all\s+|any\s+)?(?:training|course|certification|onboarding)\s+(?:costs?|fees?)\b|\btraining (?:bond|repayment|clawback)\b|\b(?:training|course) costs? (?:will be|are) (?:deducted|recovered)\b/gi,
    why: 'Training repayment clauses can make leaving very expensive.',
    ask: 'Is there any clause that makes me repay training if I leave?',
  },
]

/** Synthetic flag raised by the years-vs-seniority check rather than a regex. */
export const LEVEL_MISMATCH_ID = 'level-mismatch'

/* -------------------------------------------------------------------------- */
/* Green-flag rules                                                           */
/* -------------------------------------------------------------------------- */

export const SALARY_FLAG_ID = 'salary-stated'

export const GREEN_FLAG_RULES: GreenFlagRule[] = [
  {
    id: 'remote',
    label: 'Remote or hybrid',
    pattern: /\b(?:fully |100% )?remote(?:[- ](?:first|friendly|working|work))?\b|\bhybrid\b|\bwork(?:ing)? from (?:home|anywhere)\b|\bWFH\b/gi,
    unless:
      /\b(?:no|not|non)[- ]remote\b|\bremote (?:work )?(?:is )?not (?:available|possible|offered|an option)\b|\b(?:on[- ]?site|in[- ]office|office[- ]based) only\b|\bfully office[- ]based\b/i,
    note: 'Says where and how you would work.',
  },
  {
    id: 'flexible-hours',
    label: 'Flexible hours',
    pattern:
      /\bflexible (?:hours|working(?: hours| pattern| arrangements)?|schedules?|start(?: times?)?|working time)\b|\bflexi[- ]?time\b|\bcore hours\b|\bchoose your (?:own )?hours\b/gi,
    note: 'Room to fit work around life.',
  },
  {
    id: 'parental-leave',
    label: 'Parental leave',
    pattern: /\b(?:enhanced |paid |generous |shared )?(?:parental|maternity|paternity|adoption) leave\b/gi,
    note: 'Family leave written down, not left to goodwill.',
  },
  {
    id: 'learning-budget',
    label: 'Learning budget',
    pattern:
      /\b(?:learning|training|education|development|conference|L&D|book|course|personal development)\s+(?:budget|allowance|stipend|fund)\b|\b(?:budget|allowance|stipend)\s+for\s+(?:learning|training|courses|conferences|books|development)\b|\btuition (?:reimbursement|assistance)\b/gi,
    note: 'Real money set aside for you to grow.',
  },
  {
    id: 'four-day-week',
    label: 'Four-day week',
    pattern: /\b(?:4|four)[- ]day (?:work(?:ing)? ?)?week\b|\b(?:32|thirty[- ]two)[- ]hour (?:work(?:ing)? ?)?week\b|\b(?:9|nine)[- ]day fortnight\b|\bcompressed hours\b/gi,
    note: 'More weekend, same job.',
  },
  {
    id: 'pension',
    label: 'Pension or 401(k) match',
    pattern: /\bpension\b|\b401\s?\(?k\)?(?:\s+match(?:ing)?)?|\bretirement (?:plan|match|matching|contributions?|savings)\b|\bsuperannuation\b|\bKiwiSaver\b/gi,
    note: 'Future you says thanks.',
  },
  {
    id: 'mentorship',
    label: 'Mentorship',
    pattern: /\bmentor(?:ship|ing|s)?\b|\bbuddy (?:system|scheme|programme|program)\b|\bcoaching\b/gi,
    note: 'Someone to learn from, on purpose.',
  },
  {
    id: 'visa',
    label: 'Visa sponsorship',
    pattern: /\bvisa sponsorship\b|\bsponsor(?:ship)?\s+(?:for\s+)?(?:your\s+|a\s+|work\s+)?visas?\b|\b(?:can|will|able to|happy to) sponsor\b|\bskilled worker visa\b|\bH-?1B\b/gi,
    unless: /\b(?:unable to|cannot|can['’]t|can not|do not|don['’]t|does not|doesn['’]t|not able to|won['’]t|will not|no)\s+(?:offer\s+|provide\s+)?(?:visa\s+)?sponsor/i,
    note: 'Open to people who need a visa.',
  },
  {
    id: 'progression',
    label: 'Clear progression',
    pattern:
      /\bcareer (?:ladder|framework|paths?|pathways?|progression|development plans?|levels?)\b|\bprogression (?:framework|plans?|paths?|routes?)\b|\bpromotion (?:criteria|cycles?|framework|process)\b|\blevell?ing (?:framework|guide|matrix)\b|\bclear path to\b/gi,
    note: 'You can see where the job leads.',
  },
  {
    id: 'interview-process',
    label: 'Interview process explained',
    pattern:
      /\b(?:interview|hiring|recruitment|selection) (?:process|stages?|steps)\b|\b(?:one|two|three|four|five|[1-5])[- ](?:stage|step) (?:interview|process)\b|\bpairing (?:session|interview)\b|\btake[- ]home (?:task|exercise|assignment)\b|\b(?:hear|get) back to you within\b|\brespond within\b/gi,
    note: 'You know what you are signing up for before you apply.',
  },
  {
    id: 'leave-days',
    label: 'Generous leave, in numbers',
    pattern: /\b(?:2[5-9]|[34]\d)\+?\s+days['’]?\s+(?:of\s+)?(?:paid\s+)?(?:annual leave|holidays?|pto|vacation|paid time off|leave)\b/gi,
    note: 'An actual number of days, and a good one.',
  },
  {
    id: 'adjustments',
    label: 'Accessible hiring',
    pattern: /\breasonable adjustments\b|\b(?:accommodations?|adjustments?) (?:during|for|throughout|in) (?:the |our )?(?:interview|hiring|application|recruitment)/gi,
    note: 'They will adapt the process if you need it.',
  },
]

/* -------------------------------------------------------------------------- */
/* Salary                                                                     */
/* -------------------------------------------------------------------------- */

const SYM = '[$£€]'
const CODE = '(?:USD|GBP|EUR)'
const NUM = '\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d{1,3}(?:\\.\\d{3})+(?![\\d.])|\\d+(?:\\.\\d{1,2})?'
const ONE = `(?<![\\w.,])(?:(${SYM})\\s?|\\b(${CODE})\\s?)?(${NUM})(?:\\s?([kK])(?![a-zA-Z]))?(?:\\s?(${CODE})(?![a-zA-Z]))?`
const MONEY_RE = new RegExp(`${ONE}(?:\\s*(-|–|—|to|and)\\s*${ONE})?`, 'g')
const FIRST_ONLY_RE = new RegExp(`^${ONE}`)

const SALARY_LINE = /\b(?:salary|salaries|pay|compensation|comp|base|wages?|rate|OTE|package|earn|earning|remuneration|range|per annum|p\.a)\b/i
const NOT_SALARY_LINE =
  /\b(?:budget|stipend|allowance|funding|raised|revenue|valuation|relocation|sign[- ]on|signing|equipment|referral|bonus|match|matching|reimburse\w*|customers?|clients?|ARR|MRR|grant|prize)\b/i
const BIG_UNIT_AFTER = /^\s?(?:m|mm|bn|b|million|billion)\b/i
const PERIOD_AFTER =
  /^[^\n]{0,25}?(?:\b(?:per|a|an|each)\s+(year|annum|hour|day|month|week)\b|\/\s?(yr|year|annum|hr|hour|h|day|d|mo|month|wk|week)\b|\b(annually|yearly|hourly|daily|monthly|weekly)\b|\b(p\.a)\.?|\b(pa)\b)/i
const PERIOD_BEFORE = /\b(hourly|daily|day|annual|yearly|monthly|weekly)\s+(?:rate|salary|pay|wage|base)\b|\bper (hour|day|year|annum|month|week)\b/i

const CURRENCY_BY_TOKEN: Record<string, CurrencyCode> = { $: 'USD', '£': 'GBP', '€': 'EUR', USD: 'USD', GBP: 'GBP', EUR: 'EUR' }
const SYMBOL: Record<CurrencyCode, string> = { USD: '$', GBP: '£', EUR: '€' }
const PERIOD_TEXT: Record<SalaryPeriod, string> = {
  year: 'a year',
  month: 'a month',
  week: 'a week',
  day: 'a day',
  hour: 'an hour',
}

function toPeriod(token: string | undefined): SalaryPeriod | null {
  if (!token) return null
  const word = token.toLowerCase().replace(/\./g, '')
  if (['year', 'yr', 'annum', 'annually', 'yearly', 'annual', 'pa'].includes(word)) return 'year'
  if (['hour', 'hr', 'h', 'hourly'].includes(word)) return 'hour'
  if (['day', 'd', 'daily'].includes(word)) return 'day'
  if (['month', 'mo', 'monthly'].includes(word)) return 'month'
  if (['week', 'wk', 'weekly'].includes(word)) return 'week'
  return null
}

function parseNumber(raw: string): number {
  if (raw.includes(',')) return Number.parseFloat(raw.replace(/,/g, ''))
  if (/^\d{1,3}(?:\.\d{3})+$/.test(raw)) return Number.parseInt(raw.replace(/\./g, ''), 10)
  return Number.parseFloat(raw)
}

/** "80000" → "80k", "82500" → "82.5k", "25.5" → "25.50". */
export function formatAmount(value: number, currency: CurrencyCode | null): string {
  const symbol = currency ? SYMBOL[currency] : ''
  if (value >= 1000) return `${symbol}${Number((value / 1000).toFixed(1))}k`
  return `${symbol}${Number.isInteger(value) ? value : value.toFixed(2)}`
}

const NOT_STATED: SalaryInfo = {
  stated: false,
  min: null,
  max: null,
  isRange: false,
  currency: null,
  period: null,
  periodInferred: false,
  display: 'Not stated',
  note: 'No figure in the ad. It is completely fair to ask for the range up front.',
  raw: '',
  start: -1,
}

interface SalaryCandidate {
  info: SalaryInfo
  score: number
}

function lineAround(text: string, start: number, end: number): { line: string; before: string; after: string } {
  const lineStart = text.lastIndexOf('\n', start - 1) + 1
  const nextBreak = text.indexOf('\n', end)
  const lineEnd = nextBreak === -1 ? text.length : nextBreak
  return { line: text.slice(lineStart, lineEnd), before: text.slice(lineStart, start), after: text.slice(end, lineEnd) }
}

function salaryCandidate(text: string, match: RegExpExecArray): SalaryCandidate | null {
  const [, sym1, code1, num1, k1, suffix1, sep, sym2, code2, num2, k2, suffix2] = match
  let raw = match[0]
  const start = match.index
  let currencyToken = sym1 || code1 || suffix1 || sym2 || code2 || suffix2
  let hasK = Boolean(k1 || k2)
  let min = parseNumber(num1!) * (k1 ? 1000 : 1)
  let max: number | null = num2 ? parseNumber(num2) * (k2 ? 1000 : 1) : null

  if (max !== null) {
    // "$80-100k": the unit on one side applies to both.
    if (k2 && !k1 && min < 1000) min *= 1000
    if (k1 && !k2 && max < 1000) max *= 1000
    const before = text.slice(Math.max(0, start - 12), start)
    const validRange = max >= min && max <= min * 4 && (sep?.toLowerCase() !== 'and' || /between\s*$/i.test(before))
    if (!validRange) {
      raw = FIRST_ONLY_RE.exec(raw)?.[0] ?? raw
      max = null
      currencyToken = sym1 || code1 || suffix1
      hasK = Boolean(k1)
    }
  }

  const end = start + raw.length
  const { line, before, after } = lineAround(text, start, end)
  if (BIG_UNIT_AFTER.test(after)) return null
  if (/^401\s?k$/i.test(raw.trim())) return null
  if (!currencyToken && !hasK) return null
  if (!currencyToken && !SALARY_LINE.test(line)) return null
  if (!(min > 0)) return null

  const periodMatch = PERIOD_AFTER.exec(after) ?? PERIOD_BEFORE.exec(before)
  const explicitPeriod = periodMatch ? toPeriod(periodMatch.slice(1).find(Boolean)) : null
  const top = max ?? min
  const period = explicitPeriod ?? (top >= 10000 ? 'year' : null)
  const currency = currencyToken ? (CURRENCY_BY_TOKEN[currencyToken.toUpperCase()] ?? null) : null
  const isRange = max !== null && max !== min

  let score = 0
  if (SALARY_LINE.test(line)) score += 3
  if (NOT_SALARY_LINE.test(line)) score -= 3
  if (isRange) score += 2
  if (explicitPeriod) score += 1
  if (top >= 10000) score += 1
  if (currency) score += 1

  const amount = isRange ? `${formatAmount(min, currency)} – ${formatAmount(max!, currency)}` : formatAmount(min, currency)
  const display = period ? `${amount} ${PERIOD_TEXT[period]}` : amount
  const note = !explicitPeriod && period
    ? 'Period not stated, so this assumes it is yearly.'
    : isRange
      ? 'A real range. Lovely.'
      : 'A single figure: ask whether there is any room around it.'

  return {
    score,
    info: {
      stated: true,
      min,
      max: isRange ? max : min,
      isRange,
      currency,
      period,
      periodInferred: !explicitPeriod && period !== null,
      display,
      note,
      raw: raw.trim(),
      start: start + (raw.length - raw.trimStart().length),
    },
  }
}

/** Find the most salary-like amount or range in an ad. */
export function parseSalary(text: string): SalaryInfo {
  let best: SalaryCandidate | null = null
  MONEY_RE.lastIndex = 0
  for (let match = MONEY_RE.exec(text); match; match = MONEY_RE.exec(text)) {
    const candidate = salaryCandidate(text, match)
    if (candidate && candidate.score >= 2 && (!best || candidate.score > best.score)) best = candidate
  }
  return best ? best.info : { ...NOT_STATED }
}

/* -------------------------------------------------------------------------- */
/* Experience and seniority                                                   */
/* -------------------------------------------------------------------------- */

const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15,
}
const WORDS = Object.keys(WORD_NUMBERS).join('|')
const YEARS_RE = new RegExp(
  `(?<![\\w.])(\\d{1,2}|${WORDS})\\s*(\\+|plus)?\\s*(?:(?:-|–|—|to)\\s*(\\d{1,2}|${WORDS})\\s*(\\+)?\\s*)?(?:years?|yrs?)\\b`,
  'gi',
)
const YEARS_INCLUDE_BEFORE = /\b(?:at least|minimum(?: of)?|min\.?|over|more than|upwards of|in excess of)\s*$/i
const YEARS_INCLUDE_AFTER =
  /^[^.\n]{0,45}?\b(?:experien\w*|exp\b|track record|background|working|worked|hands[- ]on|professional|industry|commercial|building|developing|in (?:a |an )?(?:similar|related|relevant|comparable))/i
const YEARS_EXCLUDE_AFTER = /^\s*(?:ago|old|of age|in business|of (?:history|trading|operations?)|anniversary|warranty|contract)/i
const YEARS_EXCLUDE_BEFORE =
  /\b(?:founded|established|been (?:around|operating|trading|in business)(?: for)?(?: over)?|for(?: over)?|since|over the (?:last|past)|in the (?:last|past)|aged?)\s*$/i

const toYears = (token: string): number => WORD_NUMBERS[token.toLowerCase()] ?? Number.parseInt(token, 10)

export function parseExperience(text: string): ExperienceInfo {
  let best: ExperienceInfo = { years: null, phrase: null, start: -1, end: -1 }
  for (const match of text.matchAll(YEARS_RE)) {
    const start = match.index
    const end = start + match[0].length
    const before = text.slice(Math.max(0, start - 30), start)
    const after = text.slice(end, end + 60)
    if (YEARS_EXCLUDE_AFTER.test(after) || YEARS_EXCLUDE_BEFORE.test(before)) continue
    const plus = Boolean(match[2] || match[4])
    if (!plus && !YEARS_INCLUDE_BEFORE.test(before) && !YEARS_INCLUDE_AFTER.test(after)) continue
    const low = toYears(match[1]!)
    const high = match[3] ? toYears(match[3]) : null
    if (!Number.isFinite(low) || low > 40) continue
    if (best.years === null || low > best.years) {
      const phrase =
        high !== null && high > low ? `${low}–${high} years` : `${low}${plus ? '+' : ''} ${low === 1 && !plus ? 'year' : 'years'}`
      best = { years: low, phrase, start, end }
    }
  }
  return best
}

const SENIORITY_RULES: { level: Seniority; pattern: RegExp }[] = [
  { level: 'intern', pattern: /\b(?:intern|interns|internship|apprentice(?:ship)?|placement student|co-?op student)\b/i },
  { level: 'junior', pattern: /\b(?:junior|jr\.?|entry[- ]level|graduate|grad|trainee|early[- ]career)(?![\w-])/i },
  { level: 'mid', pattern: /\b(?:mid[- ]?level|mid[- ]weight|intermediate|mid)\b/i },
  { level: 'principal', pattern: /\b(?:principal|distinguished|director|head of|vp|vice president|chief|cto|cio|cpo|fellow)\b/i },
  { level: 'lead', pattern: /\b(?:lead|staff|manager|team lead|tech lead)\b/i },
  { level: 'senior', pattern: /\b(?:senior|sr\.?|snr)(?![\w-])/i },
]

export const SENIORITY_LABEL: Record<Seniority, string> = {
  intern: 'Intern',
  junior: 'Junior',
  mid: 'Mid-level',
  senior: 'Senior',
  lead: 'Lead',
  principal: 'Principal',
}

const JUNIOR_SIGNAL = /\b(?:entry[- ]level|junior|jr\.|graduate (?:role|position|scheme|programme|program|job)|no (?:prior )?experience (?:required|needed|necessary))(?![\w-])/i
const SENIOR_SIGNAL = /\b(?:senior|sr\.)(?![\w-])/i

const TITLE_LINE = /^\s*(?:job\s+)?(?:title|role|position)\s*[:\-–]\s*(.+)$/im

export function extractTitle(text: string): string | null {
  const labelled = TITLE_LINE.exec(text)?.[1]
  const candidate = labelled ?? text.split('\n').find((line) => line.trim())
  if (!candidate) return null
  const cleaned = candidate.replace(/^#+\s*/, '').replace(/\*\*|__/g, '').trim()
  if (!cleaned || cleaned.length > 90 || cleaned.split(/\s+/).length > 12) return null
  return cleaned
}

function levelFromYears(years: number): Seniority {
  if (years < 3) return 'junior'
  if (years < 5) return 'mid'
  if (years < 8) return 'senior'
  if (years < 12) return 'lead'
  return 'principal'
}

export function guessSeniority(text: string, title: string | null, experience: ExperienceInfo): SeniorityInfo {
  let level: Seniority | null = null
  let basis: SeniorityInfo['basis'] = null
  if (title) {
    const rule = SENIORITY_RULES.find((item) => item.pattern.test(title))
    if (rule) {
      level = rule.level
      basis = 'title'
    }
  }
  if (!level && experience.years !== null) {
    level = levelFromYears(experience.years)
    basis = 'years'
  }
  if (!level) {
    if (JUNIOR_SIGNAL.test(text)) level = 'junior'
    else if (SENIOR_SIGNAL.test(text)) level = 'senior'
    if (level) basis = 'text'
  }

  let contradiction: string | null = null
  let signal: string | null = null
  if (title && basis === 'title' && (level === 'junior' || level === 'intern')) {
    signal = SENIORITY_RULES.find((item) => item.level === level)?.pattern.exec(title)?.[0] ?? null
  }
  signal ??= JUNIOR_SIGNAL.exec(text)?.[0] ?? null
  if (signal && experience.years !== null && experience.years >= 3) {
    contradiction = `It says "${signal.toLowerCase()}" but asks for ${experience.phrase}. Worth asking which level they are hiring, and paying, for.`
  }
  return { level, basis, contradiction }
}

/* -------------------------------------------------------------------------- */
/* Requirements                                                               */
/* -------------------------------------------------------------------------- */

type Section = 'must' | 'nice' | 'other' | null

const APOS = "['’]"
const NICE_HEADINGS = [
  'nice[- ]to[- ]haves?',
  'bonus(?: points)?',
  'preferred(?: (?:qualifications|skills|experience|requirements))?',
  'desirable(?: (?:skills|criteria|experience|qualifications))?',
  'desired(?: (?:skills|qualifications|experience))?',
  `(?:it(?:${APOS}s| is| would be) )?a (?:big )?plus`,
  'plus(?:es)?',
  'good to have',
  'even better(?: if you have)?',
  'extra credit',
  '(?:bonus|nice) if you have',
  'would be (?:great|nice) if you have',
]
const MUST_HEADINGS = [
  '(?:key |minimum |basic |essential |required |core |technical |must[- ]have )?(?:requirements|qualifications|skills|criteria|experience)(?: (?:and|&) (?:experience|qualifications|skills))?',
  `what you(?:${APOS}ll| will)? (?:need|bring)`,
  `(?:what|who) we(?:${APOS}re| are) looking for`,
  'what you need',
  `you(?:${APOS}ll| will)? have`,
  'must[- ]haves?',
  'essentials?',
  'about you',
  'who you are',
  'you are',
  'is this you\\??',
  'your (?:skills|experience|profile|background)',
  '(?:the )?ideal candidate(?: will have)?',
]
const OTHER_HEADINGS = [
  'benefits(?: (?:and|&) perks)?',
  'perks(?: (?:and|&) benefits)?',
  'what we offer',
  `what(?:${APOS}s| is) in it for you`,
  'why (?:join|work)(?: (?:us|with us|here))?',
  '(?:compensation|salary|pay)(?: (?:and|&) benefits)?',
  'package',
  '(?:key |your |main )?responsibilities',
  `what you(?:${APOS}ll| will) (?:do|be doing|work on)`,
  '(?:about|the) (?:the )?(?:role|team|company|job|us|opportunity)',
  'about',
  'how to apply',
  '(?:our |the )?(?:interview|hiring|recruitment|application) (?:process|steps)',
  'interview',
  'location',
  'day[- ]to[- ]day',
  'a day in the life',
  'equal opportunit(?:y|ies)(?: employer)?',
  'diversity(?: (?:and|&) inclusion)?',
  '(?:our )?values',
  '(?:job )?(?:summary|overview|description)',
  '(?:job )?title',
  'role',
  'position',
  'working (?:hours|pattern)',
  'hours',
  'start date',
  'contract(?: type)?',
]
const fullMatch = (alternatives: string[]) => new RegExp(`^(?:${alternatives.join('|')})\\s*(?:\\(.*\\))?$`, 'i')
const NICE_HEADING = fullMatch(NICE_HEADINGS)
const MUST_HEADING = fullMatch(MUST_HEADINGS)
const OTHER_HEADING = fullMatch(OTHER_HEADINGS)

const BULLET = /^\s*(?:[-*•·▪●◦–—+]|\d{1,2}[.)])\s+/
const NICE_LINE =
  /\bpreferred\b|\bbonus points?\b|\b(?:a|big|huge|definite|real|is a|be a)\s+(?:plus|bonus)\b|\bnice[- ]to[- ]have\b|\bdesirable\b|\bideally\b|\badvantageous\b|\b(?:an|a big) advantage\b|\bgood to have\b/i
const MUST_LINE = /\b(?:must(?: have| be| possess)?|required|essential|mandatory|you(?:['’]ll| will)? need|we need you to|minimum of|at least \d)\b/i

function classifyHeading(text: string): Section | undefined {
  if (NICE_HEADING.test(text)) return 'nice'
  if (MUST_HEADING.test(text)) return 'must'
  if (OTHER_HEADING.test(text)) return 'other'
  return undefined
}

interface HeadingHit {
  section: Section
  rest: string
}

function readHeading(rawLine: string): HeadingHit | null {
  if (BULLET.test(rawLine)) return null
  const stripped = rawLine
    .trim()
    .replace(/^#+\s*/, '')
    .replace(/^(\*\*|__)(.*)\1$/, '$2')
    .replace(/\*\*|__/g, '')
    .trim()
  if (!stripped) return null
  const inline = /^([^:]{2,50}):\s*(.*)$/.exec(stripped)
  const head = (inline ? inline[1]! : stripped).trim()
  const rest = inline ? inline[2]!.trim() : ''
  if (head.split(/\s+/).length > 7 || /[.!]$/.test(head)) return null
  const section = classifyHeading(head)
  if (section === undefined) return null
  return { section, rest }
}

const cleanItem = (line: string) => line.replace(BULLET, '').replace(/[;,]\s*$/, '').trim()

export function splitRequirements(text: string): Requirements {
  const must: string[] = []
  const nice: string[] = []
  const add = (list: string[], item: string) => {
    const clean = cleanItem(item)
    if (clean.length >= 2 && !list.includes(clean)) list.push(clean)
  }

  let section: Section = null
  for (const rawLine of text.split('\n')) {
    if (!rawLine.trim()) continue
    const heading = readHeading(rawLine)
    if (heading) {
      // "Location: London" mid-section is a fact, not a new section.
      if (heading.section === 'other' && heading.rest) continue
      section = heading.section
      if (heading.rest && section === 'must') add(NICE_LINE.test(heading.rest) ? nice : must, heading.rest)
      if (heading.rest && section === 'nice') add(nice, heading.rest)
      continue
    }
    if (section === 'must') add(NICE_LINE.test(rawLine) ? nice : must, rawLine)
    else if (section === 'nice') add(nice, rawLine)
    else if (section === null) {
      // No heading yet (or a prose ad): only sentences that say what they are.
      for (const sentence of rawLine.split(/(?<=[.!?])\s+/)) {
        if (NICE_LINE.test(sentence)) add(nice, sentence)
        else if (MUST_LINE.test(sentence)) add(must, sentence)
      }
    }
  }
  return { mustHaves: must, niceToHaves: nice }
}

/* -------------------------------------------------------------------------- */
/* Skills                                                                     */
/* -------------------------------------------------------------------------- */

const SKILL_FLUFF = new Set([
  'entry-level', 'required', 'need', 'solid', 'understanding', 'knowledge', 'excellent', 'proven',
  'familiarity', 'comfort', 'comfortable', 'background', 'nice', 'ideally', 'preferred', 'bonus',
  'desirable', 'essential', 'minimum', 'least', 'building', 'production', 'clear', 'mission',
  // Contraction tails left behind by the tokenizer ("you'll" → "ll").
  'll', 're', 've', 'don', 'isn', 'aren', 'won', 'doesn',
])

function skillSourceText(text: string, requirements: Requirements, redSpans: Span[]): string {
  const fromRequirements = [...requirements.mustHaves, ...requirements.niceToHaves].join('\n')
  const source = fromRequirements.split(/\s+/).length >= 12 ? fromRequirements : text
  if (source !== text) {
    // Strip red-flag phrases from the requirement lines too, so "passionate" isn't a "skill".
    let cleaned = source
    for (const rule of RED_FLAG_RULES) cleaned = cleaned.replace(new RegExp(rule.pattern.source, rule.pattern.flags), ' ')
    return cleaned
  }
  let cleaned = ''
  let cursor = 0
  for (const span of redSpans) {
    cleaned += `${text.slice(cursor, span.start)} `
    cursor = span.end
  }
  return cleaned + text.slice(cursor)
}

export function topSkillsFrom(source: string, limit = 12): string[] {
  return extractKeywords(source, limit + SKILL_FLUFF.size)
    .filter((word) => !SKILL_FLUFF.has(word) && !/^\d/.test(word))
    .slice(0, limit)
}

/* -------------------------------------------------------------------------- */
/* Decode                                                                     */
/* -------------------------------------------------------------------------- */

interface Span {
  start: number
  end: number
  kind: 'red' | 'green'
  flagId: string
}

export const SEVERITY_WEIGHT: Record<Severity, number> = { high: 14, medium: 8, low: 4 }
const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 }
const GREEN_WEIGHT = 5
const GREEN_CAP = 40
const BASE_SCORE = 55

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

function buildVerdict(score: number, reds: RedFlag[], greens: GreenFlag[], salary: SalaryInfo): Verdict {
  const r = reds.length
  const g = greens.length
  if (score >= 70) {
    return {
      score,
      light: 'green',
      label: 'Looks healthy',
      summary:
        r === 0
          ? `Clear and specific: ${plural(g, 'green flag')} and no red ones. Worth your time.`
          : `Mostly clear and fair: ${plural(g, 'green flag')}, ${plural(r, 'red flag')}. Worth your time; ask about the red.`,
    }
  }
  if (score >= 40) {
    return {
      score,
      light: 'amber',
      label: 'Proceed with questions',
      summary:
        r === 0 && g === 0
          ? `Not much to go on either way. Ask about ${salary.stated ? 'the team and the hiring process' : 'the salary and the hiring process'}.`
          : `A mixed bag: ${plural(g, 'green flag')}, ${plural(r, 'red flag')}. Apply, but bring your questions.`,
    }
  }
  return {
    score,
    light: 'red',
    label: 'Read the small print',
    summary:
      r >= 8
        ? `${plural(r, 'red flag')} to ${g} green. If you still apply, bring a long list of questions.`
        : `${plural(r, 'red flag')} to ${g} green. Not a hard no, but go in with your questions ready.`,
  }
}

export function scoreAd(reds: RedFlag[], greens: GreenFlag[], wordCount: number, hasContradiction: boolean): number {
  const greenPoints = greens.reduce((sum, flag) => sum + (flag.id === SALARY_FLAG_ID ? 12 : GREEN_WEIGHT), 0)
  const redPoints = reds
    .filter((flag) => flag.id !== LEVEL_MISMATCH_ID)
    .reduce((sum, flag) => sum + SEVERITY_WEIGHT[flag.severity], 0)
  let score = BASE_SCORE + Math.min(greenPoints, GREEN_CAP) - redPoints
  if (hasContradiction) score -= 10
  if (wordCount < 50) score -= 10
  return Math.max(0, Math.min(100, Math.round(score)))
}

function buildSegments(text: string, spans: Span[]): Segment[] {
  if (!text) return []
  const sorted = [...spans].sort(
    (a, b) =>
      a.start - b.start || (a.kind === b.kind ? 0 : a.kind === 'red' ? -1 : 1) || b.end - b.start - (a.end - a.start),
  )
  const segments: Segment[] = []
  let cursor = 0
  for (const span of sorted) {
    if (span.start < cursor || span.end <= span.start) continue
    if (span.start > cursor) segments.push({ text: text.slice(cursor, span.start), kind: null })
    segments.push({ text: text.slice(span.start, span.end), kind: span.kind, flagId: span.flagId })
    cursor = span.end
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), kind: null })
  return segments
}

const EMPTY_EXPERIENCE: ExperienceInfo = { years: null, phrase: null, start: -1, end: -1 }

export function decodeJobAd(input: string): DecodedAd {
  const text = input ?? ''
  const trimmed = text.trim()
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0
  if (!trimmed) {
    return {
      empty: true,
      wordCount: 0,
      title: null,
      redFlags: [],
      greenFlags: [],
      salary: { ...NOT_STATED },
      experience: { ...EMPTY_EXPERIENCE },
      seniority: { level: null, basis: null, contradiction: null },
      requirements: { mustHaves: [], niceToHaves: [] },
      topSkills: [],
      verdict: { score: 0, light: 'none', label: 'Waiting for an ad', summary: 'Paste a job ad to see what it really says.' },
      highlights: [],
    }
  }

  const salary = parseSalary(text)
  const ctx: RuleContext = { salary }
  const spans: Span[] = []
  const redSpans: Span[] = []

  const redFlags: { flag: RedFlag; first: number }[] = []
  for (const rule of RED_FLAG_RULES) {
    if (rule.when && !rule.when(ctx)) continue
    const hits = [...text.matchAll(rule.pattern)].filter(
      (hit) => !rule.reject?.(hit[0], text.slice(Math.max(0, hit.index - 25), hit.index)),
    )
    if (hits.length === 0 || hits.length < (rule.minCount ?? 1)) continue
    for (const hit of hits) {
      const span: Span = { start: hit.index, end: hit.index + hit[0].length, kind: 'red', flagId: rule.id }
      spans.push(span)
      redSpans.push(span)
    }
    redFlags.push({
      flag: {
        id: rule.id,
        label: rule.label,
        severity: rule.severity,
        phrase: hits[0]![0].trim(),
        count: hits.length,
        why: rule.why,
        ask: rule.ask,
      },
      first: hits[0]!.index,
    })
  }

  const greenFlags: GreenFlag[] = []
  if (salary.stated) {
    greenFlags.push({
      id: SALARY_FLAG_ID,
      label: salary.isRange ? 'Salary range stated' : 'Salary stated',
      phrase: salary.raw,
      note: salary.isRange ? 'A real number range. Lovely.' : 'An actual figure, not just "competitive".',
    })
    spans.push({ start: salary.start, end: salary.start + salary.raw.length, kind: 'green', flagId: SALARY_FLAG_ID })
  }
  for (const rule of GREEN_FLAG_RULES) {
    if (rule.unless?.test(text)) continue
    const hits = [...text.matchAll(rule.pattern)]
    if (hits.length === 0) continue
    for (const hit of hits) spans.push({ start: hit.index, end: hit.index + hit[0].length, kind: 'green', flagId: rule.id })
    greenFlags.push({ id: rule.id, label: rule.label, phrase: hits[0]![0].trim(), note: rule.note })
  }

  const title = extractTitle(text)
  const experience = parseExperience(text)
  const seniority = guessSeniority(text, title, experience)
  if (seniority.contradiction && experience.start >= 0) {
    redFlags.push({
      flag: {
        id: LEVEL_MISMATCH_ID,
        label: 'Junior title, senior ask',
        severity: 'high',
        phrase: text.slice(experience.start, experience.end),
        count: 1,
        why: 'A junior or entry-level title with senior requirements can mean senior work at a junior salary.',
        ask: 'Is this role paid at the junior or the senior level, and why the years requirement?',
      },
      first: experience.start,
    })
    const span: Span = { start: experience.start, end: experience.end, kind: 'red', flagId: LEVEL_MISMATCH_ID }
    spans.push(span)
    redSpans.push(span)
  }

  redFlags.sort((a, b) => SEVERITY_ORDER[a.flag.severity] - SEVERITY_ORDER[b.flag.severity] || a.first - b.first)
  const reds = redFlags.map((entry) => entry.flag)

  const requirements = splitRequirements(text)
  redSpans.sort((a, b) => a.start - b.start)
  const nonOverlapping = redSpans.filter((span, index) => index === 0 || span.start >= redSpans[index - 1]!.end)
  const topSkills = topSkillsFrom(skillSourceText(text, requirements, nonOverlapping))

  const score = scoreAd(reds, greenFlags, wordCount, Boolean(seniority.contradiction))
  return {
    empty: false,
    wordCount,
    title,
    redFlags: reds,
    greenFlags,
    salary,
    experience,
    seniority,
    requirements,
    topSkills,
    verdict: buildVerdict(score, reds, greenFlags, salary),
    highlights: buildSegments(text, spans),
  }
}

/* -------------------------------------------------------------------------- */
/* CV comparison and summary                                                  */
/* -------------------------------------------------------------------------- */

export interface CvComparison {
  covered: number
  total: number
  matched: string[]
  missing: string[]
}

/** How many of the ad's top skills appear in the CV text. */
export function compareWithCv(cvText: string, decoded: DecodedAd): CvComparison {
  // An empty job description keeps the comparison to exactly the skills shown on screen.
  const report = matchTextToJob(cvText, '', decoded.topSkills)
  return { covered: report.matched.length, total: report.keywords.length, matched: report.matched, missing: report.missing }
}

export function experienceLabel(decoded: DecodedAd): string {
  return decoded.experience.phrase ?? 'Not specified'
}

export function seniorityLabel(decoded: DecodedAd): string {
  const { level, basis } = decoded.seniority
  if (!level) return 'Unclear'
  const from = basis === 'title' ? 'from the title' : basis === 'years' ? 'from the years asked' : 'from the wording'
  return `${SENIORITY_LABEL[level]} (${from})`
}

/** Plain-text summary for the clipboard. */
export function summaryText(decoded: DecodedAd): string {
  if (decoded.empty) return 'Job Ad Decoder: nothing decoded yet.'
  const { verdict, redFlags, greenFlags, salary, requirements, topSkills, seniority } = decoded
  const lines = [
    `Job Ad Decoder${decoded.title ? `: ${decoded.title}` : ''}`,
    `Ad health: ${verdict.score}/100 (${verdict.label})`,
    verdict.summary,
    '',
    `Salary: ${salary.display}`,
    `Experience: ${experienceLabel(decoded)}`,
    `Seniority: ${seniorityLabel(decoded)}`,
  ]
  if (seniority.contradiction) lines.push(`Heads up: ${seniority.contradiction}`)
  lines.push('', `Red flags (${redFlags.length}):`)
  if (redFlags.length === 0) lines.push('- None spotted')
  for (const flag of redFlags) {
    lines.push(`- ${flag.label}: "${flag.phrase}"${flag.count > 1 ? ` (x${flag.count})` : ''}`)
    lines.push(`  Why it matters: ${flag.why}`)
    lines.push(`  Ask them: ${flag.ask}`)
  }
  lines.push('', `Green flags (${greenFlags.length}):`)
  if (greenFlags.length === 0) lines.push('- None spotted')
  for (const flag of greenFlags) lines.push(`- ${flag.label}: "${flag.phrase}"`)
  if (requirements.mustHaves.length) lines.push('', 'Must-haves:', ...requirements.mustHaves.map((item) => `- ${item}`))
  if (requirements.niceToHaves.length) lines.push('', 'Nice-to-haves:', ...requirements.niceToHaves.map((item) => `- ${item}`))
  if (topSkills.length) lines.push('', `Top skills: ${topSkills.join(', ')}`)
  return lines.join('\n')
}
