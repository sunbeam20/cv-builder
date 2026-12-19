import { Handshake, Mic, Search, Sparkles } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export type JourneyId = 'job-hunt' | 'interview' | 'offer' | 'profile'

export interface JourneyStep {
  /** Tool slug, as in `tools.ts`. */
  slug: string
  /** What the visitor gets done in that tool, in their words. */
  action: string
}

export interface Journey {
  id: JourneyId
  /** Answers "What brings you here?". */
  label: string
  icon: LucideIcon
  steps: JourneyStep[]
}

/** Guided paths through the tools, one per reason people arrive. */
export const JOURNEYS: Journey[] = [
  {
    id: 'job-hunt',
    label: 'Looking for a job',
    icon: Search,
    steps: [
      { slug: 'cv', action: 'Build a CV that reads well to people and to software' },
      { slug: 'ats', action: 'Scan it the way applicant tracking systems do' },
      { slug: 'job-decoder', action: 'Decode a job ad before you apply' },
      { slug: 'jobs', action: 'Track every application in one place' },
    ],
  },
  {
    id: 'interview',
    label: 'Preparing for an interview',
    icon: Mic,
    steps: [
      { slug: 'job-decoder', action: 'Work out what the role really asks for' },
      { slug: 'interview-prep', action: 'Prepare STAR answers to likely questions' },
      { slug: 'mock-interview', action: 'Say them out loud and get scored' },
    ],
  },
  {
    id: 'offer',
    label: 'Weighing an offer',
    icon: Handshake,
    steps: [
      { slug: 'offer', action: 'Compare offers on what you actually take home' },
      { slug: 'negotiate', action: 'Rehearse the negotiation before the real call' },
      { slug: 'jobs', action: 'Record the outcome in your tracker' },
    ],
  },
  {
    id: 'profile',
    label: 'Polishing my profile',
    icon: Sparkles,
    steps: [
      { slug: 'linkedin', action: 'Sharpen your LinkedIn headline and About section' },
      { slug: 'banner', action: 'Design a banner that says what you do' },
      { slug: 'timeline', action: 'Turn your career into a shareable poster' },
      { slug: 'portfolio', action: 'Publish a one-page portfolio' },
    ],
  },
]

export const JOURNEY_BY_ID: Map<JourneyId, Journey> = new Map(JOURNEYS.map((journey) => [journey.id, journey]))

export interface JourneyProgress {
  /** Per step: has the visitor opened that tool? */
  done: boolean[]
  doneCount: number
  /** The first step not done yet; null once every step is done. */
  nextIndex: number | null
}

export function journeyProgress(journey: Journey, visited: readonly string[]): JourneyProgress {
  const seen = new Set(visited)
  const done = journey.steps.map((step) => seen.has(step.slug))
  const firstOpen = done.indexOf(false)
  return { done, doneCount: done.filter(Boolean).length, nextIndex: firstOpen === -1 ? null : firstOpen }
}

/** Where a tool sits in a journey, and the step after it; null if the tool isn't in it. */
export function stepOf(journey: Journey, slug: string): { index: number; next: JourneyStep | null } | null {
  const index = journey.steps.findIndex((step) => step.slug === slug)
  if (index === -1) return null
  return { index, next: journey.steps[index + 1] ?? null }
}
