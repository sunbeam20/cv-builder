import { Component, type ReactNode } from 'react'
import { ArrowLeft, RotateCw, TriangleAlert, WifiOff } from 'lucide-react'
import { isChunkLoadError } from '../lib/chunkRecovery'
import { goHome } from './navigation'

interface Props {
  /** What failed, in words: a tool's name, "the portfolio", or the brand. */
  name: string
  children: ReactNode
}

interface State {
  error: unknown
}

/**
 * Keeps one view's failure from blanking the whole app. Without it, a tool whose
 * code can't be downloaded (connection drop, or a page opened before the latest
 * deploy) unmounts everything and the page stays white until a manual reload.
 * Give it a `key` per view so moving to another view starts fresh.
 */
export class ViewErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: unknown): State {
    return { error }
  }

  render() {
    if (this.state.error == null) return this.props.children
    return <ViewError name={this.props.name} notLoaded={isChunkLoadError(this.state.error)} />
  }
}

function ViewError({ name, notLoaded }: { name: string; notLoaded: boolean }) {
  const Icon = notLoaded ? WifiOff : TriangleAlert
  return (
    <div
      role="alert"
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 dark:bg-slate-800 px-6 text-center"
    >
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400">
        <Icon size={26} />
      </span>
      <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
        {notLoaded ? `Couldn't load ${name}` : `${name} ran into a problem`}
      </h1>
      <p className="max-w-md text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        {notLoaded
          ? 'Check your connection and reload. If a new version was just published, reloading picks it up.'
          : 'Reloading usually fixes it.'}{' '}
        Your saved work is safe in this browser.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
        >
          <RotateCw size={15} />
          Reload
        </button>
        <button
          type="button"
          onClick={() => goHome()}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 transition hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ArrowLeft size={15} />
          Back to all tools
        </button>
      </div>
    </div>
  )
}
