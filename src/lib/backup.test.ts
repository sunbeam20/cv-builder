import { describe, expect, it } from 'vitest'
import {
  BACKUP_FORMAT,
  BACKUP_KEYS,
  backupContents,
  backupFilename,
  collectBackup,
  listNames,
  parseBackup,
  restoreBackup,
  type BackupStorage,
} from './backup'

/** In-memory stand-in for localStorage + the bridge, keyed by `bridged:key`. */
function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  const id = (key: string, bridged: boolean) => `${bridged ? 'b' : 'l'}:${key}`
  const storage: BackupStorage = {
    read: (key, bridged) => data.get(id(key, bridged)) ?? null,
    write: (key, value, bridged) => void data.set(id(key, bridged), value),
    remove: (key, bridged) => void data.delete(id(key, bridged)),
  }
  return { storage, data }
}

const cvState = (apiKey: string) =>
  JSON.stringify({ state: { resume: { name: 'Ada' }, ai: { endpoint: 'https://api.example.com', apiKey } }, version: 7 })

describe('storage key coverage', () => {
  // Every storage key a tool declares must be in the backup, or that tool's data
  // would silently be left out (and wiped on restore).
  const sources = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'], {
    query: '?raw',
    import: 'default',
    eager: true,
  })
  // sessionStorage flags: the reload guard and the after-restore notice
  const NOT_TOOL_DATA = new Set(['tinker:chunk-reload-at', 'tinker:backup-restored'])

  it('lists every key the tools store', () => {
    const declared = new Set<string>()
    for (const source of Object.values(sources)) {
      for (const match of source.matchAll(/\b[A-Z_]*KEY\s*=\s*['"]([^'"]+)['"]/g)) declared.add(match[1])
      if (source.includes('persist(')) {
        for (const match of source.matchAll(/\bname:\s*['"]([^'"]+)['"]/g)) declared.add(match[1])
      }
    }
    const listed = new Set(BACKUP_KEYS.map((entry) => entry.key))
    const missing = [...declared].filter((key) => !listed.has(key) && !NOT_TOOL_DATA.has(key))
    expect(declared.size).toBeGreaterThan(20)
    expect(missing).toEqual([])
  })
})

describe('collectBackup', () => {
  it('reads only listed keys, bridged ones through the bridge', () => {
    const { storage } = memoryStorage({
      'b:cv-builder-v1': cvState(''),
      'l:markdown-notes-v1': '{"state":{"notes":[]},"version":1}',
      'l:portfolio-site-settings': '{"theme":"dark"}', // another site on the same origin
      'l:cv-builder-v1': '{"legacy":true}', // wrong channel for a bridged key
    })
    const backup = collectBackup(storage, new Date('2026-12-20T10:00:00Z'))
    expect(backup.format).toBe(BACKUP_FORMAT)
    expect(backup.exportedAt).toBe('2026-12-20T10:00:00.000Z')
    expect(Object.keys(backup.data).sort()).toEqual(['cv-builder-v1', 'markdown-notes-v1'])
    expect(backup.data['cv-builder-v1']).toBe(cvState(''))
  })

  it('leaves the AI API key out of the file', () => {
    const { storage } = memoryStorage({ 'b:cv-builder-v1': cvState('sk-secret') })
    const backup = collectBackup(storage)
    expect(backup.data['cv-builder-v1']).not.toContain('sk-secret')
    expect(JSON.parse(backup.data['cv-builder-v1']).state.ai.endpoint).toBe('https://api.example.com')
  })

  it('names the file by the local date, even just after midnight', () => {
    // Built from local parts, so in any timezone ahead of UTC this instant is still the 19th in UTC.
    const backup = collectBackup(memoryStorage().storage, new Date(2026, 11, 20, 0, 30))
    expect(backupFilename(backup)).toBe('tinker-tools-backup-2026-12-20.json')
  })
})

