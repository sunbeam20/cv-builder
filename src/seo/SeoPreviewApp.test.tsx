import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { SeoPreviewApp } from './SeoPreviewApp'
import { STORAGE_KEY } from './model'
import { downscaleImage } from '../lib/image'
import { toast, useToastStore } from '../lib/toast'

vi.mock('../lib/image', () => ({ downscaleImage: vi.fn() }))

const PREVIEW = 'data:image/jpeg;base64,cHJldmlldw=='

beforeEach(() => {
  localStorage.clear()
  useToastStore.setState({ toasts: [] })
  vi.mocked(downscaleImage).mockReset().mockResolvedValue(PREVIEW)
})

afterEach(() => {
  vi.restoreAllMocks()
})

const pngFile = () => new File(['x'], 'x.png', { type: 'image/png' })

describe('SeoPreviewApp', () => {
  it('shows warnings for empty input', () => {
    render(<SeoPreviewApp />)
    expect(screen.getByText(/Add a page title/i)).toBeInTheDocument()
  })

  it('reflects the title in the Google preview', () => {
    render(<SeoPreviewApp />)
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My great page' } })
    expect(screen.getAllByText('My great page').length).toBeGreaterThan(0)
  })

  it('clears warnings once the page is well formed', async () => {
    render(<SeoPreviewApp />)
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'A clear, descriptive page title for search' } })
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'x'.repeat(150) } })
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'https://example.com' } })
    fireEvent.change(screen.getByLabelText('Image URL'), { target: { value: 'https://example.com/share.png' } })
    fireEvent.change(screen.getByLabelText('Image alt text'), { target: { value: 'Dashboard screenshot' } })
    await waitFor(() => expect(screen.getByText(/no issues found/i)).toBeInTheDocument())
  })

  it('shows the social image preview after uploading one', async () => {
    render(<SeoPreviewApp />)
    fireEvent.change(screen.getByLabelText('Upload preview image'), { target: { files: [pngFile()] } })
    await waitFor(() => {
      expect(screen.getAllByAltText('Social share image').length).toBeGreaterThan(0)
    })
    expect(screen.getAllByAltText('Social share image')[0]).toHaveAttribute('src', PREVIEW)
    expect(screen.getByText(/only shows here/i)).toBeInTheDocument()
  })

  it('previews the image URL when nothing is uploaded', () => {
    render(<SeoPreviewApp />)
    fireEvent.change(screen.getByLabelText('Image URL'), { target: { value: 'https://example.com/share.png' } })
    expect(screen.getAllByAltText('Social share image')[0]).toHaveAttribute('src', 'https://example.com/share.png')
  })

  it('resets the upload inputs so the same file can be picked again after Remove', async () => {
    render(<SeoPreviewApp />)
    for (const label of ['Upload preview image', 'Upload favicon']) {
      const input = screen.getByLabelText(label)
      const setValue = vi.fn()
      Object.defineProperty(input, 'value', { configurable: true, get: () => '', set: setValue })
      fireEvent.change(input, { target: { files: [pngFile()] } })
      expect(setValue).toHaveBeenCalledWith('')
    }
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove preview image' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Remove preview image' }))
    fireEvent.change(screen.getByLabelText('Upload preview image'), { target: { files: [pngFile()] } })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove preview image' })).toBeInTheDocument())
    expect(downscaleImage).toHaveBeenCalledTimes(3)
  })

  it('downscales uploads before storing them', async () => {
    render(<SeoPreviewApp />)
    fireEvent.change(screen.getByLabelText('Upload preview image'), { target: { files: [pngFile()] } })
    await waitFor(() => expect(localStorage.getItem(STORAGE_KEY)).toContain(PREVIEW))
    expect(vi.mocked(downscaleImage).mock.calls[0]![1]).toMatchObject({ maxEdge: 960 })
  })

  it('keeps edits after a reload', () => {
    const { unmount } = render(<SeoPreviewApp />)
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Saved page title' } })
    fireEvent.change(screen.getByLabelText('Image URL'), { target: { value: 'https://example.com/og.png' } })
    unmount()
    render(<SeoPreviewApp />)
    expect(screen.getByLabelText('Title')).toHaveValue('Saved page title')
    expect(screen.getByLabelText('Image URL')).toHaveValue('https://example.com/og.png')
  })

  it('warns once, without crashing, when storage is full', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })
    const error = vi.spyOn(toast, 'error')
    render(<SeoPreviewApp />)
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'A' } })
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'AB' } })
    expect(screen.getAllByText('AB').length).toBeGreaterThan(0)
    expect(error).toHaveBeenCalledTimes(1)
    expect(error.mock.calls[0]![0]).toBe('Couldn’t save your page details')
  })
})
