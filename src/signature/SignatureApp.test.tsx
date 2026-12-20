import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { SignatureApp } from './SignatureApp'
import { STORAGE_KEY } from './model'
import { copyRichText } from './clipboard'
import { downscaleImage } from '../lib/image'
import { toast, useToastStore } from '../lib/toast'

vi.mock('./clipboard', () => ({ copyRichText: vi.fn() }))
vi.mock('../lib/image', () => ({ downscaleImage: vi.fn() }))

beforeEach(() => {
  localStorage.clear()
  useToastStore.setState({ toasts: [] })
  vi.mocked(copyRichText).mockReset().mockResolvedValue('rich')
  vi.mocked(downscaleImage).mockReset().mockResolvedValue('data:image/jpeg;base64,cGhvdG8=')
})

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'clipboard')
})

const toastMessages = () => useToastStore.getState().toasts.map((t) => t.message)

describe('SignatureApp', () => {
  it('renders a preview of the signature', () => {
    render(<SignatureApp />)
    expect(screen.getByText('Jane Doe')).toBeInTheDocument()
  })

  it('reflects a changed name in the preview', () => {
    render(<SignatureApp />)
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Grace Hopper' } })
    expect(screen.getByText('Grace Hopper')).toBeInTheDocument()
  })

  it('adds a social link', () => {
    render(<SignatureApp />)
    fireEvent.click(screen.getByRole('button', { name: /Add social/i }))
    expect(screen.getAllByLabelText('Social url')).toHaveLength(2)
  })

  it('changes the preview with the layout selector', () => {
    render(<SignatureApp />)
    fireEvent.change(screen.getByLabelText('Layout'), { target: { value: 'banner' } })
    expect(screen.getByText('Preview').parentElement?.innerHTML).toContain('background:#4f46e5')
  })

  it('shows an upload photo control', () => {
    render(<SignatureApp />)
    expect(screen.getByLabelText('Upload photo')).toBeInTheDocument()
  })

  it('copies the formatted signature with a plain-text alternative', async () => {
    render(<SignatureApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy signature' }))
    await waitFor(() => expect(toastMessages()).toContain('Signature copied'))
    const [html, text] = vi.mocked(copyRichText).mock.calls[0]!
    expect(html).toContain('<table')
    expect(text.split('\n')[0]).toBe('Jane Doe')
  })

  it('explains when only plain text could be copied', async () => {
    vi.mocked(copyRichText).mockResolvedValue('plain')
    render(<SignatureApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy signature' }))
    await waitFor(() => expect(toastMessages()).toContain('Copied as plain text'))
  })

  it('still offers the HTML source as a secondary action', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<SignatureApp />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy HTML source' }))
    await waitFor(() => expect(writeText).toHaveBeenCalled())
    expect(writeText.mock.calls[0]![0]).toMatch(/^<table/)
  })

  it('tells people where to paste it', () => {
    render(<SignatureApp />)
    expect(screen.getByText(/See all\s+settings → Signature/)).toBeInTheDocument()
    expect(screen.getByText(/Compose\s+and reply/)).toBeInTheDocument()
  })

  it('keeps edits after a reload', () => {
    const { unmount } = render(<SignatureApp />)
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Grace Hopper' } })
    expect(localStorage.getItem(STORAGE_KEY)).toContain('Grace Hopper')
    unmount()
    render(<SignatureApp />)
    expect(screen.getByLabelText('Full name')).toHaveValue('Grace Hopper')
  })

  it('stores a downscaled photo', async () => {
    render(<SignatureApp />)
    const file = new File([new Uint8Array(8)], 'me.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText('Upload photo'), { target: { files: [file] } })
    await waitFor(() => expect(localStorage.getItem(STORAGE_KEY)).toContain('data:image/jpeg;base64,cGhvdG8='))
    expect(vi.mocked(downscaleImage).mock.calls[0]![1]).toMatchObject({ maxEdge: 128 })
  })

  it('warns once, without crashing, when storage is full', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })
    const error = vi.spyOn(toast, 'error')
    render(<SignatureApp />)
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Grace' } })
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Grace H' } })
    expect(screen.getByText('Grace H')).toBeInTheDocument()
    expect(error).toHaveBeenCalledTimes(1)
    expect(error.mock.calls[0]![0]).toBe('Couldn’t save your signature')
  })
})
