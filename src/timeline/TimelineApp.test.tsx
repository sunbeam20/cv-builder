import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { TimelineApp } from './TimelineApp'
import { Toaster } from '../components/ui/Toaster'
import { useTimelineStore, initialTimelineData, STORAGE_KEY } from './store'
import { useResumeStore } from '../store/resumeStore'
import { useToastStore } from '../lib/toast'
import { emptyResume } from '../lib/helpers'
import { sampleResume } from '../lib/sampleData'
import { currentYearMonth, type TimelineEntry } from './model'
import type { Resume } from '../types'

const downloads = vi.hoisted(() => [] as { blob: Blob; name: string }[])

vi.mock('../lib/helpers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/helpers')>()
  return {
    ...actual,
    downloadBlob: (blob: Blob, name: string) => {
      downloads.push({ blob, name })
    },
  }
})

const renderApp = () =>
  render(
    <>
      <TimelineApp />
      <Toaster />
    </>,
  )

const poster = () => screen.getByRole('img', { name: /timeline poster/i })
const posterTexts = () => Array.from(poster().querySelectorAll('text')).map((node) => node.textContent)

const job = (title: string, start: string, end = ''): TimelineEntry => ({
  id: title,
  kind: 'work',
  title,
  org: 'Acme',
  start,
  end,
})

