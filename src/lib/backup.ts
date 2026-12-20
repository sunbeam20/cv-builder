import { TOOLS, type ToolId } from '../home/tools'

/**
 * One-file backup and restore of everything Tinker Tools keeps in this browser.
 *
 * Only the keys listed here are read or written. On a shared origin (GitHub Pages
 * serves every project of a user from one origin) localStorage also holds other
 * sites' data, so nothing is ever swept up by prefix or "all keys".
 * `backup.test.ts` fails if a tool adds a storage key without listing it here.
 */

export const BACKUP_FORMAT = 'tinker-tools-backup'
export const BACKUP_VERSION = 1

interface StoredKey {
  key: string
  /** The tool the data belongs to; omitted for hub-wide settings. */
  tool?: ToolId
  /** Label for hub-wide settings that belong to no tool. */
  label?: string
  /** Synced through crossOriginStorage rather than plain localStorage. */
  bridged?: boolean
}

export const BACKUP_KEYS: readonly StoredKey[] = [
  { key: 'cv-builder-v1', tool: 'cv-builder', bridged: true },
  { key: 'job-tracker-v1', tool: 'job-tracker', bridged: true },
  { key: 'ats-scanner-draft-v1', tool: 'ats-scanner' },
  { key: 'portfolio-page-v1', tool: 'web-portfolio' },
  { key: 'cover-letter-v1', tool: 'cover-letter' },
  { key: 'linkedin-optimizer-v1', tool: 'linkedin-optimizer' },
  { key: 'interview-prep-v1', tool: 'interview-prep' },
  { key: 'cv-matcher-v1', tool: 'cv-job-matcher' },
  { key: 'offer-compare-v1', tool: 'offer-compare' },
  { key: 'mock-interview-v1', tool: 'mock-interview' },
  { key: 'job-decoder-v1', tool: 'job-decoder' },
  { key: 'negotiation-sim-v1', tool: 'negotiation-sim' },
  { key: 'bullet-challenge-v1', tool: 'bullet-challenge' },
  { key: 'career-timeline-v1', tool: 'career-timeline' },
  { key: 'banner-maker-v1', tool: 'banner-maker' },
  { key: 'email-signature-v1', tool: 'email-signature' },
  { key: 'seo-preview-v1', tool: 'seo-preview' },
  { key: 'hydration.v1.entries', tool: 'hydration-tracker' },
  { key: 'hydration.v1.target', tool: 'hydration-tracker' },
  { key: 'hydration.v1.goal', tool: 'hydration-tracker' },
  { key: 'habit-tracker-v1', tool: 'habit-tracker' },
  { key: 'sleep-tracker-v1', tool: 'sleep-tracker' },
  { key: 'medicine-reminder-v1', tool: 'medicine-reminder' },
  { key: 'mood-journal-v1', tool: 'mood-journal' },
  { key: 'workout-logger-v1', tool: 'workout-logger' },
  { key: 'focus-timer-v1', tool: 'focus-timer' },
  { key: 'soundscapes-v1', tool: 'soundscapes' },
  { key: 'kanban-board-v1', tool: 'kanban-board' },
  { key: 'markdown-notes-v1', tool: 'markdown-notes' },
  { key: 'invoice-generator-v1', tool: 'invoice-generator' },
  { key: 'expense-splitter-v1', tool: 'split-bill' },
  { key: 'hub-prefs-v1', label: 'Favourite and recent tools' },
  { key: 'theme-v1', label: 'Theme' },
]

const KEY_INFO = new Map(BACKUP_KEYS.map((entry) => [entry.key, entry]))

/** The CV Builder keeps the AI settings, API key included, in its saved state. */
const AI_KEY_HOLDER = 'cv-builder-v1'

export interface BackupFile {
  format: typeof BACKUP_FORMAT
  version: number
  exportedAt: string
  /** Stored values exactly as the tools saved them (JSON strings). */
  data: Record<string, string>
}

/** How the backup reads and writes storage; the app wires localStorage and the bridge. */
export interface BackupStorage {
  read: (key: string, bridged: boolean) => string | null
  write: (key: string, value: string, bridged: boolean) => void | Promise<void>
  remove: (key: string, bridged: boolean) => void | Promise<void>
}

const labelFor = (entry: StoredKey): string =>
  entry.label ?? TOOLS.find((tool) => tool.id === entry.tool)?.name ?? entry.key

