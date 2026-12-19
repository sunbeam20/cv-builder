import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { soundscapeEngine } from '../sounds/engine'
import type { SoundscapePlayback } from '../sounds/playback'
import { SoundMiniPlayer } from './SoundMiniPlayer'

const playback: SoundscapePlayback = {
  playing: true,
  supported: true,
  title: 'Rain · Brown noise',
  endsAt: null,
  pause: vi.fn(),
  resume: vi.fn(),
  stop: vi.fn(),
}

vi.mock('../sounds/playback', () => ({ useSoundscapePlayback: () => playback }))

describe('SoundMiniPlayer', () => {
  beforeEach(() => {
    window.location.hash = '#/kanban'
    vi.restoreAllMocks()
    Object.assign(playback, { playing: true, supported: true, pause: vi.fn(), resume: vi.fn(), stop: vi.fn() })
  })

  it('stays hidden until a soundscape has actually played', () => {
    vi.spyOn(soundscapeEngine, 'hasStarted').mockReturnValue(false)
    render(<SoundMiniPlayer />)
    expect(screen.queryByRole('region', { name: 'Soundscape player' })).not.toBeInTheDocument()
  })

  it('stays hidden where generated audio is unsupported', () => {
    vi.spyOn(soundscapeEngine, 'hasStarted').mockReturnValue(true)
    playback.supported = false
    render(<SoundMiniPlayer />)
    expect(screen.queryByRole('region', { name: 'Soundscape player' })).not.toBeInTheDocument()
  })

  it('pauses, stops, and opens Soundscapes from any tool', () => {
    vi.spyOn(soundscapeEngine, 'hasStarted').mockReturnValue(true)
    render(<SoundMiniPlayer />)
    expect(screen.getByRole('region', { name: 'Soundscape player' })).toHaveTextContent('Rain · Brown noisePlaying')

    fireEvent.click(screen.getByRole('button', { name: 'Pause sound' }))
    expect(playback.pause).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Stop sound' }))
    expect(playback.stop).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: /Rain · Brown noise/ }))
    expect(window.location.hash).toBe('#/sounds')
  })

  it('offers Play while paused', () => {
    vi.spyOn(soundscapeEngine, 'hasStarted').mockReturnValue(true)
    playback.playing = false
    render(<SoundMiniPlayer />)
    fireEvent.click(screen.getByRole('button', { name: 'Play sound' }))
    expect(playback.resume).toHaveBeenCalledTimes(1)
  })
})
