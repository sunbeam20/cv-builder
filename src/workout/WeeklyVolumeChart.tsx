import { formatShortDate, type WeekVolume } from './model'

const compact = (volume: number): string =>
  volume >= 10_000 ? `${Math.round(volume / 1000)}k` : volume >= 1000 ? `${(volume / 1000).toFixed(1)}k` : String(volume)

const describe = (week: WeekVolume): string =>
  `Week of ${formatShortDate(week.start)}: ${week.volume.toLocaleString()} kg over ${week.workouts} workout${
    week.workouts === 1 ? '' : 's'
  }`

/** One bar per week (Monday start), oldest to newest; values shown for the latest and peak weeks only. */
export function WeeklyVolumeChart({ weeks }: { weeks: WeekVolume[] }) {
  const max = Math.max(1, ...weeks.map((week) => week.volume))
  const peak = weeks.reduce((best, week) => (week.volume > best.volume ? week : best), weeks[0]!)
  const latest = weeks.at(-1)!

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
      <h2 className="mb-3 text-xs font-medium text-slate-400 dark:text-slate-500">
        Weekly volume (kg) · last {weeks.length} weeks
      </h2>
      <div className="flex items-end gap-1.5 border-b border-slate-200 dark:border-slate-700" style={{ height: 110 }} aria-hidden="true">
        {weeks.map((week) => {
          const labelled = week.volume > 0 && (week === latest || week === peak)
          return (
            <div key={week.start} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={describe(week)}>
              <span className="text-[10px] tabular-nums text-slate-500 dark:text-slate-400">{labelled ? compact(week.volume) : ''}</span>
              <div
                className={`w-full max-w-10 rounded-t ${week === latest ? 'bg-indigo-600 dark:bg-indigo-400' : 'bg-indigo-400 dark:bg-indigo-500'}`}
                style={{ height: week.volume > 0 ? Math.max(3, Math.round((week.volume / max) * 80)) : 0 }}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-1 flex gap-1.5" aria-hidden="true">
        {weeks.map((week, index) => (
          <span key={week.start} className="flex-1 text-center text-[10px] text-slate-400 dark:text-slate-500">
            {(weeks.length - 1 - index) % 2 === 0 ? formatShortDate(week.start) : ''}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Weekly training volume</caption>
        <thead>
          <tr>
            <th scope="col">Week of</th>
            <th scope="col">Volume (kg)</th>
            <th scope="col">Workouts</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week.start}>
              <td>{formatShortDate(week.start)}</td>
              <td>{week.volume.toLocaleString()}</td>
              <td>{week.workouts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