/** Tools with saved work in a backup, and hub-wide settings, each named once in list order. */
export function backupContents(backup: Pick<BackupFile, 'data'>): { tools: string[]; settings: string[] } {
  const present = BACKUP_KEYS.filter((entry) => entry.key in backup.data)
  const names = (entries: StoredKey[]) => [...new Set(entries.map(labelFor))]
  return {
    tools: names(present.filter((entry) => entry.tool)),
    settings: names(present.filter((entry) => !entry.tool)),
  }
}

/** Read every listed key that has data. The AI API key is blanked: backups get shared. */
export function collectBackup(storage: Pick<BackupStorage, 'read'>, now: Date = new Date()): BackupFile {
  const data: Record<string, string> = {}
  for (const { key, bridged = false } of BACKUP_KEYS) {
    const value = storage.read(key, bridged)
    if (value == null) continue
    data[key] = key === AI_KEY_HOLDER ? setAiKey(value, '') : value
  }
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), data }
}

/** "A, B and C", or "A, B, C and 4 more" past `max` names. */
export function listNames(names: readonly string[], max = 3): string {
  if (names.length <= 1) return names[0] ?? ''
  if (names.length > max) return `${names.slice(0, max).join(', ')} and ${names.length - max} more`
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** Named by the local date, so a backup made just after midnight isn't dated the day before. */
export function backupFilename(backup: BackupFile): string {
  const date = new Date(backup.exportedAt)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `tinker-tools-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`
}

export type ParsedBackup = { ok: true; backup: BackupFile } | { ok: false; error: string }

const NOT_A_BACKUP = "This file isn't a Tinker Tools backup."

/** Validate a backup file's text. Unknown keys are dropped, never written. */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: NOT_A_BACKUP }
  }
  if (!raw || typeof raw !== 'object') return { ok: false, error: NOT_A_BACKUP }
  const file = raw as Partial<BackupFile>
  if (file.format !== BACKUP_FORMAT || typeof file.version !== 'number') {
    return { ok: false, error: NOT_A_BACKUP }
  }
  if (file.version > BACKUP_VERSION) {
    return { ok: false, error: 'This backup comes from a newer version of Tinker Tools. Reload the page and try again.' }
  }
  if (!file.data || typeof file.data !== 'object' || Array.isArray(file.data)) {
    return { ok: false, error: NOT_A_BACKUP }
  }

  const data: Record<string, string> = {}
  for (const [key, value] of Object.entries(file.data)) {
    if (!KEY_INFO.has(key) || typeof value !== 'string') continue
    try {
      JSON.parse(value)
    } catch {
      return { ok: false, error: 'This backup file is damaged, so nothing was restored.' }
    }
    data[key] = value
  }
  if (Object.keys(data).length === 0) {
    return { ok: false, error: "This backup doesn't contain any Tinker Tools data." }
  }

  const exportedAt = typeof file.exportedAt === 'string' ? file.exportedAt : ''
  return { ok: true, backup: { format: BACKUP_FORMAT, version: file.version, exportedAt, data } }
}

/**
 * Replace the data of each tool (or setting) the backup holds, leaving every
 * other tool's data alone. A tool in the backup is replaced whole, so its keys
 * missing from the backup are cleared. The AI API key already in this browser
 * is kept, since backups never carry one.
 */
export async function restoreBackup(backup: Pick<BackupFile, 'data'>, storage: BackupStorage): Promise<void> {
  const owner = (entry: StoredKey) => entry.tool ?? entry.key
  const restoring = new Set(BACKUP_KEYS.filter((entry) => entry.key in backup.data).map(owner))
  for (const entry of BACKUP_KEYS) {
    if (!restoring.has(owner(entry))) continue
    const { key, bridged = false } = entry
    const value = backup.data[key]
    if (value == null) {
      await storage.remove(key, bridged)
      continue
    }
    if (key === AI_KEY_HOLDER) {
      const currentKey = aiKeyOf(storage.read(key, bridged))
      await storage.write(key, currentKey ? setAiKey(value, currentKey) : value, bridged)
      continue
    }
    await storage.write(key, value, bridged)
  }
}

interface PersistedWithAi {
  state?: { ai?: { apiKey?: unknown } }
}

function aiKeyOf(raw: string | null): string {
  if (!raw) return ''
  try {
    const key = (JSON.parse(raw) as PersistedWithAi).state?.ai?.apiKey
    return typeof key === 'string' ? key : ''
  } catch {
    return ''
  }
}

function setAiKey(raw: string, apiKey: string): string {
  try {
    const parsed = JSON.parse(raw) as PersistedWithAi
    if (!parsed.state?.ai || typeof parsed.state.ai !== 'object') return raw
    parsed.state.ai.apiKey = apiKey
    return JSON.stringify(parsed)
  } catch {
    return raw
  }
}
