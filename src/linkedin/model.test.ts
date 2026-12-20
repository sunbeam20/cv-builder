import { describe, expect, it } from 'vitest'
import {
  analyseProfile,
  emptyProfile,
  headlineLeft,
  mergeCvIntoProfile,
  parseSkills,
  profileFromResume,
} from './model'
import { emptyResume } from '../lib/helpers'
import { sampleResume } from '../lib/sampleData'
import type { Resume } from '../types'

describe('parseSkills', () => {
  it('splits commas and newlines', () => {
    expect(parseSkills('Figma, Research\nPrototyping')).toEqual(['Figma', 'Research', 'Prototyping'])
  })
})

describe('headlineLeft', () => {
  it('counts remaining characters', () => {
    expect(headlineLeft('abc')).toBe(217)
  })
})

describe('analyseProfile', () => {
  it('scores an empty profile low', () => {
    expect(analyseProfile(emptyProfile()).score).toBe(0)
  })

  it('rewards a complete profile', () => {
    const report = analyseProfile({
      headline: 'Senior Product Designer building fintech design systems',
      about:
        'I design products that people actually enjoy using. I led a redesign that increased signups 30% and reduced support tickets by 40%. I mentored 5 designers.',
      skills: 'Figma, Design systems, User research, Prototyping, Accessibility, HTML, CSS, Analytics, Facilitation',
    })
    expect(report.score).toBeGreaterThanOrEqual(80)
    expect(report.verbs).toContain('led')
    expect(report.quantified).toBeGreaterThanOrEqual(2)
  })
})

describe('profileFromResume', () => {
  it('takes the headline, summary and de-duplicated skills', () => {
    const resume = sampleResume()
    resume.skills.push({ id: 'x', category: 'Again', items: ['React', ' ', 'Figma'] })
    const profile = profileFromResume(resume)
    expect(profile.headline).toBe('Senior Frontend Engineer')
    expect(profile.about).toBe(resume.profile.summary)
    expect(parseSkills(profile.skills).filter((skill) => skill === 'React')).toHaveLength(1)
    expect(parseSkills(profile.skills)).toContain('Figma')
  })

  it('is empty for an empty CV', () => {
    expect(profileFromResume(emptyResume() as Resume)).toEqual(emptyProfile())
  })
})

describe('mergeCvIntoProfile', () => {
  const fromCv = { headline: 'From CV', about: '', skills: 'React' }

  it('keeps fields the CV has nothing for', () => {
    const { profile } = mergeCvIntoProfile({ headline: '', about: 'Mine', skills: '' }, fromCv)
    expect(profile).toEqual({ headline: 'From CV', about: 'Mine', skills: 'React' })
  })

  it('lists only the typed fields that would change', () => {
    expect(mergeCvIntoProfile(emptyProfile(), fromCv).overwrites).toEqual([])
    expect(mergeCvIntoProfile({ headline: 'From CV', about: 'Mine', skills: 'Vue' }, fromCv).overwrites).toEqual([
      'skills',
    ])
  })
})
