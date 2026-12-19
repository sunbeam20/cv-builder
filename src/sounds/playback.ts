import { useMemo, useSyncExternalStore } from 'react'
import { soundscapeEngine, type EngineSnapshot } from './engine'
import { useSoundscapeStore } from './store'

/** Live engine state (playing, timer, title) for any component. */
export function useSoundscapeEngine(): EngineSnapshot {
  return useSyncExternalStore(soundscapeEngine.subscribe, soundscapeEngine.getSnapshot, soundscapeEngine.getSnapshot)
}

export interface SoundscapePlayback {
  playing: boolean
  /** False when the browser cannot play generated audio. */
  supported: boolean
  /** Current mix title, e.g. "Rain · Brown noise". */
  title: string
  /** Wall-clock ms when the sleep timer stops playback, if one is running. */
  endsAt: number | null
  pause: () => void
  /** Continue playing; falls back to the saved mix if nothing has played yet. */
  resume: () => void
  stop: () => void
}

/** Start playback from the persisted mix, volume and timer choice. */
export const playSavedMix = (): boolean => {
  const { mix, master, timerMinutes } = useSoundscapeStore.getState()
  return soundscapeEngine.play(mix, { master, timerMinutes })
}

/**
 * Transport controls for a hub-wide mini player. Works from any view; the
 * engine keeps playing when the Soundscapes page is closed.
 */
export function useSoundscapePlayback(): SoundscapePlayback {
  const snapshot = useSoundscapeEngine()
  return useMemo(
    () => ({
      playing: snapshot.playing,
      supported: snapshot.supported,
      title: snapshot.title,
      endsAt: snapshot.endsAt,
      pause: () => soundscapeEngine.pause(),
      resume: () => {
        if (soundscapeEngine.hasMix()) soundscapeEngine.resume()
        else playSavedMix()
      },
      stop: () => soundscapeEngine.stop(),
    }),
    [snapshot],
  )
}
