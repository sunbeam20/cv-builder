import { AudioLines, Pause, Play, X } from 'lucide-react'
import { soundscapeEngine } from '../sounds/engine'
import { useSoundscapePlayback } from '../sounds/playback'
import { openTool } from './navigation'

/**
 * Focus Soundscapes keeps playing after you leave it; this pill lets you pause,
 * resume or stop it from any other tool or the homepage.
 */
export function SoundMiniPlayer() {
  const { playing, supported, title, pause, resume, stop } = useSoundscapePlayback()
  // Only once something has played: visiting Soundscapes alone shouldn't leave a player behind.
  if (!supported || !soundscapeEngine.hasStarted()) return null

  return (
    <div
      role="region"
      aria-label="Soundscape player"
      className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-2 py-1.5 shadow-lg backdrop-blur"
    >
      <button
        type="button"
        onClick={() => openTool('sounds')}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
        title="Open Focus Soundscapes"
      >
        <AudioLines size={15} className={`shrink-0 text-indigo-500 ${playing ? 'animate-pulse' : ''}`} />
        <span className="min-w-0">
          <span className="block truncate text-xs font-semibold text-slate-800 dark:text-slate-100">{title || 'Focus Soundscapes'}</span>
          <span className="block text-[10px] text-slate-400 dark:text-slate-500">{playing ? 'Playing' : 'Paused'}</span>
        </span>
      </button>
      <button
        type="button"
        aria-label={playing ? 'Pause sound' : 'Play sound'}
        onClick={playing ? pause : resume}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
      >
        {playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
      <button
        type="button"
        aria-label="Stop sound"
        onClick={stop}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-300"
      >
        <X size={14} />
      </button>
    </div>
  )
}

export default SoundMiniPlayer
