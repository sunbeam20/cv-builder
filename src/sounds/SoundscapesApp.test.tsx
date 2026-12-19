import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import type { EngineSnapshot } from './engine'

const mock = vi.hoisted(() => {
  const initial = { supported: true, playing: false, endsAt: null, pausedRemainingMs: null, fading: false, title: 'Silence' }
  let snapshot: EngineSnapshot = { ...initial }
  const listeners = new Set<() => void>()
  const set = (patch: Partial<EngineSnapshot>) => {
    snapshot = { ...snapshot, ...patch }
    for (const listener of listeners) listener()
  }
  const engine = {
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => snapshot,
    isPlaying: () => snapshot.playing,
    hasMix: () => true,
    play: vi.fn(() => {
      set({ playing: true })
      return true
    }),
    pause: vi.fn(() => set({ playing: false })),
    resume: vi.fn(() => true),
    stop: vi.fn(() => set({ playing: false })),
    setMix: vi.fn(),
    setMaster: vi.fn(),
    setSleepTimer: vi.fn(),
  }
  return {
    engine,
    set,
    reset: () => {
      snapshot = { ...initial }
      listeners.clear()
      for (const fn of Object.values(engine)) if (vi.isMockFunction(fn)) fn.mockClear()
    },
  }
})

vi.mock('./engine', () => ({ soundscapeEngine: mock.engine }))

import { SoundscapesApp } from './SoundscapesApp'
import { defaultData, useSoundscapeStore } from './store'
import { activeChannelIds, emptyMix, matchingPresetId } from './model'
import { useToastStore } from '../lib/toast'

beforeEach(() => {
  localStorage.clear()
  mock.reset()
  useToastStore.setState({ toasts: [] })
  useSoundscapeStore.setState({ ...defaultData(), mix: emptyMix() })
})

const lastPlayedMix = () => (mock.engine.play.mock.calls.at(-1) as unknown[] | undefined)?.[0] as ReturnType<typeof emptyMix>

