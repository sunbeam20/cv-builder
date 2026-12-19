import { readDailyProgress } from '../daily/store'
import { analyzeResume } from '../lib/completeness'
import { readMockInterviewSummary } from '../mockinterview/model'
import { readNegotiationSummary } from '../negotiate/summary'
import type { Application, Resume } from '../types'

/** One line of "Welcome back": a number from the visitor's own saved work. */
export interface ProgressItem {
  id: string
  /** The tool to open when it's clicked. */
  slug: string
  value: string
  label: string
}

export interface ProgressSources {
  /** A bridged key (CV Builder, Job Tracker), read from this browser's copy. */
  readBridged: (key: string) => string | null
  read: (key: string) => string | null
}

/** The `state` of a zustand-persisted value, or null if it's missing or damaged. */
function persistedState<T>(raw: string | null): Partial<T> | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as { state?: Partial<T> }
    return parsed && typeof parsed.state === 'object' && parsed.state ? parsed.state : null
  } catch {
    return null
  }
}

function cvProgress(sources: ProgressSources): ProgressItem | null {
  const resume = persistedState<{ resume: Resume }>(sources.readBridged('cv-builder-v1'))?.resume
  if (!resume?.profile) return null
  const started =
    Boolean(resume.profile.fullName?.trim()) || (resume.experience?.length ?? 0) > 0 || (resume.education?.length ?? 0) > 0
  if (!started) return null
  const { score } = analyzeResume(resume)
  return { id: 'cv', slug: 'cv', value: `${score}%`, label: 'CV complete' }
}

function jobsProgress(sources: ProgressSources): ProgressItem | null {
  const applications = persistedState<{ applications: Application[] }>(sources.readBridged('job-tracker-v1'))?.applications
  if (!Array.isArray(applications) || applications.length === 0) return null
  const interviewing = applications.filter((application) => application.status === 'interview').length
  return {
    id: 'jobs',
    slug: 'jobs',
    value: String(applications.length),
    label: interviewing > 0 ? `applications · ${interviewing} interviewing` : applications.length === 1 ? 'application tracked' : 'applications tracked',
  }
}

function dailyProgress(sources: ProgressSources): ProgressItem | null {
  const progress = readDailyProgress({ getItem: sources.read })
  if (!progress || progress.streak === 0) return null
  return {
    id: 'daily',
    slug: 'daily',
    value: String(progress.streak),
    label: progress.playedToday ? 'day bullet streak' : 'day streak · play today to keep it',
  }
}

function negotiationProgress(sources: ProgressSources): ProgressItem | null {
  const summary = readNegotiationSummary({ getItem: sources.read })
  if (!summary || summary.games === 0) return null
  if (summary.bestGainPct === null) {
    return { id: 'negotiate', slug: 'negotiate', value: String(summary.games), label: summary.games === 1 ? 'negotiation practised' : 'negotiations practised' }
  }
  return { id: 'negotiate', slug: 'negotiate', value: `+${Math.round(summary.bestGainPct)}%`, label: 'best negotiation' }
}

function interviewProgress(sources: ProgressSources): ProgressItem | null {
  const summary = readMockInterviewSummary({ getItem: sources.read })
  if (!summary || summary.attempts === 0) return null
  return { id: 'mock-interview', slug: 'mock-interview', value: String(summary.bestScore), label: 'best interview answer' }
}

/** Extra readers registered by tools that keep their own progress (streaks, best scores). */
export type ProgressReader = (sources: ProgressSources) => ProgressItem | null

const READERS: ProgressReader[] = [cvProgress, jobsProgress, dailyProgress, interviewProgress, negotiationProgress]

/** Every progress line the visitor has data for; empty for a first visit. A damaged value is skipped, never fatal. */
export function collectProgress(sources: ProgressSources, readers: ProgressReader[] = READERS): ProgressItem[] {
  const items: ProgressItem[] = []
  for (const reader of readers) {
    try {
      const item = reader(sources)
      if (item) items.push(item)
    } catch {
      // One tool's odd data shouldn't hide the rest.
    }
  }
  return items
}
