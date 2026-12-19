// @vitest-environment-options {"url": "https://sunbeam20.github.io/cv-builder/"}
import { describe, expect, it, beforeEach, vi } from 'vitest'
import { goHome, openTool } from './navigation'

// Simulate the GitHub Pages build (base '/cv-builder/') on a production hostname.
vi.mock('../lib/deploy', () => ({ servedFromSubPath: () => true }))

describe('navigation (sub-path deploy, e.g. GitHub Pages)', () => {
  beforeEach(() => {
    window.location.hash = '#/'
  })

  it('runs on a non-dev host', () => {
    expect(window.location.hostname).toBe('sunbeam20.github.io')
  })

  it('opens a tool in-page instead of jumping to a tool subdomain', () => {
    openTool('ats')
    expect(window.location.hash).toBe('#/ats-scanner')
    expect(window.location.href).toBe('https://sunbeam20.github.io/cv-builder/#/ats-scanner')
  })

  it('goes home in-page', () => {
    window.location.hash = '#/cv-builder'
    goHome()
    expect(window.location.hash).toBe('#/')
  })
})
