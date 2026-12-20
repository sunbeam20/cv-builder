import { describe, expect, it } from 'vitest'
import { extractKeywords, hasKeyword, matchResumeToJob, matchTextToJob, resumeAtsText, resumePlainText, tokenize, wordSet } from './match'
import { analyzeAts } from './ats'
import { emptyResume } from './helpers'
import { sampleResume } from './sampleData'
import type { Resume } from '../types'

describe('tokenize', () => {
  it('keeps meaningful terms and drops stopwords', () => {
    const words = tokenize('We are looking for a Senior React engineer with SQL and the ability to lead')
    expect(words).toContain('react')
    expect(words).toContain('sql')
    expect(words).toContain('senior')
    expect(words).not.toContain('the')
    expect(words).not.toContain('we')
    expect(words).not.toContain('for')
  })

  it('recognizes short technical terms', () => {
    expect(tokenize('Experience with C++ and C#, API design')).toContain('c++')
    expect(tokenize('Experience with C++ and C#, API design')).toContain('c#')
    expect(tokenize('Experience with C++ and C#, API design')).toContain('api')
  })

  it('returns an empty array for empty input', () => {
    expect(tokenize('')).toEqual([])
    expect(tokenize('   ')).toEqual([])
  })
})

describe('extractKeywords', () => {
  it('ranks more frequent keywords first', () => {
    const keywords = extractKeywords('react react react typescript typescript docker', 10)
    expect(keywords[0]).toBe('react')
    expect(keywords).toContain('typescript')
    expect(keywords).toContain('docker')
  })

  it('respects the maxKeywords limit', () => {
    const keywords = extractKeywords('one two three four five six seven eight nine ten eleven twelve', 5)
    expect(keywords.length).toBeLessThanOrEqual(5)
  })
})

describe('resumePlainText', () => {
  it('flattens all sections into a single string', () => {
    const resume = sampleResume()
    const text = resumePlainText(resume).toLowerCase()
    expect(text).toContain('jordan aver')
    expect(text).toContain('react')
    expect(text).toContain('typescript')
    expect(text).toContain('northwind')
    expect(text).toContain('university of texas')
  })
})

describe('matchResumeToJob', () => {
  it('reports matched keywords from the sample resume', () => {
    const report = matchResumeToJob(
      sampleResume(),
      'Senior Frontend Engineer with React, TypeScript, and accessibility experience',
    )
    expect(report.matched).toContain('react')
    expect(report.matched).toContain('typescript')
    expect(report.matched).toContain('accessibility')
    expect(report.score).toBeGreaterThan(0)
  })

  it('flags keywords missing from the resume', () => {
    const report = matchResumeToJob(sampleResume(), 'GraphQL, Docker and Kubernetes are a must')
    expect(report.missing).toContain('graphql')
    expect(report.missing).toContain('docker')
    expect(report.missing).toContain('kubernetes')
  })

  it('includes extra keywords provided by the user', () => {
    const report = matchResumeToJob(
      sampleResume(),
      'Frontend engineer',
      ['react', 'microservices', 'graphql'],
    )
    expect(report.keywords).toContain('microservices')
    expect(report.matched).toContain('react')
    expect(report.missing).toContain('graphql')
  })

  it('handles an empty resume and empty description', () => {
    const report = matchResumeToJob(emptyResume() as Resume, '')
    expect(report.keywords).toEqual([])
    expect(report.score).toBe(0)
  })

  it('computes a 100% score when everything is covered', () => {
    const resume = sampleResume()
    const report = matchResumeToJob(resume, 'Frontend React engineer with TypeScript')
    const targeted = tokenize('Frontend React engineer with TypeScript')
    expect(report.missing.length).toBe(0)
    expect(report.score).toBe(100)
    expect(report.score).toBe(Math.round((targeted.filter((k) => resumePlainText(resume).toLowerCase().includes(k)).length / targeted.length) * 100))
  })
})
describe('whole-word keyword matching', () => {
  it('does not count a keyword found inside a longer word', () => {
    const report = matchTextToJob('Built email templates in JavaScript and HTML a while ago.', '', [
      'java',
      'go',
      'ai',
      'ml',
      'ui',
      'javascript',
    ])
    expect(report.matched).toEqual(['javascript'])
    expect(report.missing).toEqual(['java', 'go', 'ai', 'ml', 'ui'])
  })

  it('treats plurals and hyphenated parts as the same word', () => {
    const words = wordSet('Designed REST APIs with front-end teams; mentored engineers.')
    expect(hasKeyword(words, 'api')).toBe(true)
    expect(hasKeyword(words, 'apis')).toBe(true)
    expect(hasKeyword(words, 'front-end')).toBe(true)
    expect(hasKeyword(words, 'frontend')).toBe(false)
    expect(hasKeyword(words, 'engineer')).toBe(true)
    expect(hasKeyword(words, 'end')).toBe(true)
  })

  it('still finds punctuated terms like c++ and node.js', () => {
    const report = matchTextToJob('Services in C++ and Node.js.', '', ['c++', 'node.js', 'c#'])
    expect(report.matched).toEqual(['c++', 'node.js'])
  })
})

describe('resumeAtsText', () => {
  it('lays the CV out like the document: name first, headings, bullets', () => {
    const resume = sampleResume()
    const lines = resumeAtsText(resume).split('\n')
    expect(lines[0]).toBe(resume.profile.fullName)
    expect(lines).toContain('Experience')
    expect(lines).toContain('Education')
    expect(lines).toContain('Skills')
    expect(lines.filter((line) => line.startsWith('- ')).length).toBeGreaterThan(3)
  })

  it('leaves out hidden sections', () => {
    const resume = { ...sampleResume(), hiddenSections: ['skills' as const] }
    expect(resumeAtsText(resume).split('\n')).not.toContain('Skills')
  })

  it('scores the sample CV as well as pasting the same CV would', () => {
    const resume = sampleResume()
    const laidOut = analyzeAts(resumeAtsText(resume)).score
    expect(laidOut).toBeGreaterThan(analyzeAts(resumePlainText(resume)).score)
    expect(laidOut).toBeGreaterThanOrEqual(85)
  })
})
