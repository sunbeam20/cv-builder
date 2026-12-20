import { describe, expect, it } from 'vitest'
import {
  emptyLetter,
  emptySender,
  fillTemplate,
  letterIsBlank,
  letterTitle,
  letterWordCount,
  prefillSender,
  renderLetter,
  senderFromProfile,
  senderHasContent,
  sortLetters,
} from './model'
import { sampleResume } from '../lib/sampleData'

const letter = () => ({
  ...emptyLetter(),
  company: 'Acme',
  jobTitle: 'Engineer',
  hiringManager: 'Alex',
  opening: 'I am keen to join {company} as a {jobTitle}.',
  body: 'Body paragraph.',
})

describe('fillTemplate', () => {
  it('substitutes job title and company', () => {
    expect(fillTemplate('{jobTitle} at {company}', { jobTitle: 'Dev', company: 'Acme' })).toBe('Dev at Acme')
  })

  it('falls back to friendly defaults', () => {
    expect(fillTemplate('{jobTitle} / {company}', { jobTitle: '', company: '' })).toBe('this role / your company')
  })
})

describe('renderLetter', () => {
  it('assembles a letter with greeting and signature', () => {
    const text = renderLetter(letter())
    expect(text).toContain('Dear Alex,')
    expect(text).toContain('I am keen to join Acme as a Engineer.')
    expect(text).toContain('Sincerely,')
  })

  it('defaults the greeting when no manager is set', () => {
    expect(renderLetter(emptyLetter())).toContain('Dear Hiring Manager,')
  })
})

describe('letter style defaults', () => {
  it('defaults to sans, an accent colour and a margin', () => {
    const letter = emptyLetter()
    expect(letter.font).toBe('sans')
    expect(letter.accent).toMatch(/^#/)
    expect(letter.margin).toBeGreaterThan(0)
  })
})

describe('letterTitle / wordCount / sortLetters', () => {
  it('builds a readable title', () => {
    expect(letterTitle(letter())).toBe('Engineer · Acme')
    expect(letterTitle(emptyLetter())).toBe('Untitled letter')
  })

  it('counts words in the rendered letter', () => {
    expect(letterWordCount(letter())).toBeGreaterThan(10)
  })

  it('sorts by most recently updated', () => {
    const a = { ...letter(), id: 'a', updatedAt: '2026-01-01T00:00:00.000Z' }
    const b = { ...letter(), id: 'b', updatedAt: '2026-02-01T00:00:00.000Z' }
    expect(sortLetters([a, b]).map((item) => item.id)).toEqual(['b', 'a'])
  })
})

describe('sender prefill', () => {
  const signed = (name: string, updatedAt: string) => ({
    ...emptyLetter(),
    sender: { ...emptySender(), name, email: `${name.toLowerCase()}@mail.com` },
    updatedAt,
  })
  const profile = { ...sampleResume().profile, fullName: 'Jordan Avery', email: 'jordan@cv.com' }

  it('maps the CV profile to a sender', () => {
    expect(senderFromProfile(profile)).toEqual({
      name: 'Jordan Avery',
      email: 'jordan@cv.com',
      phone: profile.phone,
      location: profile.location,
      links: [],
    })
  })

  it('prefers the shared last sender, then the newest signed letter, then the CV', () => {
    const letters = [signed('Old', '2026-01-01T00:00:00.000Z'), signed('New', '2026-02-01T00:00:00.000Z')]
    const cv = senderFromProfile(profile)
    expect(prefillSender(letters, { ...emptySender(), name: 'Shared' }, cv).name).toBe('Shared')
    expect(prefillSender(letters, emptySender(), cv).name).toBe('New')
    expect(prefillSender([emptyLetter()], emptySender(), cv).name).toBe('Jordan Avery')
    expect(prefillSender([emptyLetter()], emptySender())).toEqual(emptySender())
  })

  it('returns a copy, not the stored sender', () => {
    const shared = { ...emptySender(), name: 'Shared', links: ['site.dev'] }
    const next = prefillSender([], shared)
    expect(next).toEqual(shared)
    expect(next).not.toBe(shared)
    expect(next.links).not.toBe(shared.links)
  })

  it('treats a letter as blank until something is written or signed', () => {
    expect(letterIsBlank(emptyLetter())).toBe(true)
    expect(letterIsBlank({ ...emptyLetter(), body: 'Hi' })).toBe(false)
    expect(letterIsBlank({ ...emptyLetter(), sender: { ...emptySender(), phone: '123' } })).toBe(false)
    expect(senderHasContent(emptySender())).toBe(false)
  })
})
