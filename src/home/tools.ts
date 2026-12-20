import {
  AtSign,
  AudioLines,
  Flame,
  FileSearch,
  GitCommitHorizontal,
  Handshake,
  Mic,
  BadgeCheck,
  Briefcase,
  ClipboardList,
  Droplets,
  Dumbbell,
  FileText,
  Globe,
  Image,
  Mail,
  MessagesSquare,
  Moon,
  NotebookPen,
  Palette,
  Pill,
  ReceiptText,
  Repeat,
  Scale,
  ScanSearch,
  Search,
  Smile,
  Target,
  Timer,
  Wallet,
  Columns3,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { APP_ROUTE } from './config'

export type ToolStatus = 'live' | 'soon'

export type ToolCategory =
  | 'career'
  | 'design'
  | 'life'
  | 'productivity'
  | 'finance'

export interface CategoryMeta {
  id: ToolCategory
  label: string
  blurb: string
  icon: LucideIcon
}

/** Display order of the hub sections. */
export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'career',
    label: 'Career & job search',
    blurb: 'Win the application: CVs, cover letters, tracking, and interview prep.',
    icon: Briefcase,
  },
  {
    id: 'design',
    label: 'Personal brand',
    blurb: 'Look sharp online: a career timeline, LinkedIn banners, signatures, and link previews.',
    icon: Palette,
  },
  {
    id: 'life',
    label: 'Health & life',
    blurb: 'Track the everyday stuff: hydration, habits, sleep, mood, and more.',
    icon: Droplets,
  },
  {
    id: 'productivity',
    label: 'Productivity',
    blurb: 'Get things done — focus sessions, ambient sound, notes, and boards.',
    icon: Timer,
  },
  {
    id: 'finance',
    label: 'Finance',
    blurb: 'Invoices and money math, done privately on your device.',
    icon: Wallet,
  },
]

export const CATEGORY_BY_ID: Map<ToolCategory, CategoryMeta> = new Map(
  CATEGORIES.map((category) => [category.id, category]),
)

export type ToolId = string

export interface ToolDefinition {
  id: ToolId
  /** Subdomain label, e.g. "cv" for https://cv.example.com */
  slug: string
  /** Hub hash path used for in-page previews, e.g. "/cv-builder" */
  route: string
  name: string
  tagline: string
  icon: LucideIcon
  status: ToolStatus
  category: ToolCategory
  features?: string[]
}

