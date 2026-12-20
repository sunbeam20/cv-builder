import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyRichText } from './clipboard'

class FakeClipboardItem {
  readonly items: Record<string, Blob>
  constructor(items: Record<string, Blob>) {
    this.items = items
  }
}

const setClipboard = (value: Partial<Clipboard> | undefined) =>
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true })

/** Stand-in for document.execCommand('copy') that fires a copy event like a browser. */
const stubExecCommand = (succeeds: boolean) => {
  const setData = vi.fn()
  const execCommand = vi.fn(() => {
    const event = new Event('copy', { cancelable: true })
    Object.defineProperty(event, 'clipboardData', { value: { setData } })
    document.dispatchEvent(event)
    return succeeds
  })
  Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true })
  return { execCommand, setData }
}

afterEach(() => {
  vi.unstubAllGlobals()
  setClipboard(undefined)
  Reflect.deleteProperty(document, 'execCommand')
})

const HTML = '<table><tr><td><strong>Ada</strong></td></tr></table>'

describe('copyRichText', () => {
  it('writes HTML and plain text together when ClipboardItem is available', async () => {
    vi.stubGlobal('ClipboardItem', FakeClipboardItem)
    const write = vi.fn().mockResolvedValue(undefined)
    setClipboard({ write })
    await expect(copyRichText(HTML, 'Ada')).resolves.toBe('rich')
    const [[items]] = write.mock.calls as [[FakeClipboardItem[]]]
    const { items: formats } = items[0]!
    expect(Object.keys(formats).sort()).toEqual(['text/html', 'text/plain'])
    expect(await formats['text/html']!.text()).toBe(HTML)
    expect(await formats['text/plain']!.text()).toBe('Ada')
  })

  it('falls back to copying a selected, rendered copy without ClipboardItem', async () => {
    const { execCommand, setData } = stubExecCommand(true)
    await expect(copyRichText(HTML, 'Ada')).resolves.toBe('rich')
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(setData).toHaveBeenCalledWith('text/html', HTML)
    expect(setData).toHaveBeenCalledWith('text/plain', 'Ada')
    // the off-screen copy is cleaned up
    expect(document.body.innerHTML).not.toContain('<strong>Ada</strong>')
  })

  it('uses the fallback when the async clipboard refuses HTML', async () => {
    vi.stubGlobal('ClipboardItem', FakeClipboardItem)
    setClipboard({ write: vi.fn().mockRejectedValue(new Error('NotAllowed')) })
    const { execCommand } = stubExecCommand(true)
    await expect(copyRichText(HTML, 'Ada')).resolves.toBe('rich')
    expect(execCommand).toHaveBeenCalled()
  })

  it('copies plain text as a last resort', async () => {
    stubExecCommand(false)
    const writeText = vi.fn().mockResolvedValue(undefined)
    setClipboard({ writeText })
    await expect(copyRichText(HTML, 'Ada')).resolves.toBe('plain')
    expect(writeText).toHaveBeenCalledWith('Ada')
  })

  it('throws when there is no clipboard at all', async () => {
    await expect(copyRichText(HTML, 'Ada')).rejects.toThrow()
  })
})
