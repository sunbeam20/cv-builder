/**
 * Recovery for lazily-loaded code that fails to download.
 *
 * Every deploy renames the code files, so a page opened before a deploy asks for
 * files that no longer exist the first time it opens a tool or runs an export. A
 * dropped connection or a brief host error looks the same. Reloading once picks
 * up the current files; if that already happened moments ago, we stop and let
 * the error show instead, so a file that is really missing can't loop.
 */

const RELOAD_KEY = 'tinker:chunk-reload-at'
const RELOAD_WINDOW_MS = 30_000

const CHUNK_ERROR =
  /dynamically imported module|Importing a module script failed|Unable to preload CSS|error loading dynamically imported module/i

/** True for the errors browsers raise when a lazily-loaded file can't be fetched. */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return CHUNK_ERROR.test(message)
}

type ReloadStore = Pick<Storage, 'getItem' | 'setItem'>

/**
 * Reload the page unless we already did so in the last 30 seconds.
 * Returns whether a reload was started. If session storage is unavailable we
 * can't guard against a loop, so we don't reload at all.
 */
export function reloadOnce(
  reload: () => void = () => window.location.reload(),
  store: ReloadStore | null = safeSessionStorage(),
  now: number = Date.now(),
): boolean {
  if (!store) return false
  try {
    const last = Number(store.getItem(RELOAD_KEY) ?? 0) || 0
    if (now - last < RELOAD_WINDOW_MS) return false
    store.setItem(RELOAD_KEY, String(now))
  } catch {
    return false
  }
  reload()
  return true
}

function safeSessionStorage(): ReloadStore | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

/**
 * Vite fires `vite:preloadError` whenever a dynamic import (or its CSS) fails,
 * whether a tool is opening or an export button was clicked.
 */
export function installChunkRecovery(target: Pick<Window, 'addEventListener'> = window): void {
  target.addEventListener('vite:preloadError', () => {
    reloadOnce()
  })
}
