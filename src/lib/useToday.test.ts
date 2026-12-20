import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { localDateKey, useNow, useToday } from './useToday'

afterEach(() => {
  vi.useRealTimers()
})

describe('localDateKey', () => {
  it('uses the local calendar date', () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(localDateKey(new Date(2026, 11, 31, 0, 1))).toBe('2026-12-31')
  })
})

describe('useToday', () => {
  it('rolls over to the new day while the page stays open', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 50))
    const { result, unmount } = renderHook(() => useToday())
    expect(result.current).toBe('2026-12-20')
    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(result.current).toBe('2026-12-21')
    unmount()
  })

  it('refreshes when the tab comes back into view', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 9, 0, 0))
    const { result, unmount } = renderHook(() => useNow())
    const before = result.current
    vi.setSystemTime(new Date(2026, 11, 20, 9, 0, 10))
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current - before).toBe(10_000)
    unmount()
  })
})
