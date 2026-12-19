import { lazy } from 'react'
import type { ComponentType, LazyExoticComponent } from 'react'
import type { ToolId } from './tools'

/**
 * Single extension point for adding tools: register the tool in `tools.ts` and
 * point its id at a lazily-loaded view here. Tools without a view render
 * `<ComingSoon />` from `Root`.
 */
export const TOOL_VIEWS: Record<ToolId, LazyExoticComponent<ComponentType>> = {
  'cv-builder': lazy(() => import('../App')),
  'ats-scanner': lazy(() => import('../ats/AtsApp')),
  'banner-maker': lazy(() => import('../banner/BannerApp')),
  'web-portfolio': lazy(() => import('../portfolio/PortfolioApp')),
  'hydration-tracker': lazy(() => import('../hydration/HydrationApp')),
  'job-tracker': lazy(() => import('../jobs/JobTrackerApp')),
  'cover-letter': lazy(() => import('../cover/CoverLetterApp')),
  'interview-prep': lazy(() => import('../interview/InterviewApp')),
  'linkedin-optimizer': lazy(() => import('../linkedin/LinkedinOptimizerApp')),
  'cv-job-matcher': lazy(() => import('../cvjob/CvJobMatcherApp')),
  'offer-compare': lazy(() => import('../offer/OfferCompareApp')),
  'email-signature': lazy(() => import('../signature/SignatureApp')),
  'seo-preview': lazy(() => import('../seo/SeoPreviewApp')),
  'split-bill': lazy(() => import('../split/SplitApp')),
  'invoice-generator': lazy(() => import('../invoice/InvoiceApp')),
  'habit-tracker': lazy(() => import('../habits/HabitApp')),
  'sleep-tracker': lazy(() => import('../sleep/SleepApp')),
  'mood-journal': lazy(() => import('../mood/MoodApp')),
  'workout-logger': lazy(() => import('../workout/WorkoutApp')),
  'medicine-reminder': lazy(() => import('../medicine/MedicineApp')),
  'focus-timer': lazy(() => import('../focus/FocusApp')),
  'kanban-board': lazy(() => import('../kanban/KanbanApp')),
  'markdown-notes': lazy(() => import('../notes/NotesApp')),
  'mock-interview': lazy(() => import('../mockinterview/MockInterviewApp')),
  'job-decoder': lazy(() => import('../jobdecoder/JobDecoderApp')),
  'bullet-challenge': lazy(() => import('../daily/DailyBulletApp')),
  'negotiation-sim': lazy(() => import('../negotiate/NegotiationApp')),
  'career-timeline': lazy(() => import('../timeline/TimelineApp')),
  soundscapes: lazy(() => import('../sounds/SoundscapesApp')),
}