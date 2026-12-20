import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEY, useLinkedinStore } from './store'
import { emptyProfile } from './model'

beforeEach(() => {
  localStorage.clear()
  useLinkedinStore.setState({ profile: emptyProfile() })
})

describe('linkedin store', () => {
  it('saves the profile under its backup key', () => {
    expect(STORAGE_KEY).toBe('linkedin-optimizer-v1')
    useLinkedinStore.getState().patchProfile({ about: 'I build things.' })
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(saved.state.profile).toEqual({ headline: '', about: 'I build things.', skills: '' })
  })

  it('restores a saved profile, ignoring malformed fields', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { profile: { headline: 'Saved headline', about: 42 } }, version: 1 }),
    )
    await useLinkedinStore.persist.rehydrate()
    expect(useLinkedinStore.getState().profile).toEqual({ headline: 'Saved headline', about: '', skills: '' })
  })
})
