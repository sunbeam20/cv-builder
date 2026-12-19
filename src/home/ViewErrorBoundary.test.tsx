import { Suspense, lazy } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ViewErrorBoundary } from './ViewErrorBoundary'

function Boom(): never {
  throw new Error('Cannot read properties of undefined')
}

describe('ViewErrorBoundary', () => {
  beforeEach(() => {
    // React logs every caught render error; keep the test output readable.
    vi.spyOn(console, 'error').mockImplementation(() => {})
    window.location.hash = '#/job-tracker'
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders its view when nothing fails', () => {
    render(
      <ViewErrorBoundary name="Job Tracker">
        <p>Board</p>
      </ViewErrorBoundary>,
    )
    expect(screen.getByText('Board')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it("shows a load error instead of a blank page when a tool's code can't be fetched", async () => {
    const Missing = lazy(() =>
      Promise.reject(new TypeError('Failed to fetch dynamically imported module: https://x/assets/JobTrackerApp.js')),
    )
    render(
      <ViewErrorBoundary name="Job Tracker">
        <Suspense fallback={<p>Loading…</p>}>
          <Missing />
        </Suspense>
      </ViewErrorBoundary>,
    )
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByText("Couldn't load Job Tracker")).toBeInTheDocument()
    expect(screen.getByText(/Your saved work is safe/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
  })

  it('shows a generic problem message when a tool crashes while rendering', () => {
    render(
      <ViewErrorBoundary name="Job Tracker">
        <Boom />
      </ViewErrorBoundary>,
    )
    expect(screen.getByText('Job Tracker ran into a problem')).toBeInTheDocument()
  })

  it('lets the user go back to all tools', () => {
    render(
      <ViewErrorBoundary name="Job Tracker">
        <Boom />
      </ViewErrorBoundary>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Back to all tools' }))
    expect(window.location.hash).toBe('#/')
  })
})
