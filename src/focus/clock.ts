/**
 * Drives the Focus Timer outside React. The countdown lives in the persisted
 * store as an end time, so this module only has to wake up on each second
 * boundary (and when the tab becomes visible again) to finish phases, chime,
 * and pair the Focus Soundscapes mix with focus blocks. Once connected it
 * keeps running while the person uses other tools in the hub.
 */
import { useSyncExternalStore } from 'react'
import { soundscapeEngine } from '../sounds/engine'
import { playSavedMix } from '../sounds/playback'
import { useFocusStore } from './store'
import type { TimerState } from './model'

/** A chime for a phase that ended longer ago than this (say, before a reload) would only confuse. */
export const CHIME_WINDOW_MS = 2 * 60 * 1000

let nowMs = Date.now()
const listeners = new Set<() => void>()
let timeout: ReturnType<typeof setTimeout> | null = null
let unsubscribeStore: (() => void) | null = null

const notify = () => {
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getNow = () => nowMs

/** Wall-clock ms, refreshed on every timer tick; re-renders the caller each second while running. */
export function useFocusNow(): number {
  return useSyncExternalStore(subscribe, getNow, getNow)
}

function chime() {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    const ctx = new Ctor()
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.frequency.value = 660
    gain.gain.value = 0.12
    oscillator.connect(gain).connect(ctx.destination)
    oscillator.start()
    oscillator.stop(ctx.currentTime + 0.2)
    oscillator.onended = () => void ctx.close()
  } catch {
    /* audio is a nicety; ignore failures */
  }
}

/** True while a focus block is counting down. */
export const isFocusing = (timer: TimerState): boolean => timer.phase === 'work' && timer.endsAt !== null

/** Continue the person's soundscape, or start their saved mix if nothing has played yet. */
export function resumeSoundscape(): void {
  if (soundscapeEngine.hasMix()) soundscapeEngine.resume()
  else playSavedMix()
}

/**
 * With "Play my soundscape during focus" on: sound follows focus blocks.
 * With it off the soundscape is never touched, so sound the person started
 * themselves keeps playing.
 */
function pairSound(previous: TimerState, next: TimerState): void {
  if (!useFocusStore.getState().settings.playSound) return
  const was = isFocusing(previous)
  const is = isFocusing(next)
  if (is && !was) resumeSoundscape()
  else if (was && !is) soundscapeEngine.pause()
}

function clearTick() {
  if (timeout !== null) clearTimeout(timeout)
  timeout = null
}

/** Wake at the next whole-second boundary of the countdown (or now, if it has ended). */
function schedule() {
  clearTick()
  const { endsAt } = useFocusStore.getState().timer
  if (endsAt === null) return
  const left = endsAt - Date.now()
  const delay = left <= 0 ? 0 : left % 1000 || 1000
  timeout = setTimeout(tick, delay)
}

/** Finish phases that have ended; returns how many did. */
function catchUp(): number {
  nowMs = Date.now()
  const completed = useFocusStore.getState().tick(nowMs)
  const last = completed[completed.length - 1]
  if (last && nowMs - last.endedAt < CHIME_WINDOW_MS) chime()
  return completed.length
}

function tick() {
  timeout = null
  catchUp()
  notify()
  schedule()
}

const onVisibility = () => {
  if (document.visibilityState === 'visible') tick()
}

/**
 * Start watching the timer. Idempotent; safe to call on every mount. Phases
 * that ended while the page was hidden or closed are completed right away.
 */
export function connectFocusClock(): void {
  if (unsubscribeStore) return
  unsubscribeStore = useFocusStore.subscribe((state, previous) => {
    if (state.timer === previous.timer) return
    pairSound(previous.timer, state.timer)
    if (state.timer.endsAt !== previous.timer.endsAt) {
      nowMs = Date.now()
      notify()
      schedule()
    }
  })
  document.addEventListener('visibilitychange', onVisibility)
  tick()
}

/** Stop watching (tests). */
export function disconnectFocusClock(): void {
  unsubscribeStore?.()
  unsubscribeStore = null
  document.removeEventListener('visibilitychange', onVisibility)
  clearTick()
}

/**
 * Start or pause, from the Start/Pause button (a user gesture, so sound may
 * start). If the phase had already ended, the click only catches the screen up.
 */
export function toggleFocusTimer(): void {
  if (catchUp() > 0) return
  const store = useFocusStore.getState()
  if (store.timer.endsAt !== null) store.pause(nowMs)
  else store.start(nowMs)
}

export function resetFocusTimer(): void {
  if (catchUp() > 0) return
  useFocusStore.getState().reset()
}
