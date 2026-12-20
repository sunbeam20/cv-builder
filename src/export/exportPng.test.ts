import { describe, expect, it, vi } from 'vitest'
import { exportPng, revealHiddenAncestors } from './exportPng'

vi.mock('html-to-image', () => ({ toPng: vi.fn(async () => 'data:,') }))

describe('revealHiddenAncestors', () => {
  it('shows hidden ancestors while capturing, then restores them', () => {
    const column = document.createElement('div')
    column.style.display = 'none'
    const page = document.createElement('div')
    column.append(page)
    document.body.append(column)

    const restore = revealHiddenAncestors(page)
    expect(column.style.display).toBe('block')
    restore()
    expect(column.style.display).toBe('none')
    column.remove()
  })
})

describe('exportPng', () => {
  it('fails instead of downloading an empty image', async () => {
    const page = document.createElement('div')
    document.body.append(page)
    // jsdom lays nothing out, so the page measures 0×0 like a hidden column does.
    await expect(exportPng(page, 'Ada Lovelace')).rejects.toThrow(/Switch to Preview/)
    page.remove()
  })
})
