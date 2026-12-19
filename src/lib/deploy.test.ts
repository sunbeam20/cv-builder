import { describe, expect, it } from 'vitest'
import { servedFromSubPath } from './deploy'

describe('servedFromSubPath', () => {
  it('is false when the site owns the whole origin', () => {
    expect(servedFromSubPath('/')).toBe(false)
  })

  it('is true for a project-site sub-path', () => {
    expect(servedFromSubPath('/cv-builder/')).toBe(true)
  })

  it('is false in the test build, which uses the default base', () => {
    expect(servedFromSubPath()).toBe(false)
  })
})