describe('SoundscapesApp', () => {
  it('renders the player, presets and every sound', () => {
    render(<SoundscapesApp />)
    expect(screen.getByRole('heading', { name: 'Focus Soundscapes' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Play' })).toBeEnabled()
    expect(screen.getByRole('button', { name: /^Deep focus/ })).toBeInTheDocument()
    for (const name of ['Rain', 'Wind', 'Ocean', 'Fireplace', 'Brown noise', 'Pink noise', 'White noise']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'false')
      expect(screen.getByRole('slider', { name: `${name} volume` })).toBeInTheDocument()
    }
  })

  it('turns a sound on and starts playing it', () => {
    render(<SoundscapesApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Ocean' }))
    expect(screen.getByRole('button', { name: 'Ocean' })).toHaveAttribute('aria-pressed', 'true')
    expect(useSoundscapeStore.getState().mix.ocean.on).toBe(true)
    expect(mock.engine.play).toHaveBeenCalledTimes(1)
    expect(activeChannelIds(lastPlayedMix())).toEqual(['ocean'])
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    expect(screen.getByText('Now playing')).toBeInTheDocument()
  })

  it('pauses when the last sound is turned off', () => {
    render(<SoundscapesApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Rain' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rain' }))
    expect(mock.engine.pause).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
  })

  it('changes a volume and hands the new mix to the engine', () => {
    render(<SoundscapesApp />)
    fireEvent.change(screen.getByRole('slider', { name: 'Wind volume' }), { target: { value: '80' } })
    expect(useSoundscapeStore.getState().mix.wind.volume).toBe(0.8)
    expect(mock.engine.setMix).toHaveBeenLastCalledWith(expect.objectContaining({ wind: { on: false, volume: 0.8 } }))
    fireEvent.change(screen.getByRole('slider', { name: 'Master volume' }), { target: { value: '30' } })
    expect(mock.engine.setMaster).toHaveBeenLastCalledWith(0.3)
  })

  it('applies a preset and plays it', () => {
    render(<SoundscapesApp />)
    fireEvent.click(screen.getByRole('button', { name: /^Seaside/ }))
    expect(matchingPresetId(useSoundscapeStore.getState().mix)).toBe('seaside')
    expect(activeChannelIds(lastPlayedMix())).toEqual(['wind', 'ocean'])
    expect(screen.getByRole('button', { name: /^Seaside/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Ocean' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Wind · Ocean')).toBeInTheDocument()
  })

  it('starts on Deep focus when Play is pressed with nothing on', () => {
    render(<SoundscapesApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(matchingPresetId(lastPlayedMix())).toBe('deep-focus')
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(mock.engine.pause).toHaveBeenCalled()
  })

  it('saves, plays and deletes a named mix, with undo', () => {
    render(<SoundscapesApp />)
    expect(screen.getByRole('button', { name: /Save mix/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /^Cosy fire/ }))
    fireEvent.change(screen.getByLabelText('Mix name'), { target: { value: 'Winter desk' } })
    fireEvent.click(screen.getByRole('button', { name: /Save mix/ }))

    expect(useSoundscapeStore.getState().savedMixes).toHaveLength(1)
    expect(useSoundscapeStore.getState().savedMixes[0]).toMatchObject({ name: 'Winter desk', levels: { fire: 0.7, rain: 0.2 } })
    expect(screen.getByText('Winter desk')).toBeInTheDocument()
    expect(screen.getByLabelText('Mix name')).toHaveValue('')
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe('Saved “Winter desk”')

    fireEvent.click(screen.getByRole('button', { name: /^Pure noise/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Play Winter desk' }))
    expect(activeChannelIds(lastPlayedMix())).toEqual(['rain', 'fire'])

    fireEvent.click(screen.getByRole('button', { name: 'Delete Winter desk' }))
    expect(screen.queryByText('Winter desk')).not.toBeInTheDocument()
    const undo = useToastStore.getState().toasts.at(-1)!.actions.find((action) => action.label === 'Undo')!
    undo.onClick!()
    expect(useSoundscapeStore.getState().savedMixes.map((item) => item.name)).toEqual(['Winter desk'])
  })

  it('sets the sleep timer', () => {
    render(<SoundscapesApp />)
    expect(screen.getByText('Plays until you stop it')).toBeInTheDocument()
    const group = screen.getByRole('group', { name: 'Sleep timer' })
    fireEvent.click(within(group).getByRole('button', { name: '25 min' }))
    expect(useSoundscapeStore.getState().timerMinutes).toBe(25)
    expect(mock.engine.setSleepTimer).toHaveBeenCalledWith(25)
    expect(within(group).getByRole('button', { name: '25 min' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Stops 25 min after you press play')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Rain' }))
    expect(mock.engine.play).toHaveBeenLastCalledWith(expect.anything(), { master: 0.8, timerMinutes: 25 })
  })

  it('shows the time left while the timer runs', () => {
    mock.set({ playing: true, endsAt: Date.now() + 90_500 })
    render(<SoundscapesApp />)
    expect(screen.getByText(/Stops in 1:3[01]/)).toBeInTheDocument()
    act(() => mock.set({ fading: true }))
    expect(screen.getByText('Fading out…')).toBeInTheDocument()
  })

  it('explains when the browser cannot play generated audio', () => {
    mock.set({ supported: false })
    render(<SoundscapesApp />)
    expect(screen.getByText(/Your browser can't play generated audio/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Rain' }))
    expect(useSoundscapeStore.getState().mix.rain.on).toBe(true)
    expect(mock.engine.play).not.toHaveBeenCalled()
  })

  it('keeps playing when the view unmounts', () => {
    const { unmount } = render(<SoundscapesApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Rain' }))
    unmount()
    expect(mock.engine.pause).not.toHaveBeenCalled()
    expect(mock.engine.stop).not.toHaveBeenCalled()
  })
})
