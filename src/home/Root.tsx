import { Suspense, lazy, useEffect, useState } from 'react'
import { HomePage } from './HomePage'
import { ComingSoon } from './ComingSoon'
import { useView } from './useView'
import { TOOL_VIEWS } from './toolViews'
import { RelatedTools } from './RelatedTools'
import { JourneyBar } from './JourneyBar'
import { useHubStore } from './hubStore'
import type { View } from './routes'
import { Toaster } from '../components/ui/Toaster'
import { ViewErrorBoundary } from './ViewErrorBoundary'
import { BRAND } from './config'

const PortfolioViewer = lazy(() => import('../portfolio/PortfolioViewer'))
// Shares the Soundscapes chunk, so it only loads once that tool has been opened.
const SoundMiniPlayer = lazy(() => import('./SoundMiniPlayer'))
// AI settings open from any tool's "Improve" button, so the dialog lives here, not in one tool.
const AiSettingsModal = lazy(() =>
  import('../components/ui/AiSettingsModal').then((module) => ({ default: module.AiSettingsModal })),
)
const AI_TOOL_IDS = new Set(['cv-builder', 'cover-letter', 'linkedin-optimizer'])

function Loading({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-800">
      <div className="flex flex-col items-center gap-3">
        <span className="h-7 w-7 animate-spin rounded-full border-2 border-slate-300 dark:border-slate-600 border-t-indigo-600" />
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Loading {label}…</p>
      </div>
    </div>
  )
}

function ActiveView({ view }: { view: View }) {
  if (view.kind === 'home') return <HomePage />

  if (view.kind === 'portfolio') {
    return (
      <Suspense fallback={<Loading label="portfolio" />}>
        <PortfolioViewer payload={view.payload} />
      </Suspense>
    )
  }

  const ToolView = TOOL_VIEWS[view.tool.id]
  if (!ToolView) return <ComingSoon tool={view.tool} />

  return (
    <>
      <Suspense fallback={<Loading label={view.tool.name} />}>
        <ToolView />
      </Suspense>
      <RelatedTools tool={view.tool} />
      {AI_TOOL_IDS.has(view.tool.id) ? (
        <Suspense fallback={null}>
          <AiSettingsModal />
        </Suspense>
      ) : null}
    </>
  )
}

/** One identity per view, so its error boundary resets on navigation. */
const viewKey = (view: View): string => (view.kind === 'app' ? view.tool.id : view.kind)

const viewName = (view: View): string =>
  view.kind === 'app' ? view.tool.name : view.kind === 'portfolio' ? 'the portfolio' : BRAND

export function Root() {
  const view = useView()
  const visitedSlug = view.kind === 'app' ? view.tool.slug : null

  const key = viewKey(view)

  // Start each tool at the top, including when going straight from one tool to the next.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [key])

  // Count a tool as opened however the visitor got there (link, subdomain, menu).
  useEffect(() => {
    if (visitedSlug) useHubStore.getState().recordVisit(visitedSlug)
  }, [visitedSlug])

  // Sound can only be playing once Focus Soundscapes has been opened this session.
  const [soundsOpened, setSoundsOpened] = useState(false)
  if (!soundsOpened && visitedSlug === 'sounds') setSoundsOpened(true)

  return (
    <>
      <ViewErrorBoundary key={key} name={viewName(view)}>
        <ActiveView view={view} />
      </ViewErrorBoundary>
      <div className="no-print pointer-events-none fixed inset-x-3 bottom-3 z-50 flex flex-col gap-2 sm:inset-x-auto sm:left-4 sm:w-[26rem]">
        {soundsOpened && visitedSlug !== 'sounds' ? (
          <Suspense fallback={null}>
            <SoundMiniPlayer />
          </Suspense>
        ) : null}
        {view.kind === 'app' ? <JourneyBar tool={view.tool} /> : null}
      </div>
      <Toaster />
    </>
  )
}
