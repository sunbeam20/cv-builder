import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { FocusApp } from './FocusApp'
import { disconnectFocusClock } from './clock'
import { useFocusStore } from './store'
import { DEFAULT_SETTINGS, IDLE_TIMER, createSession, type FocusSettings } from './model'
import { Toaster } from '../components/ui/Toaster'
import { useToastStore } from '../lib/toast'
import { soundscapeEngine } from '../sounds/engine'

const MIN = 60_000

const setup = (settings: Partial<FocusSettings> = {}) => {
  useFocusStore.setState({ settings: { ...DEFAULT_SETTINGS, ...settings } })
  return render(<FocusApp />)
}

const clock = () => screen.getByLabelText('Time remaining')
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
/** The phase badge (the settings also have a "Short break" field). */
const phase = (name: string) => screen.getByText(name, { selector: 'span' })
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  localStorage.clear()
  useFocusStore.setState({ sessions: [], settings: DEFAULT_SETTINGS, timer: IDLE_TIMER })
  useToastStore.setState({ toasts: [] })
})

afterEach(() => {
  disconnectFocusClock()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('FocusApp', () => {
  it('starts on a 25 minute focus block', () => {
    setup()
    expect(clock()).toHaveTextContent('25:00')
    expect(phase('Focus')).toBeInTheDocument()
  })

  it('toggles start and pause', () => {
    setup()
    click('Start')
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    click('Pause')
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
  })

  it('reflects a changed focus length', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Focus min'), { target: { value: '50' } })
    expect(clock()).toHaveTextContent('50:00')
  })
})

describe('FocusApp countdown', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  it('keeps the time left when paused instead of resetting it', () => {
    setup()
    click('Start')
    advance(3000)
    expect(clock()).toHaveTextContent('24:57')
    click('Pause')
    expect(clock()).toHaveTextContent('24:57')
    advance(5000)
    expect(clock()).toHaveTextContent('24:57')
    click('Start')
    advance(1000)
    expect(clock()).toHaveTextContent('24:56')
  })

  it('counts from the wall clock, so a throttled background tab catches up when shown', () => {
    setup()
    click('Start')
    // Timers stall in a hidden tab, but the clock moves on.
    act(() => vi.setSystemTime(Date.now() + 10 * MIN))
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(clock()).toHaveTextContent('15:00')
  })

  it('keeps counting while the person is in another tool', () => {
    const first = setup()
    click('Start')
    advance(5000)
    first.unmount()
    advance(10_000)
    render(<FocusApp />)
    expect(clock()).toHaveTextContent('24:45')
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
  })

  it('completes a focus block that ended while the page was closed, logging it once', () => {
    useFocusStore.setState({
      timer: { ...IDLE_TIMER, endsAt: Date.now() - MIN, durationMs: 25 * MIN },
    })
    setup()
    expect(phase('Short break')).toBeInTheDocument()
    expect(clock()).toHaveTextContent('05:00')
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
    expect(screen.getByText(/1 of 4 focus sessions done this cycle/)).toBeInTheDocument()
    advance(5000)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(useFocusStore.getState().sessions).toHaveLength(1)
  })

  it('moves straight into the break with auto-start on', () => {
    setup({ autoStart: true, workMin: 1 })
    click('Start')
    advance(MIN)
    expect(phase('Short break')).toBeInTheDocument()
    expect(clock()).toHaveTextContent('05:00')
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    expect(useFocusStore.getState().sessions).toHaveLength(1)
  })

  it('shows the countdown in the tab title and restores the title afterwards', () => {
    document.title = 'Tinker Tools · Focus Timer'
    const view = setup()
    click('Start')
    expect(document.title).toBe('25:00 · Focus — Tinker Tools')
    advance(1000)
    expect(document.title).toBe('24:59 · Focus — Tinker Tools')
    click('Pause')
    expect(document.title).toBe('Tinker Tools · Focus Timer')
    click('Start')
    view.unmount()
    expect(document.title).toBe('Tinker Tools · Focus Timer')
  })

  it('resets the phase, then starts a new cycle', () => {
    useFocusStore.setState({ timer: { ...IDLE_TIMER, phase: 'short', completedWork: 2 } })
    setup()
    click('Start')
    advance(3000)
    click('Reset')
    expect(clock()).toHaveTextContent('05:00')
    expect(phase('Short break')).toBeInTheDocument()
    click('Reset')
    expect(clock()).toHaveTextContent('25:00')
    expect(screen.getByText(/0 of 4 focus sessions done this cycle/)).toBeInTheDocument()
  })
})

