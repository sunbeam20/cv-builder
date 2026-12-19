import type { BackupStorage } from './backup'
import { crossOriginStorage } from './crossOrigin'

/** Where the backup reads and writes in the app: the shared bridge for bridged keys, plain localStorage otherwise. */
export const browserBackupStorage: BackupStorage = {
  read: (key, bridged) => (bridged ? crossOriginStorage.getItem(key) : localStorage.getItem(key)),
  write: (key, value, bridged) =>
    bridged ? crossOriginStorage.setItem(key, value) : localStorage.setItem(key, value),
  remove: (key, bridged) => (bridged ? crossOriginStorage.removeItem(key) : localStorage.removeItem(key)),
}
