import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEY, readJobDecoderSummary, useJobDecoderStore } from './store'

const storageWith = (value: string | null) => ({ getItem: (key: string) => (key === STORAGE_KEY ? value : null) })

beforeEach(() => {
  localStorage.clear()
  useJobDecoderStore.setState({ text: '' })
})

describe('useJobDecoderStore', () => {
  it('persists only the pasted text under the versioned key', () => {
    useJobDecoderStore.getState().setText('Senior Engineer')
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(STORAGE_KEY).toBe('job-decoder-v1')
    expect(saved).toEqual({ state: { text: 'Senior Engineer' }, version: 1 })
  })

  it('clears the text', () => {
    useJobDecoderStore.getState().setText('Something')
    useJobDecoderStore.getState().clear()
    expect(useJobDecoderStore.getState().text).toBe('')
  })

  it('ignores a malformed saved value on rehydrate', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { text: 42 }, version: 1 }))
    useJobDecoderStore.setState({ text: 'kept' })
    await useJobDecoderStore.persist.rehydrate()
    expect(useJobDecoderStore.getState().text).toBe('kept')
  })
})

describe('readJobDecoderSummary', () => {
  it('returns null when nothing is saved', () => {
    expect(readJobDecoderSummary(storageWith(null))).toBeNull()
  })

  it('reports whether an ad has been decoded', () => {
    expect(readJobDecoderSummary(storageWith(JSON.stringify({ state: { text: 'An ad' }, version: 1 })))).toEqual({ decoded: true })
    expect(readJobDecoderSummary(storageWith(JSON.stringify({ state: { text: '   ' }, version: 1 })))).toEqual({ decoded: false })
  })

  it.each(['not json', '"a string"', 'null', '{}', '{"state":null}', '{"state":{"text":7}}'])(
    'returns null for malformed data: %s',
    (raw) => {
      expect(readJobDecoderSummary(storageWith(raw))).toBeNull()
    },
  )

  it('returns null when storage throws or is missing', () => {
    const throwing = {
      getItem: () => {
        throw new Error('denied')
      },
    }
    expect(readJobDecoderSummary(throwing)).toBeNull()
    expect(readJobDecoderSummary(null)).toBeNull()
  })

  it('reads localStorage by default', () => {
    useJobDecoderStore.getState().setText('Saved ad')
    expect(readJobDecoderSummary()).toEqual({ decoded: true })
  })
})
