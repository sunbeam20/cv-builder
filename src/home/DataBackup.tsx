import { useEffect, useRef } from 'react'
import { Download, Upload } from 'lucide-react'
import {
  backupContents,
  backupFilename,
  collectBackup,
  listNames,
  parseBackup,
  restoreBackup,
  type BackupFile,
  type BackupStorage,
} from '../lib/backup'
import { browserBackupStorage } from '../lib/browserBackupStorage'
import { downloadBlob } from '../lib/helpers'
import { toast } from '../lib/toast'

/** sessionStorage note that carries the "restored" toast across the reload. */
const RESTORED_KEY = 'tinker:backup-restored'

const BUTTON =
  'inline-flex items-center gap-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 transition hover:bg-indigo-50 dark:hover:bg-indigo-950'

const countTools = (count: number) => (count === 1 ? '1 tool' : `${count} tools`)

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

interface DataBackupProps {
  storage?: BackupStorage
  /** Stores already in memory hold the old data, so restoring reloads the page. */
  reload?: () => void
}

/** Back up every tool's saved work to one file, and restore it in any browser. */
export function DataBackup({ storage = browserBackupStorage, reload = () => window.location.reload() }: DataBackupProps) {
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    try {
      const restored = sessionStorage.getItem(RESTORED_KEY)
      if (!restored) return
      sessionStorage.removeItem(RESTORED_KEY)
      toast.success('Backup restored', { description: restored })
    } catch {
      // sessionStorage unavailable: the restore still happened, just without the notice.
    }
  }, [])

  const backUp = () => {
    let backup: BackupFile
    try {
      backup = collectBackup(storage)
    } catch {
      toast.error("Couldn't read your saved data")
      return
    }
    const { tools } = backupContents(backup)
    if (tools.length === 0) {
      toast.info('Nothing to back up yet', { description: "None of the tools have saved any work in this browser." })
      return
    }
    downloadBlob(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }), backupFilename(backup))
    toast.success(`Backed up ${countTools(tools.length)}`, {
      description: `${listNames(tools)}. Keep the file somewhere safe.`,
      duration: 6000,
    })
  }

  const apply = async (backup: BackupFile, names: string[]) => {
    try {
      await restoreBackup(backup, storage)
    } catch {
      toast.error("Couldn't finish restoring", {
        description: 'This browser may be out of storage space, so some tools may only be partly restored.',
      })
      return
    }
    try {
      sessionStorage.setItem(RESTORED_KEY, `${listNames(names)} ${names.length === 1 ? 'is' : 'are'} back as backed up.`)
    } catch {
      // No notice after the reload; the data is restored either way.
    }
    reload()
  }

  const restoreFrom = async (file: File) => {
    let text: string
    try {
      text = await file.text()
    } catch {
      toast.error("Couldn't read that file")
      return
    }
    const parsed = parseBackup(text)
    if (!parsed.ok) {
      toast.error("Couldn't restore that file", { description: parsed.error })
      return
    }
    const { tools, settings } = backupContents(parsed.backup)
    const names = [...tools, ...settings]
    const date = formatDate(parsed.backup.exportedAt)
    toast.confirm({
      key: 'restore-backup',
      tone: 'error',
      message: tools.length ? `Restore ${countTools(tools.length)} from this backup?` : 'Restore your settings from this backup?',
      description: `Replaces what's saved in ${listNames(names)}${date ? ` with the copy from ${date}` : ''}. Tools that aren't in the backup keep their data.`,
      confirmLabel: 'Restore',
      onConfirm: () => void apply(parsed.backup, names),
    })
  }

  return (
    <div className="mt-2 flex flex-col items-center gap-3">
      <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        Clearing your browser data erases it too, so keep a backup: one file holds every tool's saved work
        (never your AI API key) and restores in any browser.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={backUp} className={BUTTON}>
          <Download size={14} />
          Back up all data
        </button>
        <button type="button" onClick={() => fileInput.current?.click()} className={BUTTON}>
          <Upload size={14} />
          Restore a backup
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        aria-label="Backup file to restore"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void restoreFrom(file)
          event.target.value = ''
        }}
      />
    </div>
  )
}
