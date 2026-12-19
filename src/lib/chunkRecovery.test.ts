import { describe, expect, it, vi } from 'vitest'
import { installChunkRecovery, isChunkLoadError, reloadOnce } from './chunkRecovery'

const memoryStore = () => {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  }
}

describe('isChunkLoadError', () => {
  it.each([
    'Failed to fetch dynamically imported module: https://x/assets/JobTrackerApp-x0VMMcDY.js', // Chrome
    'error loading dynamically imported module: https://x/assets/a.js', // Firefox
    'Importing a module script failed.', // Safari
    'Unable to preload CSS for /assets/a.css', // Vite CSS preload
  ])('recognises %s', (message) => {
    expect(isChunkLoadError(new TypeError(message))).toBe(true)
  })

  it('ignores ordinary errors', () => {
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false)
    expect(isChunkLoadError(undefined)).toBe(false)
  })
})

describe('reloadOnce', () => {
  it('reloads the first time', () => {
    const reload = vi.fn()
    expect(reloadOnce(reload, memoryStore(), 1_000_000)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does not reload again within 30 seconds, so a missing file cannot loop', () => {
    const reload = vi.fn()
    const store = memoryStore()
    reloadOnce(reload, store, 1_000_000)
    expect(reloadOnce(reload, store, 1_000_000 + 29_000)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('reloads again once the 30 seconds have passed', () => {
    const reload = vi.fn()
    const store = memoryStore()
    reloadOnce(reload, store, 1_000_000)
    expect(reloadOnce(reload, store, 1_000_000 + 31_000)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('never reloads without session storage, since it could not stop a loop', () => {
    const reload = vi.fn()
    expect(reloadOnce(reload, null)).toBe(false)
    const throwing = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {},
    }
    expect(reloadOnce(reload, throwing)).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})

describe('installChunkRecovery', () => {
  it('listens for Vite preload errors', () => {
    const addEventListener = vi.fn()
    installChunkRecovery({ addEventListener } as unknown as Window)
    expect(addEventListener).toHaveBeenCalledWith('vite:preloadError', expect.any(Function))
  })
})