describe('FocusApp settings', () => {
  it('lets a duration field be emptied while typing and settles it on blur', () => {
    setup()
    const field = screen.getByLabelText('Focus min')
    fireEvent.change(field, { target: { value: '' } })
    expect(field).toHaveValue(null)
    expect(clock()).toHaveTextContent('25:00')
    fireEvent.blur(field)
    expect(field).toHaveValue(25)

    fireEvent.change(field, { target: { value: '0' } })
    expect(field).toHaveValue(0)
    fireEvent.blur(field)
    expect(field).toHaveValue(1)
    expect(clock()).toHaveTextContent('01:00')
  })

  it('undoes clearing the history', () => {
    useFocusStore.setState({ sessions: [createSession('work', 25), createSession('work', 25)] })
    setup()
    render(<Toaster />)
    const sessionsToday = () => screen.getByText('Sessions today').previousElementSibling
    expect(sessionsToday()).toHaveTextContent('2')
    click('Clear history')
    expect(sessionsToday()).toHaveTextContent('0')
    expect(screen.getByRole('button', { name: 'Clear history' })).toBeDisabled()
    click('Undo')
    expect(sessionsToday()).toHaveTextContent('2')
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })
})

describe('FocusApp soundscape pairing', () => {
  const spyEngine = (hasMix = true) => ({
    resume: vi.spyOn(soundscapeEngine, 'resume').mockReturnValue(true),
    play: vi.spyOn(soundscapeEngine, 'play').mockReturnValue(true),
    pause: vi.spyOn(soundscapeEngine, 'pause').mockImplementation(() => undefined),
    stop: vi.spyOn(soundscapeEngine, 'stop').mockImplementation(() => undefined),
    hasMix: vi.spyOn(soundscapeEngine, 'hasMix').mockReturnValue(hasMix),
  })

  beforeEach(() => {
    vi.useFakeTimers()
  })

  it('plays during focus and pauses for pauses and breaks', () => {
    const engine = spyEngine()
    setup({ playSound: true })
    click('Start')
    expect(engine.resume).toHaveBeenCalledTimes(1)
    click('Pause')
    expect(engine.pause).toHaveBeenCalledTimes(1)
    click('Start')
    expect(engine.resume).toHaveBeenCalledTimes(2)
    advance(25 * MIN)
    expect(phase('Short break')).toBeInTheDocument()
    expect(engine.pause).toHaveBeenCalledTimes(2)
    click('Start') // the break
    expect(engine.resume).toHaveBeenCalledTimes(2)
    expect(engine.stop).not.toHaveBeenCalled()
  })

  it('resumes when auto-start begins the next focus block', () => {
    const engine = spyEngine()
    setup({ playSound: true, autoStart: true, workMin: 1, shortBreakMin: 1 })
    click('Start')
    advance(MIN)
    expect(engine.pause).toHaveBeenCalledTimes(1)
    advance(MIN)
    expect(phase('Focus')).toBeInTheDocument()
    expect(engine.resume).toHaveBeenCalledTimes(2)
  })

  it('starts the saved mix when nothing has played yet', () => {
    const engine = spyEngine(false)
    setup({ playSound: true })
    click('Start')
    expect(engine.play).toHaveBeenCalledTimes(1)
  })

  it('starts sound at once when turned on during a focus block', () => {
    const engine = spyEngine()
    setup()
    click('Start')
    fireEvent.click(screen.getByLabelText('Play my soundscape during focus'))
    expect(useFocusStore.getState().settings.playSound).toBe(true)
    expect(engine.resume).toHaveBeenCalledTimes(1)
  })

  it('leaves sound the person started alone when the option is off', () => {
    const engine = spyEngine()
    setup()
    click('Start')
    click('Pause')
    click('Start')
    advance(25 * MIN)
    click('Reset')
    expect(engine.resume).not.toHaveBeenCalled()
    expect(engine.play).not.toHaveBeenCalled()
    expect(engine.pause).not.toHaveBeenCalled()
    expect(engine.stop).not.toHaveBeenCalled()
  })
})
