import { useEffect, useState } from 'react'
import { readMirrored } from '../lib/crossOrigin'
import type { ProgressItem } from './progress'

const readLocal = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/**
 * The visitor's progress across tools, read once per homepage visit. The readers
 * load after the page so a first visit doesn't download them up front.
 */
export function useProgress(): ProgressItem[] {
  const [items, setItems] = useState<ProgressItem[]>([])
  useEffect(() => {
    let live = true
    import('./progress')
      .then(({ collectProgress }) => {
        if (live) setItems(collectProgress({ readBridged: readMirrored, read: readLocal }))
      })
      .catch(() => {
        // Without the readers there's simply no "Welcome back" panel.
      })
    return () => {
      live = false
    }
  }, [])
  return items
}
