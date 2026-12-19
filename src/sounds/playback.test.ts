import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { soundscapeEngine } from './engine'
import { playSavedMix, useSoundscapePlayback } from './playback'
import { defaultData, useSoundscapeStore } from './store'

beforeEach(() => {
  localStorage.clear()
  useSoundscapeStore.setState(defaultData())
  vi.restoreAllMocks()
})

describe('useSoundscapePlayback', () => {
  it('exposes transport controls that are safe without Web Audio', () => {
    const { result } = renderHook(() => useSoundscapePlayback())
    expect(result.current).toMatchObject({ playing: false, supported: false, endsAt: null })
    expect(() =>
      act(() => {
        result.current.resume()
        result.current.pause()
        result.current.stop()
      }),
    ).not.toThrow()
    expect(result.current.playing).toBe(false)
  })

  it('resumes from the saved mix, volume and timer when nothing has played yet', () => {
    const play = vi.spyOn(soundscapeEngine, 'play').mockReturnValue(true)
    vi.spyOn(soundscapeEngine, 'hasMix').mockReturnValue(false)
    useSoundscapeStore.setState({ master: 0.4, timerMinutes: 45 })
    const { result } = renderHook(() => useSoundscapePlayback())
    act(() => result.current.resume())
    expect(play).toHaveBeenCalledWith(useSoundscapeStore.getState().mix, { master: 0.4, timerMinutes: 45 })
  })

  it('resumes the engine’s own mix once it has one', () => {
    const resume = vi.spyOn(soundscapeEngine, 'resume').mockReturnValue(true)
    vi.spyOn(soundscapeEngine, 'hasMix').mockReturnValue(true)
    const { result } = renderHook(() => useSoundscapePlayback())
    act(() => result.current.resume())
    expect(resume).toHaveBeenCalledTimes(1)
  })

  it('playSavedMix reports false when audio is unavailable', () => {
    expect(playSavedMix()).toBe(false)
  })
})
