/**
 * Shrinks uploaded images before they are kept in localStorage. Storage is
 * small and shared with the other projects on this origin, so a full-size
 * phone photo (3-5 MB, more as a data URL) would make every later save fail.
 */

export interface DownscaleOptions {
  /** Longest edge (px) of the result. */
  maxEdge: number
  /** Budget for the returned data URL, in characters. */
  maxLength: number
  /** JPEG quality to try first. */
  quality?: number
  /** Colour behind transparent pixels when a transparent image has to become a JPEG. */
  matte?: string
}

const FALLBACK_QUALITIES = [0.72, 0.6]
const SHRINK_STEP = 0.75
const MAX_SHRINKS = 4
/** Formats that can carry transparency, so they may stay PNG. */
const ALPHA_TYPES = new Set(['image/png', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml'])

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'))
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not decode image'))
    image.src = src
  })
}

/** Size that fits `width`×`height` inside a `maxEdge` square, never enlarging. */
export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height, 1))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

function hasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  try {
    const { data } = ctx.getImageData(0, 0, width, height)
    for (let i = 3; i < data.length; i += 4) if (data[i]! < 255) return true
  } catch {
    // unreadable pixels: treat as opaque
  }
  return false
}

const isImageDataUrl = (value: string): boolean => value.startsWith('data:image/')

/**
 * Read an uploaded image and return a data URL no larger than `maxEdge` on its
 * long side, encoded as JPEG (or PNG when it has transparency and stays within
 * budget). Lowers the quality, then the size, until it fits `maxLength`.
 * Throws if the file can't be read or decoded, or (without canvas support) is
 * too large to keep as is.
 */
export async function downscaleImage(file: File, options: DownscaleOptions): Promise<string> {
  const { maxEdge, maxLength, quality = 0.85, matte = '#ffffff' } = options
  const original = await readFile(file)
  if (!isImageDataUrl(original)) throw new Error('Not an image')
  const keepOriginal = () => {
    if (original.length <= maxLength) return original
    throw new Error('Image is too large to store')
  }

  // The browser can't show what it can't decode (e.g. HEIC in Chrome), so this throws.
  const image = await loadImage(original)
  const naturalWidth = image.naturalWidth || image.width
  const naturalHeight = image.naturalHeight || image.height
  if (!naturalWidth || !naturalHeight) return keepOriginal()

  let size = fitWithin(naturalWidth, naturalHeight, maxEdge)
  // Already small enough on both counts: keep the file untouched.
  if (size.width === naturalWidth && size.height === naturalHeight && original.length <= maxLength) return original

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return keepOriginal()

  const draw = (background?: string) => {
    canvas.width = size.width
    canvas.height = size.height
    ctx.clearRect(0, 0, size.width, size.height)
    if (background) {
      ctx.fillStyle = background
      ctx.fillRect(0, 0, size.width, size.height)
    }
    ctx.drawImage(image, 0, 0, size.width, size.height)
  }

  draw()
  const transparent = ALPHA_TYPES.has(file.type) && hasTransparency(ctx, size.width, size.height)
  if (transparent) {
    const png = canvas.toDataURL('image/png')
    if (isImageDataUrl(png) && png.length <= maxLength) return png
  }

  let smallest = ''
  for (let shrink = 0; shrink <= MAX_SHRINKS; shrink += 1) {
    if (shrink > 0) {
      size = {
        width: Math.max(1, Math.round(size.width * SHRINK_STEP)),
        height: Math.max(1, Math.round(size.height * SHRINK_STEP)),
      }
    }
    draw(transparent ? matte : undefined)
    for (const q of [quality, ...FALLBACK_QUALITIES]) {
      const jpeg = canvas.toDataURL('image/jpeg', q)
      if (!isImageDataUrl(jpeg)) return keepOriginal()
      if (jpeg.length <= maxLength) return jpeg
      if (!smallest || jpeg.length < smallest.length) smallest = jpeg
    }
  }
  return smallest
}