beforeEach(() => {
  localStorage.clear()
  downloads.length = 0
  useToastStore.setState({ toasts: [] })
  useResumeStore.getState().replace(emptyResume() as Resume)
  useTimelineStore.setState(initialTimelineData())
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('TimelineApp', () => {
  it('shows an example poster with sample data when there are no entries', () => {
    renderApp()
    expect(screen.getByText('Career Timeline')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Example career timeline poster' })).toBeInTheDocument()
    expect(posterTexts()).toEqual(expect.arrayContaining(['EXAMPLE', 'Alex Rivera', 'Made with Tinker Tools']))
    expect(screen.getByRole('button', { name: /Download PNG/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Download SVG/ })).toBeDisabled()
  })

  it('loads the sample data into the editor', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /Use sample data/ }))
    expect(useTimelineStore.getState().entries).toHaveLength(7)
    expect(screen.getByRole('img', { name: 'Career timeline poster' })).toBeInTheDocument()
    expect(posterTexts()).not.toContain('EXAMPLE')
    expect(screen.getByDisplayValue('Alex Rivera')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Download PNG/ })).toBeEnabled()
  })

  it('adds an entry and shows its title as SVG text', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Add work' }))
    const title = screen.getByLabelText('Title')
    expect(title).toHaveFocus()
    fireEvent.change(title, { target: { value: 'Chief Tinkerer' } })

    const text = within(poster()).getByText('Chief Tinkerer')
    expect(text.tagName.toLowerCase()).toBe('text')
    expect(useTimelineStore.getState().entries[0]).toMatchObject({
      kind: 'work',
      title: 'Chief Tinkerer',
      start: currentYearMonth(),
      end: '',
    })
  })

  it('edits name, headline, organization and dates', () => {
    renderApp()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada Lovelace' } })
    fireEvent.change(screen.getByLabelText('Headline'), { target: { value: 'Analyst' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add study' }))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Mathematics' } })
    fireEvent.change(screen.getByLabelText('Organization'), { target: { value: 'Home school' } })
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '1995-01' } })
    fireEvent.click(screen.getByLabelText('Ongoing'))
    fireEvent.change(screen.getByLabelText('End'), { target: { value: '1999-06' } })

    expect(useTimelineStore.getState()).toMatchObject({ name: 'Ada Lovelace', headline: 'Analyst' })
    expect(useTimelineStore.getState().entries[0]).toMatchObject({
      kind: 'study',
      org: 'Home school',
      start: '1995-01',
      end: '1999-06',
    })
    expect(posterTexts()).toEqual(expect.arrayContaining(['Ada Lovelace', 'Analyst', 'Mathematics', 'Home school']))
    expect(screen.getByText('Study · Jan 1995 – Jun 1999')).toBeInTheDocument()
  })

  it('reads typed dates on blur and reverts unreadable ones', () => {
    useTimelineStore.setState({ entries: [job('Engineer', '2020-01')] })
    renderApp()
    const start = screen.getByLabelText('Start')
    fireEvent.change(start, { target: { value: '0002-03' } })
    expect(useTimelineStore.getState().entries[0]!.start).toBe('2020-01')
    fireEvent.blur(start)
    expect(start).toHaveValue('2020-01')
  })

  it('hides the end date for milestones', () => {
    useTimelineStore.setState({ entries: [job('Engineer', '2020-01', '2021-01')] })
    renderApp()
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'milestone' } })
    expect(screen.queryByLabelText('End')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Date')).toHaveValue('2020-01')
    expect(useTimelineStore.getState().entries[0]).toMatchObject({ kind: 'milestone', end: '' })
  })

  it('sorts entries by start date once focus leaves the list', () => {
    useTimelineStore.setState({ entries: [job('Older', '2010-01'), job('Newer', '2015-01')] })
    renderApp()
    const [olderStart] = screen.getAllByLabelText('Start')
    fireEvent.change(olderStart!, { target: { value: '2020-01' } })
    expect(useTimelineStore.getState().entries.map((entry) => entry.title)).toEqual(['Older', 'Newer'])
    fireEvent.blur(olderStart!)
    expect(useTimelineStore.getState().entries.map((entry) => entry.title)).toEqual(['Newer', 'Older'])
    expect(screen.getAllByLabelText('Title').map((input) => (input as HTMLInputElement).value)).toEqual(['Newer', 'Older'])
  })

  it('deletes an entry', () => {
    useTimelineStore.setState({ entries: [job('Engineer', '2020-01'), job('Lead', '2022-01')] })
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Delete Engineer' }))
    expect(useTimelineStore.getState().entries.map((entry) => entry.title)).toEqual(['Lead'])
    expect(within(poster()).queryByText('Engineer')).not.toBeInTheDocument()
  })

  it('confirms before clearing all entries', () => {
    useTimelineStore.setState({ entries: [job('Engineer', '2020-01')] })
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    expect(useTimelineStore.getState().entries).toHaveLength(1)
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Clear all' }))
    expect(useTimelineStore.getState().entries).toHaveLength(0)
  })

  it('switches size and theme', () => {
    useTimelineStore.setState({ entries: [job('Engineer', '2020-01')] })
    renderApp()
    expect(poster()).toHaveAttribute('viewBox', '0 0 1200 1200')
    fireEvent.click(screen.getByRole('button', { name: /Portrait/ }))
    expect(poster()).toHaveAttribute('viewBox', '0 0 1080 1350')
    fireEvent.click(screen.getByRole('button', { name: /Landscape/ }))
    expect(poster()).toHaveAttribute('viewBox', '0 0 1200 627')

    fireEvent.click(screen.getByRole('button', { name: 'Midnight' }))
    expect(screen.getByRole('button', { name: 'Midnight' })).toHaveAttribute('aria-pressed', 'true')
    expect(poster().querySelector('stop')).toHaveAttribute('stop-color', '#0f172a')
    fireEvent.click(screen.getByRole('button', { name: 'Mono' }))
    expect(poster().querySelector('stop')).toBeNull()

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(saved.state).toMatchObject({ theme: 'mono', size: 'landscape' })
  })

  describe('import from CV Builder', () => {
    it('offers to open the CV Builder when the CV is empty', () => {
      window.location.hash = '#/'
      renderApp()
      expect(screen.getByText(/Your CV is empty/)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Import from CV Builder/ })).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Open CV Builder' }))
      expect(window.location.hash).toBe('#/cv-builder')
    })

    it('imports straight away into an empty timeline', () => {
      useResumeStore.getState().replace(sampleResume())
      renderApp()
      expect(screen.getByText('Your CV has 2 roles and 1 study.')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /Import from CV Builder/ }))
      expect(useTimelineStore.getState().entries.map((entry) => entry.title)).toEqual([
        'B.S. in Computer Science',
        'Frontend Engineer',
        'Senior Frontend Engineer',
      ])
      expect(screen.getByDisplayValue('Jordan Avery')).toBeInTheDocument()
      expect(useTimelineStore.getState()).toMatchObject({ name: 'Jordan Avery', headline: 'Senior Frontend Engineer' })
      expect(within(poster()).getByText('Frontend Engineer')).toBeInTheDocument()
      expect(screen.getByText('Imported 3 entries')).toBeInTheDocument()
    })

    it('asks before replacing existing entries', () => {
      useResumeStore.getState().replace(sampleResume())
      useTimelineStore.setState({ entries: [job('Keep me', '2020-01')] })
      renderApp()
      fireEvent.click(screen.getByRole('button', { name: /Import from CV Builder/ }))
      expect(screen.getByText('Replace your timeline?')).toBeInTheDocument()
      expect(useTimelineStore.getState().entries.map((entry) => entry.title)).toEqual(['Keep me'])

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(useTimelineStore.getState().entries.map((entry) => entry.title)).toEqual(['Keep me'])

      fireEvent.click(screen.getByRole('button', { name: /Import from CV Builder/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Replace' }))
      expect(useTimelineStore.getState().entries).toHaveLength(3)
    })

    it('keeps entries when the CV has no dated items', () => {
      const resume = emptyResume() as Resume
      resume.profile.fullName = 'Only A Name'
      useResumeStore.getState().replace(resume)
      useTimelineStore.setState({ entries: [job('Keep me', '2020-01')] })
      renderApp()
      fireEvent.click(screen.getByRole('button', { name: /Import from CV Builder/ }))
      expect(screen.getByText('No dated roles or studies found in your CV')).toBeInTheDocument()
      expect(useTimelineStore.getState()).toMatchObject({ name: 'Only A Name' })
      expect(useTimelineStore.getState().entries.map((entry) => entry.title)).toEqual(['Keep me'])
    })
  })

  describe('export', () => {
    it('downloads the poster as SVG', async () => {
      useTimelineStore.setState({ name: 'Ada', entries: [job('Engineer', '2020-01')] })
      renderApp()
      fireEvent.click(screen.getByRole('button', { name: /Download SVG/ }))
      expect(downloads).toHaveLength(1)
      expect(downloads[0]!.name).toBe('career-timeline.svg')
      const markup = await downloads[0]!.blob.text()
      expect(markup.startsWith('<?xml')).toBe(true)
      expect(markup).toContain('xmlns="http://www.w3.org/2000/svg"')
      expect(markup).toContain('width="1200"')
      expect(markup).toContain('>Engineer</text>')
      expect(markup).not.toContain('class=')
    })

    it('draws the SVG on a canvas and downloads a PNG', async () => {
      const drawImage = vi.fn()
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function toBlob(this: HTMLCanvasElement, callback: BlobCallback) {
        callback(new Blob([`${this.width}x${this.height}`], { type: 'image/png' }))
      })
      const sources: string[] = []
      class LoadingImage {
        onload: (() => void) | null = null
        onerror: (() => void) | null = null
        set src(value: string) {
          sources.push(value)
          queueMicrotask(() => this.onload?.())
        }
      }
      vi.stubGlobal('Image', LoadingImage)

      useTimelineStore.setState({ entries: [job('Engineer', '2020-01')], size: 'portrait' })
      renderApp()
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Download PNG/ }))
      })

      expect(sources[0]).toMatch(/^data:image\/svg\+xml;charset=utf-8,/)
      expect(decodeURIComponent(sources[0]!)).toContain('>Engineer</text>')
      expect(drawImage).toHaveBeenCalledWith(expect.any(LoadingImage), 0, 0, 1080, 1350)
      expect(downloads).toHaveLength(1)
      expect(downloads[0]!.name).toBe('career-timeline.png')
      expect(await downloads[0]!.blob.text()).toBe('1080x1350')
      expect(screen.getByText('PNG downloaded')).toBeInTheDocument()
    })

    it('reports a failed PNG export', async () => {
      class BrokenImage {
        onload: (() => void) | null = null
        onerror: (() => void) | null = null
        set src(_value: string) {
          queueMicrotask(() => this.onerror?.())
        }
      }
      vi.stubGlobal('Image', BrokenImage)
      useTimelineStore.setState({ entries: [job('Engineer', '2020-01')] })
      renderApp()
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Download PNG/ }))
      })
      expect(downloads).toHaveLength(0)
      expect(screen.getByText('Couldn’t export the PNG')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Download PNG/ })).toBeEnabled()
    })
  })
})
