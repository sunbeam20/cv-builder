import type { ProgressItem } from './progress'
import { openTool } from './navigation'
import { TOOL_BY_SLUG } from './tools'

/** "Welcome back": a returning visitor's numbers, each one a way back into its tool. */
export function WelcomeBack({ items }: { items: ProgressItem[] }) {
  if (items.length === 0) return null
  return (
    <div>
      <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">Welcome back</h2>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Here's where you left off.</p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {items.map((item) => {
          const tool = TOOL_BY_SLUG.get(item.slug)
          const Icon = tool?.icon
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => openTool(item.slug)}
              className="flex min-w-0 flex-col items-start rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-left transition hover:border-indigo-200 dark:hover:border-indigo-800 hover:shadow-sm"
            >
              <span className="text-xl font-bold text-slate-900 dark:text-slate-50">{item.value}</span>
              <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{item.label}</span>
              {tool && Icon ? (
                <span className="mt-2 inline-flex max-w-full items-center gap-1 truncate text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  <Icon size={12} className="shrink-0" />
                  {tool.name}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}