export const TOOLS: ToolDefinition[] = [
  /* --- Career & job search ---------------------------------------------- */
  {
    id: 'cv-builder',
    slug: 'cv',
    route: APP_ROUTE,
    name: 'CV Builder',
    tagline: 'Build an ATS-friendly CV with a live preview.',
    icon: FileText,
    status: 'live',
    category: 'career',
    features: [
      'Live A4 preview with automatic pagination',
      'ATS-friendly PDF and PNG export',
      'Six one-click templates with a full design panel',
      'AI-assisted writing and easy backup/import',
    ],
  },
  {
    id: 'ats-scanner',
    slug: 'ats',
    route: '/ats-scanner',
    name: 'ATS Scanner',
    tagline: 'Check how well your CV passes applicant tracking systems.',
    icon: ScanSearch,
    status: 'live',
    category: 'career',
    features: [
      'Instant 0–100 ATS score with a category breakdown',
      'Contact, structure, content, and formatting checks',
      'Keyword match against any job description',
      'Import your CV straight from the CV Builder',
    ],
  },
  {
    id: 'job-tracker',
    slug: 'jobs',
    route: '/job-tracker',
    name: 'Job Tracker',
    tagline: 'Track every application from wishlist to offer.',
    icon: ClipboardList,
    status: 'live',
    category: 'career',
    features: [
      'Track status, dates, links, and notes per application',
      'Status counts and a one-click CSV export',
      'A 30-day goal and weekly activity chart',
      'Everything saved locally in your browser',
    ],
  },
  {
    id: 'web-portfolio',
    slug: 'portfolio',
    route: '/portfolio',
    name: 'Portfolio Page',
    tagline: 'Generate a simple, personal portfolio page from your details.',
    icon: Globe,
    status: 'live',
    category: 'career',
    features: [
      'Pull your details straight from the CV Builder',
      'Add a profile picture (auto-cropped and embedded)',
      'Six accent themes plus light and dark modes',
      'Toggle the sections you want to show',
      'Share your page with a single link',
    ],
  },
  {
    id: 'cover-letter',
    slug: 'cover-letter',
    route: '/cover-letter',
    name: 'Cover Letter Builder',
    tagline: 'Write a tailored cover letter with reusable snippets.',
    icon: Mail,
    status: 'live',
    category: 'career',
    features: [
      'Guided structure with a live preview',
      'Reusable tone presets, sample body, and AI-assisted rewrites',
      'Font, accent, and margin controls',
      'Export a signed PDF, print just the letter, copy, or download as text',
      'New letters start with your name and contact details',
    ],
  },
  {
    id: 'interview-prep',
    slug: 'interview-prep',
    route: '/interview-prep',
    name: 'Interview Prep',
    tagline: 'Practice common questions and build STAR answers.',
    icon: MessagesSquare,
    status: 'live',
    category: 'career',
    features: [
      'Question bank across five role packs',
      'A STAR answer builder with live feedback and scoring',
      'Timed practice mode, progress tracking, and per-question notes',
      'Drafts saved automatically as you write',
    ],
  },
  {
    id: 'linkedin-optimizer',
    slug: 'linkedin',
    route: '/linkedin',
    name: 'LinkedIn Optimizer',
    tagline: 'Roast and refine your headline, about, and keywords.',
    icon: BadgeCheck,
    status: 'live',
    category: 'career',
    features: [
      'Score your headline, about, and skills',
      'Top keywords pulled from your own profile text',
      'Start from your CV Builder headline, summary, and skills',
      'AI rewrites for your headline and about section',
      'An AI review panel with optimisation suggestions',
    ],
  },
  {
    id: 'cv-job-matcher',
    slug: 'matcher',
    route: '/job-matcher',
    name: 'CV ↔ Job Matcher',
    tagline: 'See how well you match a role and tailor your CV.',
    icon: Target,
    status: 'live',
    category: 'career',
    features: [
      'Paste any job description and score your CV',
      'Keyword match with matched/missing gap analysis',
      'Save past analyses for reference',
      'Try it with a sample CV without touching yours',
    ],
  },
  {
    id: 'offer-compare',
    slug: 'offer',
    route: '/offer-compare',
    name: 'Offer Comparison',
    tagline: 'Compare job offers across pay, equity, and cost of living.',
    icon: Scale,
    status: 'live',
    category: 'career',
    features: [
      'Base, bonus, sign-on, and equity with vesting and cliff, side by side',
      'After-tax and cost-of-living adjusted comparison',
      'Four-year compensation projection chart',
      'Picks your best offer on a 4-year after-tax, cost-adjusted average',
    ],
  },

  {
    id: 'mock-interview',
    slug: 'mock-interview',
    route: '/mock-interview',
    name: 'Mock Interview Booth',
    tagline: 'Answer out loud, get scored on pace, filler words, and structure.',
    icon: Mic,
    status: 'live',
    category: 'career',
    features: [
      'Timed answers with recording and playback',
      'Live transcript in Chrome and Edge, or type instead',
      'Filler-word count, speaking pace, and STAR check',
      'Practice history and streak',
    ],
  },
  {
    id: 'job-decoder',
    slug: 'job-decoder',
    route: '/job-decoder',
    name: 'Job Ad Decoder',
    tagline: 'Paste a job ad and see what it really says, red flags included.',
    icon: FileSearch,
    status: 'live',
    category: 'career',
    features: [
      'Red and green flags, with what to ask in the interview',
      'Salary, seniority, and years of experience pulled out',
      'Must-haves split from nice-to-haves',
      'See how your CV covers the key skills',
    ],
  },
  {
    id: 'negotiation-sim',
    slug: 'negotiate',
    route: '/negotiate',
    name: 'Negotiation Simulator',
    tagline: 'Rehearse a salary negotiation and see what your choices were worth.',
    icon: Handshake,
    status: 'live',
    category: 'career',
    features: [
      'A realistic recruiter with three negotiating styles',
      'Base, signing bonus, time off, and remote days in play',
      'See your gain and what you left on the table',
      'Tactics you used and missed',
    ],
  },
  {
    id: 'bullet-challenge',
    slug: 'daily',
    route: '/daily',
    name: 'Daily Bullet Challenge',
    tagline: 'One weak CV bullet a day. Rewrite it, get scored, keep your streak.',
    icon: Flame,
    status: 'live',
    category: 'career',
    features: [
      'The same bullet for everyone each day',
      'Instant scoring with a live checklist',
      'Streaks, stats, and a shareable result',
      'Unlimited practice bullets',
    ],
  },

  /* --- Personal brand ---------------------------------------------------- */
  {
    id: 'banner-maker',
    slug: 'banner',
    route: '/banner-maker',
    name: 'Banner Maker',
    tagline: 'Design social and LinkedIn banners right in the browser.',
    icon: Image,
    status: 'live',
    category: 'design',
    features: [
      'Presets for LinkedIn, X, Facebook, YouTube and more',
      'Solid, gradient, or your own image background',
      'Full control of title, subtitle, badge, and colors',
      'Export a PNG at 2× resolution',
    ],
  },
  {
    id: 'email-signature',
    slug: 'email-signature',
    route: '/email-signature',
    name: 'Email Signature Builder',
    tagline: 'Build a polished email signature you can copy anywhere.',
    icon: AtSign,
    status: 'live',
    category: 'design',
    features: [
      'Name, role, and contact fields with accent colour and social links',
      'Three layouts with optional photo',
      'Copy a ready-to-paste signature, its HTML source, or plain text',
      'Download a vCard to save your contact',
    ],
  },

  /* --- Health & life ----------------------------------------------------- */
  {
    id: 'hydration-tracker',
    slug: 'hydrate',
    route: '/hydrate',
    name: 'Hydration Tracker',
    tagline: 'Log water and drinks, then hit your daily hydration goal.',
    icon: Droplets,
    status: 'live',
    category: 'life',
    features: [
      'Quick-log presets for 6 drink types with hydration factors',
      'Daily goal with a ml/L/oz view and a goal calculator',
      'Streaks, freezes, achievements, and weekly insights',
      'Everything saved locally in your browser',
    ],
  },
  {
    id: 'habit-tracker',
    slug: 'habits',
    route: '/habits',
    name: 'Habit Tracker',
    tagline: 'Build streaks for daily habits and few-times-a-week ones.',
    icon: Repeat,
    status: 'live',
    category: 'life',
    features: ['Daily or 1–6×/week targets, with streaks in days or weeks', 'Freeze a day to protect a streak', 'Week view and a 5-week calendar heatmap'],
  },
  {
    id: 'sleep-tracker',
    slug: 'sleep',
    route: '/sleep',
    name: 'Sleep Tracker',
    tagline: 'Log your sleep and spot your best rest patterns.',
    icon: Moon,
    status: 'live',
    category: 'life',
    features: ['Bed and wake times with duration', 'Quality ratings and notes', 'Averages and a last-7-nights chart'],
  },
  {
    id: 'medicine-reminder',
    slug: 'medicine',
    route: '/medicine',
    name: 'Medicine Reminder',
    tagline: 'Check off doses, track refills, and add dose alarms to your calendar.',
    icon: Pill,
    status: 'live',
    category: 'life',
    features: ['Daily dose checklist for several medicines', 'Calendar file with a daily alarm for each dose', 'Optional notifications while the page is open', '7-day adherence strip, low-stock warnings, and one-tap refills'],
  },
  {
    id: 'mood-journal',
    slug: 'mood',
    route: '/mood',
    name: 'Mood & Gratitude Journal',
    tagline: 'A private space to log mood and what you’re grateful for.',
    icon: Smile,
    status: 'live',
    category: 'life',
    features: ['Daily mood rating and tags', 'Gratitude entries', 'Edit any day and see mood trends'],
  },
  {
    id: 'workout-logger',
    slug: 'workout',
    route: '/workout',
    name: 'Workout Logger',
    tagline: 'Record your workouts and watch your progress add up.',
    icon: Dumbbell,
    status: 'live',
    category: 'life',
    features: ['Log sets, reps, and weight', 'Workout templates', 'Last-time and personal-best hints', 'Weekly volume chart'],
  },

  /* --- Productivity ------------------------------------------------------ */
  {
    id: 'focus-timer',
    slug: 'focus',
    route: '/focus',
    name: 'Focus Timer',
    tagline: 'A Pomodoro timer that keeps a record of your deep work.',
    icon: Timer,
    status: 'live',
    category: 'productivity',
    features: ['Keeps time in background tabs and across reloads', 'Plays your Focus Soundscapes mix during focus blocks', 'Session history, streaks, and stats'],
  },
  {
    id: 'kanban-board',
    slug: 'kanban',
    route: '/kanban',
    name: 'Kanban Board',
    tagline: 'A drag-and-drop board to move tasks from to-do to done.',
    icon: Columns3,
    status: 'live',
    category: 'productivity',
    features: ['Custom columns and cards', 'Drag or tap to move and reorder cards', 'Saved locally, included in hub backups'],
  },
  {
    id: 'markdown-notes',
    slug: 'notes',
    route: '/notes',
    name: 'Markdown Notes',
    tagline: 'Write in Markdown with a live preview and export.',
    icon: NotebookPen,
    status: 'live',
    category: 'productivity',
    features: ['Live rendered preview', 'Multiple notes with search', 'Download as Markdown or copy it to the clipboard'],
  },
  {
    id: 'soundscapes',
    slug: 'sounds',
    route: '/sounds',
    name: 'Focus Soundscapes',
    tagline: 'Rain, wind, ocean, and fire, mixed in your browser to help you focus.',
    icon: AudioLines,
    status: 'live',
    category: 'productivity',
    features: [
      'Sounds generated live, no downloads',
      'Presets and your own saved mixes',
      'Sleep and focus timer with a gentle fade',
      'Keeps playing while you use other tools',
    ],
  },

  /* --- Finance ----------------------------------------------------------- */
  {
    id: 'invoice-generator',
    slug: 'invoice',
    route: '/invoice',
    name: 'Invoice Generator',
    tagline: 'Create clean, professional invoices and export a PDF.',
    icon: ReceiptText,
    status: 'live',
    category: 'finance',
    features: [
      'Line items, tax, and running totals',
      'Company logo, status tracking, and payment details',
      'Auto-numbered invoices, kept drafts, and saved sender details',
      'Export a real PDF or print just the invoice',
    ],
  },
  {
    id: 'split-bill',
    slug: 'split',
    route: '/split-bill',
    name: 'Expense Splitter',
    tagline: 'Split a bill or trip fairly and settle up with less math.',
    icon: Wallet,
    status: 'live',
    category: 'finance',
    features: [
      'Add people and shared expenses',
      'Split evenly, by percentage, exact amounts, or shares',
      'Per-person inputs with split validation',
      'Minimised settle-up transfers, exact to the cent',
    ],
  },

  {
    id: 'career-timeline',
    slug: 'timeline',
    route: '/timeline',
    name: 'Career Timeline',
    tagline: 'Turn your career history into a timeline poster worth sharing.',
    icon: GitCommitHorizontal,
    status: 'live',
    category: 'design',
    features: [
      'Import your history from the CV Builder',
      'LinkedIn post, landscape, and portrait sizes',
      'Four themes',
      'Export PNG or SVG',
    ],
  },
  {
    id: 'seo-preview',
    slug: 'seo',
    route: '/seo-preview',
    name: 'SEO & Link Preview',
    tagline: 'Craft titles and descriptions and preview how links look.',
    icon: Search,
    status: 'live',
    category: 'design',
    features: [
      'Meta title and description length checks',
      'Google and social card previews',
      'Upload a social share image and favicon to preview them',
      'Copy-ready Open Graph and X tags, including your share image',
    ],
  },
]