describe('parseBackup', () => {
  const file = (data: unknown, extra: Record<string, unknown> = {}) =>
    JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: '2026-12-20T10:00:00.000Z', data, ...extra })

  it('accepts a backup and drops keys it does not know', () => {
    const parsed = parseBackup(file({ 'markdown-notes-v1': '{"state":{}}', 'evil-key': '{}', 'theme-v1': 42 }))
    expect(parsed).toEqual({
      ok: true,
      backup: expect.objectContaining({ data: { 'markdown-notes-v1': '{"state":{}}' } }),
    })
  })

  it.each([
    ['text that is not JSON', 'hello'],
    ['another JSON file', JSON.stringify({ name: 'package' })],
    ['a backup without data', JSON.stringify({ format: BACKUP_FORMAT, version: 1 })],
  ])('rejects %s', (_label, text) => {
    expect(parseBackup(text)).toEqual({ ok: false, error: "This file isn't a Tinker Tools backup." })
  })

  it('rejects a backup from a newer version', () => {
    const parsed = parseBackup(file({ 'theme-v1': '{}' }, { version: 99 }))
    expect(parsed.ok).toBe(false)
    expect(!parsed.ok && parsed.error).toMatch(/newer version/)
  })

  it('rejects a damaged value rather than restoring half a file', () => {
    expect(parseBackup(file({ 'theme-v1': '{}', 'markdown-notes-v1': '{"state":' }))).toEqual({
      ok: false,
      error: 'This backup file is damaged, so nothing was restored.',
    })
  })

  it('rejects a backup with no Tinker Tools data', () => {
    expect(parseBackup(file({ 'something-else': '{}' }))).toEqual({
      ok: false,
      error: "This backup doesn't contain any Tinker Tools data.",
    })
  })
})

describe('restoreBackup', () => {
  it('replaces the tools in the backup and leaves every other tool alone', async () => {
    const { storage, data } = memoryStorage({
      'l:markdown-notes-v1': '{"old":true}',
      'l:kanban-board-v1': '{"cards":[]}',
      'l:portfolio-site-settings': '{"theme":"dark"}',
    })
    await restoreBackup({ data: { 'markdown-notes-v1': '{"new":true}', 'job-tracker-v1': '{"jobs":[]}' } }, storage)
    expect(data.get('l:markdown-notes-v1')).toBe('{"new":true}')
    expect(data.get('b:job-tracker-v1')).toBe('{"jobs":[]}')
    expect(data.get('l:kanban-board-v1')).toBe('{"cards":[]}')
    // Never touches keys that are not Tinker Tools' own.
    expect(data.get('l:portfolio-site-settings')).toBe('{"theme":"dark"}')
  })

  it("replaces a restored tool whole, clearing its keys the backup doesn't have", async () => {
    const { storage, data } = memoryStorage({
      'l:hydration.v1.entries': '[1]',
      'l:hydration.v1.goal': '{"ml":2000}',
    })
    await restoreBackup({ data: { 'hydration.v1.entries': '[2]' } }, storage)
    expect(data.get('l:hydration.v1.entries')).toBe('[2]')
    expect(data.has('l:hydration.v1.goal')).toBe(false)
  })

  it("keeps this browser's AI key, since backups never carry one", async () => {
    const { storage, data } = memoryStorage({ 'b:cv-builder-v1': cvState('sk-mine') })
    await restoreBackup({ data: { 'cv-builder-v1': cvState('') } }, storage)
    expect(JSON.parse(data.get('b:cv-builder-v1')!).state.ai.apiKey).toBe('sk-mine')
  })

  it('round-trips everything through a backup file', async () => {
    const original: Record<string, string> = {}
    for (const { key, bridged = false } of BACKUP_KEYS) {
      original[`${bridged ? 'b' : 'l'}:${key}`] = JSON.stringify({ state: { key }, version: 1 })
    }
    const source = memoryStorage(original)
    const text = JSON.stringify(collectBackup(source.storage))

    const parsed = parseBackup(text)
    if (!parsed.ok) throw new Error(parsed.error)
    const target = memoryStorage()
    await restoreBackup(parsed.backup, target.storage)
    expect(Object.fromEntries(target.data)).toEqual(original)
  })
})

describe('listNames', () => {
  it.each([
    [[], ''],
    [['A'], 'A'],
    [['A', 'B'], 'A and B'],
    [['A', 'B', 'C'], 'A, B and C'],
    [['A', 'B', 'C', 'D', 'E'], 'A, B, C and 2 more'],
  ])('%j → %s', (names, text) => {
    expect(listNames(names)).toBe(text)
  })
})

describe('backupContents', () => {
  it('names each tool once, using the hub names, apart from hub-wide settings', () => {
    const contents = backupContents({
      data: { 'hydration.v1.entries': '[]', 'hydration.v1.goal': '{}', 'cv-builder-v1': '{}', 'theme-v1': '{}' },
    })
    expect(contents).toEqual({ tools: ['CV Builder', 'Hydration Tracker'], settings: ['Theme'] })
  })

  it('names a real tool for every listed key', () => {
    for (const entry of BACKUP_KEYS) {
      const { tools, settings } = backupContents({ data: { [entry.key]: '{}' } })
      expect([...tools, ...settings][0]).not.toBe(entry.key)
    }
  })
})
