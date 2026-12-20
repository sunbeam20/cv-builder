import { toPng } from 'html-to-image'
import { downloadBlob, slug } from '../lib/helpers'

/**
 * The page to capture can sit in a column that's display:none (the phone Edit view),
 * which html-to-image draws as an empty 0×0 image. Show those ancestors while capturing.
 * Returns a function that puts them back.
 */
export function revealHiddenAncestors(node: HTMLElement): () => void {
  const changed: Array<[HTMLElement, string]> = []
  for (let element: HTMLElement | null = node; element; element = element.parentElement) {
    if (getComputedStyle(element).display === 'none') {
      changed.push([element, element.style.display])
      element.style.display = 'block'
    }
  }
  return () => {
    for (const [element, display] of changed) element.style.display = display
  }
}

const EMPTY_IMAGE = "Couldn't draw your CV. Switch to Preview and try PNG again."

export async function exportPng(
  node: HTMLElement,
  fullName: string,
  suffix = 'CV',
): Promise<void> {
  const restore = revealHiddenAncestors(node)
  try {
    if (node.offsetWidth === 0 || node.offsetHeight === 0) throw new Error(EMPTY_IMAGE)
    const dataUrl = await toPng(node, {
      pixelRatio: 2,
      backgroundColor: '#ffffff',
      cacheBust: true,
    })
    const response = await fetch(dataUrl)
    const blob = await response.blob()
    // Never report success for an empty file.
    if (blob.size === 0) throw new Error(EMPTY_IMAGE)
    downloadBlob(blob, `${slug(fullName)}_${suffix}.png`)
  } finally {
    restore()
  }
}
