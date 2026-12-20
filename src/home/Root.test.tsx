import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { Root } from './Root'
import { useResumeStore } from '../store/resumeStore'

// Role queries over a whole tool's page are slow in jsdom; look elements up directly.
const find = (selector: string) =>
  waitFor(
    () => {
      const element = document.querySelector(selector)
      if (!element) throw new Error(`${selector} not rendered yet. Page: ${document.body.textContent?.slice(0, 200)}`)
      return element
    },
    { timeout: 15_000 },
  )

afterEach(() => {
  cleanup()
  act(() => useResumeStore.getState().closeAiSettings())
  window.location.hash = '#/'
})

describe('Root', () => {
  // One Root render per file: a tool's async work disturbs a second render in jsdom.
  it('opens AI settings from tools other than the CV Builder', { timeout: 30_000 }, async () => {
    window.location.hash = '#/cover-letter'
    render(<Root />)
    await find('h1')
    act(() => useResumeStore.getState().openAiSettings())
    expect(await find('[role="dialog"][aria-label="AI settings"]')).toBeInTheDocument()
  })
})
