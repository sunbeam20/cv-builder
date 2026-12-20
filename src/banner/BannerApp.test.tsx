import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { BannerApp } from './BannerApp'
import { STORAGE_KEY } from './design'
import { downscaleImage } from '../lib/image'
import { Toaster } from '../components/ui/Toaster'
import { useResumeStore } from '../store/resumeStore'
import { toast, useToastStore } from '../lib/toast'
import { emptyResume } from '../lib/helpers'
import { sampleResume } from '../lib/sampleData'
import type { Resume } from '../types'

vi.mock('../lib/image', () => ({ downscaleImage: vi.fn() }))

const SMALL_IMAGE = 'data:image/jpeg;base64,c21hbGw='

beforeEach(() => {
  localStorage.clear()
  useToastStore.setState({ toasts: [] })
  useResumeStore.getState().replace(emptyResume() as Resume)
  vi.mocked(downscaleImage).mockReset().mockResolvedValue(SMALL_IMAGE)
})

afterEach(() => {
  vi.restoreAllMocks()
})

const toastMessages = () => useToastStore.getState().toasts.map((t) => t.message)

const uploadImage = () => {
  const file = new File([new Uint8Array(8)], 'photo.jpg', { type: 'image/jpeg' })
  fireEvent.change(screen.getByLabelText('Upload background image'), { target: { files: [file] } })
}

describe('BannerApp', () => {
  it('renders the header, canvas controls and a preview', () => {
    render(<BannerApp />)
    expect(screen.getByText('Banner Maker')).toBeInTheDocument()
    expect(screen.getByText(/Preview · 1584×396px/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Download PNG/ })).toBeInTheDocument()
  })

  it('updates the preview when the title changes', () => {
    render(<BannerApp />)
    const title = screen.getByDisplayValue('Your Name')
    fireEvent.change(title, { target: { value: 'Ada Lovelace' } })
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument()
  })

  it('changes canvas dimensions with a preset', () => {
    render(<BannerApp />)
    fireEvent.change(screen.getByRole('combobox', { name: 'Preset size' }), {
      target: { value: 'x' },
    })
    expect(screen.getByText(/Preview · 1500×500px/)).toBeInTheDocument()
  })

  it('imports the name and headline from the CV Builder', () => {
    useResumeStore.getState().replace(sampleResume())
    render(<BannerApp />)
    fireEvent.click(screen.getByRole('button', { name: /Import name/ }))
    expect(screen.getByDisplayValue('Jordan Avery')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Senior Frontend Engineer')).toBeInTheDocument()
  })

  it('warns when there is no saved CV to import', () => {
    render(
      <>
        <BannerApp />
        <Toaster />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Import name/ }))
    expect(screen.getByText('No saved CV found')).toBeInTheDocument()
  })

  it('confirms before resetting the design', () => {
    render(
      <>
        <BannerApp />
        <Toaster />
      </>,
    )
    fireEvent.change(screen.getByDisplayValue('Your Name'), { target: { value: 'Temp' } })
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getByText('Reset the banner?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reset banner' }))
    expect(screen.getByDisplayValue('Your Name')).toBeInTheDocument()
  })

  it('downscales an uploaded background to the banner size and saves it', async () => {
    render(<BannerApp />)
    uploadImage()
    await waitFor(() => expect(toastMessages()).toContain('Background image added'))
    expect(vi.mocked(downscaleImage).mock.calls[0]![1]).toMatchObject({ maxEdge: 1584 })
    expect(localStorage.getItem(STORAGE_KEY)).toContain(SMALL_IMAGE)
  })

  it('says the image could not be saved instead of claiming success', async () => {
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (value.includes('data:image/')) throw new DOMException('Quota exceeded', 'QuotaExceededError')
      setItem.call(this, key, value)
    })
    render(<BannerApp />)
    uploadImage()
    await waitFor(() =>
      expect(toastMessages()).toContain('Couldn’t save: the image is too large for this browser’s storage'),
    )
    expect(toastMessages()).not.toContain('Background image added')
    // The other edits still reach storage, so they survive a reload.
    fireEvent.change(screen.getByDisplayValue('Your Name'), { target: { value: 'Ada Lovelace' } })
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toMatchObject({ title: 'Ada Lovelace', imageUrl: '' })
  })

  it('warns once when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })
    const error = vi.spyOn(toast, 'error')
    render(<BannerApp />)
    fireEvent.change(screen.getByDisplayValue('Your Name'), { target: { value: 'Ada' } })
    fireEvent.change(screen.getByDisplayValue('Ada'), { target: { value: 'Ada L' } })
    expect(error).toHaveBeenCalledTimes(1)
    expect(error.mock.calls[0]![0]).toBe('Couldn’t save your banner')
  })

  it('reports an image it cannot read', async () => {
    vi.mocked(downscaleImage).mockRejectedValue(new Error('Could not decode image'))
    render(<BannerApp />)
    uploadImage()
    await waitFor(() => expect(toastMessages()).toContain('Couldn’t read that image'))
  })
})
