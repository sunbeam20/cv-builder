import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DataBackup } from './DataBackup'
import { Toaster } from '../components/ui/Toaster'
import { BACKUP_FORMAT, type BackupStorage } from '../lib/backup'
import { browserBackupStorage } from '../lib/browserBackupStorage'
import { crossOriginStorage } from '../lib/crossOrigin'
import { downloadBlob } from '../lib/helpers'
import { useToastStore } from '../lib/toast'

vi.mock('../lib/helpers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/helpers')>()),
  downloadBlob: vi.fn(),
}))

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  const storage: BackupStorage = {
    read: (key) => data.get(key) ?? null,
    write: (key, value) => void data.set(key, value),
    remove: (key) => void data.delete(key),
  }
  return { storage, data }
}

function renderBackup(storage: BackupStorage) {
  const reload = vi.fn()
  render(
    <>
      <DataBackup storage={storage} reload={reload} />
      <Toaster />
    </>,
  )
  return reload
}

const backupFile = (data: Record<string, string>) =>
  new File(
    [JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: '2026-12-20T10:00:00.000Z', data })],
    'tinker-tools-backup-2026-12-20.json',
    { type: 'application/json' },
  )

const chooseFile = (file: File) => userEvent.upload(screen.getByLabelText('Backup file to restore'), file)

beforeEach(() => {
  useToastStore.setState({ toasts: [] })
  sessionStorage.clear()
  localStorage.clear()
  vi.mocked(downloadBlob).mockClear()
})

describe('DataBackup: backing up', () => {
  it('downloads every saved tool as one JSON file', async () => {
    const { storage } = memoryStorage({
      'markdown-notes-v1': '{"state":{"notes":[1]}}',
      'kanban-board-v1': '{"state":{"cards":[]}}',
      'theme-v1': '{"state":{"theme":"dark"}}',
    })
    renderBackup(storage)
    await userEvent.click(screen.getByRole('button', { name: 'Back up all data' }))

    expect(downloadBlob).toHaveBeenCalledOnce()
    const [blob, filename] = vi.mocked(downloadBlob).mock.calls[0]
    expect(filename).toMatch(/^tinker-tools-backup-\d{4}-\d{2}-\d{2}\.json$/)
    const file = JSON.parse(await blob.text())
    expect(file.format).toBe(BACKUP_FORMAT)
    expect(Object.keys(file.data).sort()).toEqual(['kanban-board-v1', 'markdown-notes-v1', 'theme-v1'])

    expect(screen.getByText('Backed up 2 tools')).toBeInTheDocument()
    expect(screen.getByText('Kanban Board and Markdown Notes. Keep the file somewhere safe.')).toBeInTheDocument()
  })

  it('says so instead of downloading when no tool has saved anything', async () => {
    const { storage } = memoryStorage({ 'theme-v1': '{"state":{"theme":"dark"}}' })
    renderBackup(storage)
    await userEvent.click(screen.getByRole('button', { name: 'Back up all data' }))

    expect(downloadBlob).not.toHaveBeenCalled()
    expect(screen.getByText('Nothing to back up yet')).toBeInTheDocument()
  })
})

describe('DataBackup: restoring', () => {
  it('asks first, then writes the backup and reloads', async () => {
    const { storage, data } = memoryStorage({ 'markdown-notes-v1': '{"old":true}', 'kanban-board-v1': '{"keep":true}' })
    const reload = renderBackup(storage)
    await chooseFile(backupFile({ 'markdown-notes-v1': '{"new":true}' }))

    expect(await screen.findByText('Restore 1 tool from this backup?')).toBeInTheDocument()
    expect(screen.getByText(/Tools that aren't in the backup keep their data\./)).toBeInTheDocument()
    expect(data.get('markdown-notes-v1')).toBe('{"old":true}')

    await userEvent.click(screen.getByRole('button', { name: 'Restore' }))
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(data.get('markdown-notes-v1')).toBe('{"new":true}')
    expect(data.get('kanban-board-v1')).toBe('{"keep":true}')
    expect(sessionStorage.getItem('tinker:backup-restored')).toBe('Markdown Notes is back as backed up.')
  })

  it('changes nothing when the restore is cancelled', async () => {
    const { storage, data } = memoryStorage({ 'markdown-notes-v1': '{"old":true}' })
    const reload = renderBackup(storage)
    await chooseFile(backupFile({ 'markdown-notes-v1': '{"new":true}' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))

    expect(screen.queryByText('Restore 1 tool from this backup?')).not.toBeInTheDocument()
    expect(data.get('markdown-notes-v1')).toBe('{"old":true}')
    expect(reload).not.toHaveBeenCalled()
  })

  it('explains why a file that is not a backup was refused', async () => {
    const { storage, data } = memoryStorage({ 'markdown-notes-v1': '{"old":true}' })
    const reload = renderBackup(storage)
    await chooseFile(new File(['{"name":"package"}'], 'package.json', { type: 'application/json' }))

    expect(await screen.findByText("Couldn't restore that file")).toBeInTheDocument()
    expect(screen.getByText("This file isn't a Tinker Tools backup.")).toBeInTheDocument()
    expect(data.get('markdown-notes-v1')).toBe('{"old":true}')
    expect(reload).not.toHaveBeenCalled()
  })

  it('reports a failed write and does not reload', async () => {
    const { storage } = memoryStorage()
    storage.write = () => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    }
    const reload = renderBackup(storage)
    await chooseFile(backupFile({ 'markdown-notes-v1': '{"new":true}' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Restore' }))

    expect(await screen.findByText("Couldn't finish restoring")).toBeInTheDocument()
    expect(reload).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('tinker:backup-restored')).toBeNull()
  })

  it('confirms the restore once the page has reloaded', async () => {
    sessionStorage.setItem('tinker:backup-restored', 'Markdown Notes is back as backed up.')
    renderBackup(memoryStorage().storage)

    expect(await screen.findByText('Backup restored')).toBeInTheDocument()
    expect(screen.getByText('Markdown Notes is back as backed up.')).toBeInTheDocument()
    expect(sessionStorage.getItem('tinker:backup-restored')).toBeNull()
  })
})

describe('browserBackupStorage', () => {
  it('uses the shared CV storage for bridged keys and plain localStorage otherwise', async () => {
    await browserBackupStorage.write('cv-builder-v1', '{"cv":1}', true)
    await browserBackupStorage.write('markdown-notes-v1', '{"notes":1}', false)

    expect(crossOriginStorage.getItem('cv-builder-v1')).toBe('{"cv":1}')
    expect(localStorage.getItem('markdown-notes-v1')).toBe('{"notes":1}')
    expect(browserBackupStorage.read('cv-builder-v1', true)).toBe('{"cv":1}')

    await browserBackupStorage.remove('cv-builder-v1', true)
    expect(browserBackupStorage.read('cv-builder-v1', true)).toBeNull()
  })
})