export const LIVE_TOOLS = TOOLS.filter((tool) => tool.status === 'live')
export const SOON_TOOLS = TOOLS.filter((tool) => tool.status === 'soon')

const normalizeRoute = (route: string): string =>
  route.replace(/^#/, '').replace(/^\/+|\/+$/g, '').toLowerCase()

export const TOOL_BY_ID: Map<ToolId, ToolDefinition> = new Map(TOOLS.map((tool) => [tool.id, tool]))
export const TOOL_BY_SLUG: Map<string, ToolDefinition> = new Map(TOOLS.map((tool) => [tool.slug, tool]))
export const TOOL_BY_ROUTE: Map<string, ToolDefinition> = new Map(
  TOOLS.filter((tool) => tool.route).map((tool) => [normalizeRoute(tool.route), tool]),
)

export interface CategoryGroup {
  category: CategoryMeta
  tools: ToolDefinition[]
}

/** Tools bucketed by category, in `CATEGORIES` order; empty categories are dropped. */
export function toolsByCategory(tools: ToolDefinition[] = TOOLS): CategoryGroup[] {
  return CATEGORIES.map((category) => ({
    category,
    tools: tools.filter((tool) => tool.category === category.id),
  })).filter((group) => group.tools.length > 0)
}

/**
 * Plain-language search terms, mapped by tool slug. Lets people find a tool by
 * what they want to do ("resume", "split a bill", "site icon") rather than by
 * its exact name. Kept separate from `TOOLS` so the definitions stay lean.
 */
export const TOOL_ALIASES: Record<string, string[]> = {
  cv: ['resume', 'cv', 'curriculum vitae', 'resume builder', 'cv builder'],
  ats: ['ats', 'resume scan', 'cv scan', 'applicant tracking', 'resume checker', 'ats score'],
  jobs: ['applications', 'application tracker', 'job search', 'career tracker'],
  portfolio: ['portfolio', 'personal site', 'website', 'portfolio website'],
  'cover-letter': ['cover letter', 'application letter', 'letter'],
  'interview-prep': ['interview', 'interview questions', 'star method', 'interview answers'],
  'mock-interview': ['mock interview', 'practice interview', 'interview practice', 'record my answer', 'filler words', 'speaking'],
  'job-decoder': ['job ad', 'job posting', 'job listing', 'red flags', 'decode job', 'job description'],
  negotiate: ['negotiate', 'salary negotiation', 'negotiation practice', 'counter offer', 'ask for more money'],
  daily: ['daily challenge', 'cv bullet', 'resume bullet', 'rewrite', 'game', 'puzzle'],
  linkedin: ['linkedin', 'profile', 'headline', 'linkedin profile'],
  matcher: ['job match', 'match cv', 'tailor resume', 'job description'],
  offer: ['salary', 'job offer', 'compensation', 'offer comparison'],
  banner: ['banner', 'linkedin banner', 'cover image', 'header image'],
  timeline: ['timeline', 'career timeline', 'career history', 'poster', 'infographic'],
  'email-signature': ['signature', 'email signature', 'sign off', 'vcard'],
  seo: ['seo', 'meta tags', 'link preview', 'open graph', 'social preview'],
  hydrate: ['water', 'drink', 'hydration', 'water intake'],
  habits: ['habit', 'streak', 'routine'],
  sleep: ['sleep', 'bedtime', 'rest'],
  mood: ['mood', 'journal', 'gratitude', 'diary'],
  workout: ['workout', 'exercise', 'gym', 'fitness'],
  medicine: ['medicine', 'medication', 'pills', 'reminder'],
  focus: ['focus', 'pomodoro', 'timer', 'productivity'],
  sounds: ['ambient', 'white noise', 'rain sounds', 'background noise', 'focus music', 'soundscape', 'brown noise'],
  kanban: ['kanban', 'tasks', 'board', 'project management', 'todo'],
  notes: ['notes', 'markdown', 'notepad', 'note taking'],
  invoice: ['invoice', 'billing', 'receipt', 'bill client'],
  split: ['split bill', 'expense split', 'share cost', 'settle up', 'trip expenses'],
}

const aliasText = (tool: ToolDefinition): string => (TOOL_ALIASES[tool.slug] ?? []).join(' ')

/**
 * Relevance score for a tool against a lower-cased query. Field order encodes
 * priority: a name hit always outranks an alias/feature match.
 */
function scoreTool(tool: ToolDefinition, q: string): number {
  const name = tool.name.toLowerCase()
  if (name.startsWith(q)) return 100
  if (name.includes(q)) return 80
  if (aliasText(tool).includes(q)) return 70
  if (tool.slug.toLowerCase().includes(q)) return 60
  if ((CATEGORY_BY_ID.get(tool.category)?.label ?? '').toLowerCase().includes(q)) return 50
  if (tool.tagline.toLowerCase().includes(q)) return 40
  if ((tool.features?.join(' ') ?? '').toLowerCase().includes(q)) return 30
  return 0
}

/**
 * Ranked, case-insensitive tool search across name, intent aliases, slug,
 * category label, tagline, and features. Results are ordered by relevance
 * (ties keep registry order). An empty query returns no results.
 */
const STOPWORDS = new Set([
  'a', 'an', 'the', 'my', 'your', 'our', 'for', 'to', 'of', 'in', 'on', 'with',
  'and', 'make', 'build', 'create', 'need', 'want', 'help', 'me',
])

/** All query words present somewhere in the tool's searchable text. */
function tokenScore(tool: ToolDefinition, words: string[]): number {
  if (words.length === 0) return 0
  const haystack = `${tool.name} ${aliasText(tool)} ${tool.slug} ${tool.tagline} ${
    tool.features?.join(' ') ?? ''
  }`.toLowerCase()
  return words.every((word) => haystack.includes(word)) ? 20 : 0
}

export function searchTools(query: string, tools: ToolDefinition[] = TOOLS): ToolDefinition[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const words = q.split(/\s+/).filter((word) => word.length > 1 && !STOPWORDS.has(word))
  return tools
    .map((tool, index) => ({ tool, index, score: scoreTool(tool, q) || tokenScore(tool, words) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.tool)
}

/**
 * Tools most closely related to `tool`: curated cross-category pairings first,
 * then the rest of the same category. Used by the "related tools" footer.
 */
const RELATED: Record<string, string[]> = {
  cv: ['ats', 'daily', 'cover-letter', 'matcher'],
  ats: ['cv', 'job-decoder', 'matcher'],
  'cover-letter': ['cv', 'job-decoder', 'interview-prep'],
  'interview-prep': ['mock-interview', 'job-decoder', 'cover-letter'],
  'mock-interview': ['interview-prep', 'job-decoder', 'negotiate'],
  'job-decoder': ['matcher', 'cover-letter', 'mock-interview'],
  negotiate: ['offer', 'jobs', 'mock-interview'],
  daily: ['cv', 'ats', 'linkedin'],
  linkedin: ['banner', 'timeline', 'portfolio'],
  matcher: ['job-decoder', 'ats', 'cv'],
  jobs: ['job-decoder', 'interview-prep', 'offer'],
  portfolio: ['timeline', 'banner', 'linkedin'],
  offer: ['negotiate', 'jobs', 'matcher'],
  banner: ['timeline', 'linkedin', 'portfolio'],
  timeline: ['linkedin', 'banner', 'portfolio'],
  'email-signature': ['linkedin', 'portfolio', 'banner'],
  seo: ['portfolio', 'banner', 'linkedin'],
  split: ['invoice', 'offer'],
  invoice: ['split', 'offer'],
  hydrate: ['habits', 'sleep', 'workout'],
  habits: ['hydrate', 'focus', 'sleep'],
  sleep: ['mood', 'sounds', 'habits'],
  mood: ['sleep', 'habits', 'notes'],
  workout: ['hydrate', 'habits', 'sleep'],
  medicine: ['hydrate', 'habits', 'sleep'],
  focus: ['sounds', 'kanban', 'habits'],
  sounds: ['focus', 'kanban', 'notes'],
  kanban: ['focus', 'notes', 'sounds'],
  notes: ['kanban', 'focus', 'sounds'],
}

export function relatedTools(tool: ToolDefinition, limit = 3): ToolDefinition[] {
  const picked: ToolDefinition[] = []
  const seen = new Set<string>([tool.id])
  const add = (candidate?: ToolDefinition) => {
    if (candidate && !seen.has(candidate.id) && picked.length < limit) {
      seen.add(candidate.id)
      picked.push(candidate)
    }
  }
  for (const slug of RELATED[tool.slug] ?? []) add(TOOL_BY_SLUG.get(slug))
  for (const candidate of LIVE_TOOLS) {
    if (candidate.category === tool.category) add(candidate)
  }
  for (const candidate of LIVE_TOOLS) add(candidate)
  return picked
}
