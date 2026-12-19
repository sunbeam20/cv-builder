import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MockInterviewApp } from './MockInterviewApp'
import DefaultExport from './MockInterviewApp'
import { useMockInterviewStore } from './store'
import { useToastStore } from '../lib/toast'
import { countWords } from './model'

const STRONG_ANSWER =
  'At my last job, our checkout page was slow and customers were dropping off. My goal was to cut the load time ' +
  'before the holiday sale. I analysed the slowest requests, then I set up caching and I worked with the design ' +
  'team to trim heavy images. As a result, load time fell by 40% and conversions rose 12% that quarter.'

const toastMessages = () => useToastStore.getState().toasts.map((item) => item.message)

beforeEach(() => {
  localStorage.clear()
  useMockInterviewStore.setState({ attempts: [], days: [] })
  useToastStore.setState({ toasts: [] })
})

describe('MockInterviewApp (no media APIs, as in jsdom)', () => {
  it('exports the component as default too', () => {
    expect(DefaultExport).toBe(MockInterviewApp)
  })

  it('falls back to Type mode and explains why', () => {
    render(<MockInterviewApp />)
    expect(screen.getByRole('button', { name: 'Type' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Speak' })).toBeDisabled()
    expect(screen.getByText(/Recording isn’t available in this browser/)).toBeInTheDocument()
  })

  it('scores a typed answer and saves the attempt', () => {
    render(<MockInterviewApp />)
    const score = screen.getByRole('button', { name: 'Score my answer' })
    expect(score).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: STRONG_ANSWER } })
    fireEvent.change(screen.getByLabelText('I spoke for (seconds)'), { target: { value: '30' } })
    expect(screen.getByText(/words a minute/)).toBeInTheDocument()
    fireEvent.click(score)

    const ring = screen.getByRole('img', { name: /^Score \d+ out of 100$/ })
    expect(ring).toBeInTheDocument()
    expect(screen.getByText('STAR checklist')).toBeInTheDocument()
    expect(screen.getByText('No fillers. Nice and clean.')).toBeInTheDocument()
    expect(screen.getByText('Try this next')).toBeInTheDocument()

    const { attempts } = useMockInterviewStore.getState()
    expect(attempts).toHaveLength(1)
    expect(ring).toHaveAccessibleName(`Score ${attempts[0]!.score} out of 100`)
    expect(attempts[0]!.wpm).toBeGreaterThan(0)
    expect(screen.getByRole('list', { name: 'Recent attempts' })).toHaveTextContent(String(attempts[0]!.score))
  })

  it('shows each filler with its count', () => {
    render(<MockInterviewApp />)
    fireEvent.change(screen.getByLabelText('Your answer'), {
      target: { value: 'Um, so, like, I basically fixed it. Um, it was, you know, fine.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Score my answer' }))
    const fillers = screen.getByRole('list', { name: 'Filler words' })
    expect(fillers).toHaveTextContent('“um” ×2')
    expect(fillers).toHaveTextContent('“like” ×1')
    expect(fillers).toHaveTextContent('“you know” ×1')
  })

  it('keeps the typed answer on Try again and clears it on Next question', () => {
    render(<MockInterviewApp />)
    const firstQuestion = screen.getByRole('heading', { level: 2, name: /\?|\./ }).textContent
    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: STRONG_ANSWER } })
    fireEvent.click(screen.getByRole('button', { name: 'Score my answer' }))

    fireEvent.click(screen.getByRole('button', { name: /Try again/ }))
    expect(screen.getByLabelText('Your answer')).toHaveValue(STRONG_ANSWER)

    fireEvent.click(screen.getByRole('button', { name: 'Score my answer' }))
    expect(useMockInterviewStore.getState().attempts).toHaveLength(2)
    expect(screen.getByText(/Your best here:/)).toBeInTheDocument()

    const results = screen.getByRole('region', { name: /Interview ready|Strong answer|Good start|Keep going/ })
    fireEvent.click(within(results).getByRole('button', { name: /Next question/ }))
    expect(screen.getByLabelText('Your answer')).toHaveValue('')
    expect(screen.getByRole('heading', { level: 2, name: /\?|\./ }).textContent).not.toBe(firstQuestion)
  })

  it('filters questions by role and category', () => {
    render(<MockInterviewApp />)
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'sales' } })
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'behavioural' } })
    expect(screen.getByText(/Question 1 of/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Walk me through how you handle a lost deal.' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Next question/ }))
    expect(screen.getByText(/Question 2 of/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Shuffle/ }))
    expect(screen.queryByText(/Question 2 of/)).not.toBeInTheDocument()
  })

  it('shows a streak and best score in the history panel', () => {
    render(<MockInterviewApp />)
    expect(screen.getByText('No attempts yet. Your scores will show up here.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: STRONG_ANSWER } })
    fireEvent.click(screen.getByRole('button', { name: 'Score my answer' }))
    expect(screen.getByText('day streak').previousSibling).toHaveTextContent('1')
    expect(screen.getByText(/You’ve practised today/)).toBeInTheDocument()
  })

  it('asks before clearing history', () => {
    render(<MockInterviewApp />)
    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: STRONG_ANSWER } })
    fireEvent.click(screen.getByRole('button', { name: 'Score my answer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(useMockInterviewStore.getState().attempts).toHaveLength(1)
    const confirm = useToastStore.getState().toasts.at(-1)!
    act(() => confirm.actions.find((action) => action.primary)!.onClick!())
    expect(useMockInterviewStore.getState().attempts).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// Speak mode with fake media APIs
// ---------------------------------------------------------------------------

class FakeTrack {
  stopped = false
  stop() {
    this.stopped = true
  }
}

class FakeMediaRecorder {
  static instances: FakeMediaRecorder[] = []
  static isTypeSupported = (type: string) => type === 'audio/webm'
  state: 'inactive' | 'recording' = 'inactive'
  mimeType: string
  ondataavailable: ((event: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null

  constructor(_stream: unknown, options?: { mimeType?: string }) {
    this.mimeType = options?.mimeType ?? 'audio/webm'
    FakeMediaRecorder.instances.push(this)
  }

  start() {
    this.state = 'recording'
  }

  stop() {
    if (this.state === 'inactive') return
    this.state = 'inactive'
    setTimeout(() => {
      this.ondataavailable?.({ data: new Blob(['audio'], { type: this.mimeType }) })
      this.onstop?.()
    }, 0)
  }
}

class FakeRecognition {
  static instances: FakeRecognition[] = []
  continuous = false
  interimResults = false
  lang = ''
  onresult: ((event: unknown) => void) | null = null
  onerror: ((event: { error: string }) => void) | null = null
  onend: (() => void) | null = null
  running = false
  aborted = false

  constructor() {
    FakeRecognition.instances.push(this)
  }

  start() {
    this.running = true
  }

  stop() {
    if (!this.running) return
    this.running = false
    setTimeout(() => this.onend?.(), 0)
  }

  abort() {
    this.aborted = true
    this.running = false
  }

  say(text: string, isFinal = true) {
    const result = Object.assign([{ transcript: text }], { isFinal })
    this.onresult?.({ resultIndex: 0, results: [result] })
  }
}

let track: FakeTrack
let getUserMedia: ReturnType<typeof vi.fn>
let urlCount = 0
const originalCreate = URL.createObjectURL
const originalRevoke = URL.revokeObjectURL

const installMedia = ({ recognition = true } = {}) => {
  urlCount = 0
  track = new FakeTrack()
  getUserMedia = vi.fn(async () => ({ getTracks: () => [track] }))
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder)
  if (recognition) vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
  URL.createObjectURL = vi.fn(() => `blob:mock-${++urlCount}`)
  URL.revokeObjectURL = vi.fn()
}

const flush = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const startRecording = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Start answering' }))
  await flush()
  expect(screen.getByText('3', { selector: 'p' })).toBeInTheDocument()
  await flush(1000)
  expect(screen.getByText('2', { selector: 'p' })).toBeInTheDocument()
  await flush(2000)
  expect(screen.getByText('Recording')).toBeInTheDocument()
}

describe('MockInterviewApp speak mode (fake media APIs)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    FakeMediaRecorder.instances = []
    FakeRecognition.instances = []
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    delete (navigator as { mediaDevices?: unknown }).mediaDevices
    URL.createObjectURL = originalCreate
    URL.revokeObjectURL = originalRevoke
  })

  it('keeps the live transcript off until it is switched on, so no audio goes to a speech service', async () => {
    installMedia()
    render(<MockInterviewApp />)
    expect(screen.getByRole('checkbox', { name: /Live transcript/ })).not.toBeChecked()

    await startRecording()
    expect(FakeRecognition.instances).toHaveLength(0)
    expect(screen.getAllByText(/Live transcript is off, so nothing leaves your device/).length).toBeGreaterThan(0)
  })

  it('counts down, records with a live transcript, and scores on Stop', async () => {
    installMedia()
    render(<MockInterviewApp />)
    expect(screen.getByRole('button', { name: 'Speak' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('checkbox', { name: /Live transcript/ }))

    await startRecording()
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true })
    const recognition = FakeRecognition.instances[0]!
    expect(recognition).toMatchObject({ continuous: true, interimResults: true, running: true })

    act(() => recognition.say('At my last job our checkout', false))
    expect(screen.getByText('At my last job our checkout')).toBeInTheDocument()
    act(() => recognition.say(STRONG_ANSWER))
    expect(screen.getByText(/conversions rose 12%/)).toBeInTheDocument()

    await flush(30_000)
    expect(screen.getByRole('timer')).toHaveTextContent('0:30')
    expect(screen.getByText('Keep going. Aim for at least a minute.')).toBeInTheDocument()
    await flush(40_000)
    expect(screen.getByRole('timer')).toHaveTextContent('1:10')
    expect(screen.getByText('Nice length. Wrap up with your result.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await flush(10)

    expect(screen.getByRole('img', { name: /^Score \d+ out of 100$/ })).toBeInTheDocument()
    expect(screen.getByLabelText('Your recorded answer')).toHaveAttribute('src', 'blob:mock-1')
    expect(track.stopped).toBe(true)
    const [saved] = useMockInterviewStore.getState().attempts
    expect(saved?.wpm).toBe(Math.round(countWords(STRONG_ANSWER) / (70 / 60)))

    // Try again frees the old recording.
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }))
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-1')
    expect(screen.getByRole('button', { name: 'Start answering' })).toBeInTheDocument()
  })

  it('restarts recognition when the browser ends it mid-answer', async () => {
    installMedia()
    render(<MockInterviewApp />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Live transcript/ }))
    await startRecording()
    const recognition = FakeRecognition.instances[0]!
    act(() => recognition.say('First part.'))
    act(() => {
      recognition.running = false
      recognition.onend?.()
    })
    expect(recognition.running).toBe(true)
    act(() => recognition.say('Second part.'))
    expect(screen.getByText('First part. Second part.')).toBeInTheDocument()
  })

  it('offers playback and a textarea when there is no speech recognition', async () => {
    installMedia({ recognition: false })
    render(<MockInterviewApp />)
    const note = 'Live transcript works in Chrome and Edge. You can still play your answer back, or type what you said.'
    expect(screen.getByText(note)).toBeInTheDocument()

    await startRecording()
    await flush(65_000)
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await flush(10)

    expect(screen.getByText(note)).toBeInTheDocument()
    expect(screen.getByLabelText('Your recorded answer')).toHaveAttribute('src', 'blob:mock-1')
    expect(screen.getByText('You spoke for 65 s.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('What you said'), { target: { value: STRONG_ANSWER } })
    fireEvent.click(screen.getByRole('button', { name: 'Score my answer' }))
    expect(screen.getByRole('img', { name: /^Score \d+ out of 100$/ })).toBeInTheDocument()
    expect(useMockInterviewStore.getState().attempts[0]?.wpm).toBe(Math.round(countWords(STRONG_ANSWER) / (65 / 60)))
  })

  it('switches to Type mode with a toast when the mic is blocked', async () => {
    installMedia()
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }))
    render(<MockInterviewApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Start answering' }))
    await flush()
    expect(toastMessages()).toContain('Mic access was blocked')
    expect(screen.getByRole('button', { name: 'Type' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Your answer')).toBeInTheDocument()
  })

  it('cancels a take without scoring it', async () => {
    installMedia()
    render(<MockInterviewApp />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Live transcript/ }))
    await startRecording()
    fireEvent.click(screen.getByRole('button', { name: /Cancel/ }))
    expect(track.stopped).toBe(true)
    expect(FakeRecognition.instances[0]!.aborted).toBe(true)
    expect(screen.getByRole('button', { name: 'Start answering' })).toBeInTheDocument()
    expect(useMockInterviewStore.getState().attempts).toHaveLength(0)
  })

  it('stops the mic, recorder and recognition on unmount', async () => {
    installMedia()
    const { unmount } = render(<MockInterviewApp />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Live transcript/ }))
    await startRecording()
    unmount()
    expect(track.stopped).toBe(true)
    expect(FakeRecognition.instances[0]!.aborted).toBe(true)
    expect(FakeMediaRecorder.instances[0]!.state).toBe('inactive')
  })
})
