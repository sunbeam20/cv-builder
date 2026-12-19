import { ArrowRight, Check, X } from 'lucide-react'
import { useHubStore } from './hubStore'
import { JOURNEYS, JOURNEY_BY_ID, journeyProgress } from './journeys'
import { openTool } from './navigation'
import { TOOL_BY_SLUG } from './tools'

const CHIP =
  'inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition'
const CHIP_IDLE =
  'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-200 dark:hover:border-indigo-800 hover:bg-indigo-50 dark:hover:bg-indigo-950'
const CHIP_ON = 'border-indigo-600 bg-indigo-600 text-white'

/**
 * "What brings you here?": one tap turns the catalogue into a short plan of the
 * tools that matter for that goal, ticked off as the visitor opens each one.
 */
export function JourneyPicker() {
  const journeyId = useHubStore((state) => state.journey)
  const visited = useHubStore((state) => state.visited)
  const setJourney = useHubStore((state) => state.setJourney)
  const journey = journeyId ? JOURNEY_BY_ID.get(journeyId) ?? null : null
  const progress = journey ? journeyProgress(journey, visited) : null

  return (
    <section aria-labelledby="journey-heading" className="mx-auto max-w-6xl px-4 pb-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm sm:p-6">
        <h2 id="journey-heading" className="text-base font-bold text-slate-900 dark:text-slate-50">
          What brings you here?
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Pick one and get a short plan of the tools that help, in the order that works.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {JOURNEYS.map(({ id, label, icon: Icon }) => {
            const active = id === journeyId
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setJourney(active ? null : id)}
                className={`${CHIP} ${active ? CHIP_ON : CHIP_IDLE}`}
              >
                <Icon size={14} />
                {label}
              </button>
            )
          })}
        </div>

        {journey && progress ? (
          <div className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Your plan · {progress.doneCount} of {journey.steps.length} done
              </p>
              <button
                type="button"
                onClick={() => setJourney(null)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <X size={12} />
                Clear plan
              </button>
            </div>
            <div
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
              role="progressbar"
              aria-label="Plan progress"
              aria-valuemin={0}
              aria-valuemax={journey.steps.length}
              aria-valuenow={progress.doneCount}
            >
              <div
                className="h-full rounded-full bg-indigo-500 transition-all"
                style={{ width: `${(progress.doneCount / journey.steps.length) * 100}%` }}
              />
            </div>

            <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {journey.steps.map((step, index) => {
                const tool = TOOL_BY_SLUG.get(step.slug)
                if (!tool) return null
                const Icon = tool.icon
                const done = progress.done[index]
                const isNext = progress.nextIndex === index
                return (
                  <li
                    key={step.slug}
                    className={`flex min-w-0 flex-col rounded-xl border p-4 ${
                      isNext
                        ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/60 dark:bg-indigo-950/60'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          done
                            ? 'bg-emerald-500 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {done ? <Check size={13} aria-label="Done" /> : index + 1}
                      </span>
                      <Icon size={15} className="shrink-0 text-indigo-500" />
                      <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">{tool.name}</span>
                    </div>
                    <p className="mt-2 flex-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{step.action}</p>
                    <button
                      type="button"
                      onClick={() => openTool(tool.slug)}
                      className={`mt-3 inline-flex w-fit items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        isNext
                          ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                          : 'text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950'
                      }`}
                    >
                      {done ? 'Open again' : isNext ? 'Start here' : 'Open'}
                      <ArrowRight size={13} />
                    </button>
                  </li>
                )
              })}
            </ol>
            {progress.nextIndex === null ? (
              <p className="mt-3 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                Every step done. Nice work. Pick another goal whenever you're ready.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  )
}
