import { useEffect, useRef } from 'react'

/**
 * Wires up modal niceties: Escape closes, and the container is focused on open so
 * keyboard/screen-reader users land inside the dialog.
 *
 * Focus moves only when the dialog opens. The latest onClose is read from a ref, so a
 * parent passing an inline callback doesn't pull focus out of a field mid-typing.
 */
export function useModalDismiss(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    ref.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return ref
}
