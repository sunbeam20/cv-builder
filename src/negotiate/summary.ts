/**
 * Dependency-free pieces of the Negotiation Simulator that other parts of the
 * hub may want without loading the engine or the store.
 */

export const STORAGE_KEY = 'negotiation-sim-v1'

export interface NegotiationSummary {
  /** Finished games in the saved history. */
  games: number
  /** Best gain in percent (11 means +11%) across games that ended with an offer, or null if none did. */
  bestGainPct: number | null
}

type ReadableStorage = Pick<Storage, 'getItem'>

const defaultStorage = (): ReadableStorage | undefined =>
  typeof localStorage === 'undefined' ? undefined : localStorage

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Reads the persisted history without touching the store. Returns null when
 * nothing usable is saved (missing key, bad JSON, unexpected shape, or storage
 * that throws); otherwise counts games and finds the best gain.
 */
export function readNegotiationSummary(
  storage: ReadableStorage | undefined = defaultStorage(),
): NegotiationSummary | null {
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !isRecord(parsed.state)) return null
    const results = parsed.state.results
    if (!Array.isArray(results)) return null

    let games = 0
    let bestGainPct: number | null = null
    for (const entry of results) {
      if (!isRecord(entry)) continue
      games += 1
      if (entry.rescinded === true) continue
      const pct = entry.gainPct
      if (typeof pct !== 'number' || !Number.isFinite(pct)) continue
      bestGainPct = bestGainPct === null ? pct : Math.max(bestGainPct, pct)
    }
    return { games, bestGainPct }
  } catch {
    return null
  }
}
