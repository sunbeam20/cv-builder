import { describe, expect, it } from 'vitest'
import { emptyResume } from '../lib/helpers'
import type { Resume } from '../types'
import { collectProgress, type ProgressSources } from './progress'

const persisted = (state: unknown) => JSON.stringify({ state, version: 1 })

function sources(bridged: Record<string, string> = {}, local: Record<string, string> = {}): ProgressSources {
  return { readBridged: (key) => bridged[key] ?? null, read: (key) => local[key] ?? null }
}

describe('collectProgress', () => {
  it('is empty on a first visit', () => {
    expect(collectProgress(sources())).toEqual([])
  })

  it("leaves out a CV that hasn't been started", () => {
    expect(collectProgress(sources({ 'cv-builder-v1': persisted({ resume: emptyResume() }) }))).toEqual([])
  })

  it('shows how complete a started CV is', () => {
    const resume = emptyResume() as Resume
    resume.profile.fullName = 'Ada Lovelace'
    const [item] = collectProgress(sources({ 'cv-builder-v1': persisted({ resume }) }))
    expect(item).toMatchObject({ id: 'cv', slug: 'cv', label: 'CV complete' })
    expect(item.value).toMatch(/^\d+%$/)
  })

  it('counts tracked applications and interviews', () => {
    const applications = [{ status: 'applied' }, { status: 'interview' }, { status: 'interview' }]
    expect(collectProgress(sources({ 'job-tracker-v1': persisted({ applications }) }))).toEqual([
      { id: 'jobs', slug: 'jobs', value: '3', label: 'applications · 2 interviewing' },
    ])
    expect(collectProgress(sources({ 'job-tracker-v1': persisted({ applications: [{ status: 'applied' }] }) }))).toEqual([
      { id: 'jobs', slug: 'jobs', value: '1', label: 'application tracked' },
    ])
  })

  it("shows the best negotiation, or how many were played when every offer was pulled", () => {
    const results = [{ gainPct: 8.4 }, { gainPct: 13.2 }, { rescinded: true, gainPct: 40 }]
    expect(collectProgress(sources({}, { 'negotiation-sim-v1': persisted({ results }) }))).toEqual([
      { id: 'negotiate', slug: 'negotiate', value: '+13%', label: 'best negotiation' },
    ])
    expect(collectProgress(sources({}, { 'negotiation-sim-v1': persisted({ results: [{ rescinded: true }] }) }))).toEqual([
      { id: 'negotiate', slug: 'negotiate', value: '1', label: 'negotiation practised' },
    ])
  })

  it('skips damaged data without hiding the rest', () => {
    const applications = [{ status: 'applied' }]
    const items = collectProgress(
      sources({
        'cv-builder-v1': '{"state":',
        'job-tracker-v1': persisted({ applications }),
      }),
    )
    expect(items.map((item) => item.id)).toEqual(['jobs'])
  })

  it('keeps going when a reader throws', () => {
    const items = collectProgress(sources(), [
      () => {
        throw new Error('odd data')
      },
      () => ({ id: 'x', slug: 'x', value: '1', label: 'thing' }),
    ])
    expect(items.map((item) => item.id)).toEqual(['x'])
  })
})
