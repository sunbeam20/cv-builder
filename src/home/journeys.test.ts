import { describe, expect, it } from 'vitest'
import { JOURNEYS, JOURNEY_BY_ID, journeyProgress, stepOf } from './journeys'
import { TOOL_BY_SLUG } from './tools'
import { TOOL_VIEWS } from './toolViews'

describe('JOURNEYS', () => {
  it('only sends people to live tools that have a view', () => {
    for (const journey of JOURNEYS) {
      for (const step of journey.steps) {
        const tool = TOOL_BY_SLUG.get(step.slug)
        expect(tool, `${journey.id} → ${step.slug}`).toBeDefined()
        expect(tool?.status).toBe('live')
        expect(TOOL_VIEWS[tool!.id], `${step.slug} has no view`).toBeDefined()
      }
    }
  })

  it('never repeats a tool within one path', () => {
    for (const journey of JOURNEYS) {
      const slugs = journey.steps.map((step) => step.slug)
      expect(new Set(slugs).size).toBe(slugs.length)
    }
  })
})

describe('journeyProgress', () => {
  const jobHunt = JOURNEY_BY_ID.get('job-hunt')!

  it('starts at step one', () => {
    expect(journeyProgress(jobHunt, [])).toEqual({ done: [false, false, false, false], doneCount: 0, nextIndex: 0 })
  })

  it('ticks off opened tools in any order and points at the first one left', () => {
    expect(journeyProgress(jobHunt, ['ats', 'kanban', 'cv'])).toEqual({
      done: [true, true, false, false],
      doneCount: 2,
      nextIndex: 2,
    })
    expect(journeyProgress(jobHunt, ['jobs']).nextIndex).toBe(0)
  })

  it('has no next step once everything is done', () => {
    const all = jobHunt.steps.map((step) => step.slug)
    expect(journeyProgress(jobHunt, all)).toMatchObject({ doneCount: 4, nextIndex: null })
  })
})

describe('stepOf', () => {
  const interview = JOURNEY_BY_ID.get('interview')!

  it('finds the step and the one after it', () => {
    expect(stepOf(interview, 'job-decoder')).toEqual({ index: 0, next: interview.steps[1] })
    expect(stepOf(interview, 'mock-interview')).toEqual({ index: 2, next: null })
  })

  it('is null for a tool outside the path', () => {
    expect(stepOf(interview, 'kanban')).toBeNull()
  })
})
