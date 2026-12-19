import { describe, expect, it, beforeEach } from 'vitest'
import { goHome, openTool } from './navigation'

describe('navigation (dev host)', () => {
  beforeEach(() => {
    window.location.hash = '#/'
  })

  it('opens a tool by its registered route in-page', () => {
    openTool('cv')
    expect(window.location.hash).toBe('#/cv-builder')
  })

  it('opens the ATS scanner by its registered route', () => {
    openTool('ats')
    expect(window.location.hash).toBe('#/ats-scanner')
  })

  it('opens the Banner Maker by its registered route', () => {
    openTool('banner')
    expect(window.location.hash).toBe('#/banner-maker')
  })

  it('opens the Portfolio Page by its registered route', () => {
    openTool('portfolio')
    expect(window.location.hash).toBe('#/portfolio')
  })

  it('opens the Hydration Tracker by its registered route', () => {
    openTool('hydrate')
    expect(window.location.hash).toBe('#/hydrate')
  })

  it('opens the Job Tracker by its registered route', () => {
    openTool('jobs')
    expect(window.location.hash).toBe('#/job-tracker')
  })

  it('opens the Mock Interview Booth by its registered route', () => {
    openTool('mock-interview')
    expect(window.location.hash).toBe('#/mock-interview')
  })

  it('opens the Job Ad Decoder by its registered route', () => {
    openTool('job-decoder')
    expect(window.location.hash).toBe('#/job-decoder')
  })

  it('opens the Negotiation Simulator by its registered route', () => {
    openTool('negotiate')
    expect(window.location.hash).toBe('#/negotiate')
  })

  it('opens the Daily Bullet Challenge by its registered route', () => {
    openTool('daily')
    expect(window.location.hash).toBe('#/daily')
  })

  it('opens the Focus Soundscapes by its registered route', () => {
    openTool('sounds')
    expect(window.location.hash).toBe('#/sounds')
  })

  it('falls back to the default app route for unknown slugs', () => {
    openTool('does-not-exist')
    expect(window.location.hash).toBe('#/cv-builder')
  })

  it('goes home on the hub', () => {
    window.location.hash = '#/cv-builder'
    goHome()
    expect(window.location.hash).toBe('#/')
  })
})