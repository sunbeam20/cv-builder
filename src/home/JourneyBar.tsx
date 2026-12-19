import { useState } from 'react'
import { ArrowRight, X } from 'lucide-react'
import { useHubStore } from './hubStore'
import { JOURNEY_BY_ID, stepOf } from './journeys'
import { goHome, openTool } from './navigation'
import { TOOL_BY_SLUG, type ToolDefinition } from './tools'

/**
 * Inside a tool on the visitor's guided path: a small bar saying where they are
 * and taking them to the next step, so one tool leads into the next. Root
 * places it in the bottom-left dock.
 */
export function JourneyBar({ tool }: { tool: ToolDefinition }) {
  const journeyId = useHubStore((state) => state.journey)
  const [hidden, setHidden] = useState(false)
  const journey = journeyId ? JOURNEY_BY_ID.get(journeyId) : undefined
  const position = journey ? stepOf(journey, tool.slug) : null
  if (!journey || !position || hidden) return null

  const next = position.next ? TOOL_BY_SLUG.get(position.next.slug) : undefined

  return (
    <aside
      aria-label="Your plan"
      className="pointer-events-auto flex items-center gap-3 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white/95 dark:bg-slate-900/95 px-3 py-2 shadow-lg backdrop-blur"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {journey.label} · step {position.index + 1} of {journey.steps.length}
        </p>
        {next ? (
          <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">Next: {next.name}</p>
        ) : (
          <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">Last step. Nice work!</p>
        )}
      </div>
      {next ? (
        <button
          type="button"
          onClick={() => openTool(next.slug)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
        >
          Go
          <ArrowRight size={13} />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => goHome()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
        >
          See your plan
        </button>
      )}
      <button
        type="button"
        aria-label="Hide plan bar"
        onClick={() => setHidden(true)}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-300"
      >
        <X size={14} />
      </button>
    </aside>
  )
}
