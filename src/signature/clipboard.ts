/**
 * How a signature reached the clipboard:
 * - `rich`: as formatted HTML (with a plain-text alternative), ready to paste into Gmail/Outlook.
 * - `plain`: only as plain text, because this browser can't copy formatted content.
 */
export type CopyResult = 'rich' | 'plain'

/**
 * Older browsers without ClipboardItem: render the HTML off-screen, select it and
 * run the copy command. The copy event also sets both formats explicitly, so the
 * clipboard holds exactly our markup rather than the browser's re-serialisation.
 */
function copyViaSelection(html: string, text: string): boolean {
  if (typeof document.execCommand !== 'function') return false
  const container = document.createElement('div')
  container.setAttribute('aria-hidden', 'true')
  container.style.position = 'fixed'
  container.style.left = '-10000px'
  container.style.top = '0'
  container.innerHTML = html
  const onCopy = (event: ClipboardEvent) => {
    if (!event.clipboardData) return
    event.clipboardData.setData('text/html', html)
    event.clipboardData.setData('text/plain', text)
    event.preventDefault()
  }
  document.body.appendChild(container)
  const selection = window.getSelection()
  document.addEventListener('copy', onCopy)
  try {
    const range = document.createRange()
    range.selectNodeContents(container)
    selection?.removeAllRanges()
    selection?.addRange(range)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    document.removeEventListener('copy', onCopy)
    selection?.removeAllRanges()
    container.remove()
  }
}

/**
 * Copy a signature so it pastes formatted into a mail client's signature editor.
 * Tries the async Clipboard API with both `text/html` and `text/plain`, then the
 * selection fallback, then plain text. Throws if the clipboard is unavailable.
 */
export async function copyRichText(html: string, text: string): Promise<CopyResult> {
  if (typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function') {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' }),
        }),
      ])
      return 'rich'
    } catch {
      // permission denied or HTML not supported: try the older route
    }
  }
  if (copyViaSelection(html, text)) return 'rich'
  if (typeof navigator.clipboard?.writeText !== 'function') throw new Error('Clipboard unavailable')
  await navigator.clipboard.writeText(text)
  return 'plain'
}
