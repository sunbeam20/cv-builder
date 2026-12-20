import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { downscaleImage, fitWithin } from './image'

/** Decoded image size the fake `Image` reports; `null` makes decoding fail. */
let decoded: { width: number; height: number } | null
/** Pixel alpha returned by getImageData. */
let alpha: number
/** Characters per pixel the fake encoder produces, by format. */
const encodedLength = (type: string, quality: number, pixels: number) =>
  Math.round(pixels * (type === 'image/png' ? 1 : quality))

class FakeImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  naturalWidth = 0
  naturalHeight = 0
  width = 0
  height = 0
  set src(_value: string) {
    setTimeout(() => {
      if (!decoded) return this.onerror?.()
      this.naturalWidth = decoded.width
      this.naturalHeight = decoded.height
      this.onload?.()
    })
  }
}

const ctx = {
  fillStyle: '',
  clearRect: vi.fn(),
  fillRect: vi.fn(),
  drawImage: vi.fn(),
  getImageData: vi.fn((_x: number, _y: number, w: number, h: number) => ({
    data: new Uint8ClampedArray(w * h * 4).fill(alpha),
  })),
}

let encodes: { type: string; quality?: number; width: number; height: number }[]

beforeEach(() => {
  decoded = { width: 4000, height: 3000 }
  alpha = 255
  encodes = []
  ctx.fillStyle = ''
  vi.clearAllMocks()
  vi.stubGlobal('Image', FakeImage)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (
    this: HTMLCanvasElement,
    type = 'image/png',
    quality = 0.92,
  ) {
    encodes.push({ type, quality: quality as number, width: this.width, height: this.height })
    return `data:${type};base64,${'A'.repeat(encodedLength(type, quality as number, this.width * this.height))}`
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const pngFile = () => new File([new Uint8Array(64)], 'photo.png', { type: 'image/png' })
const jpegFile = () => new File([new Uint8Array(64)], 'photo.jpg', { type: 'image/jpeg' })

describe('fitWithin', () => {
  it('scales the long edge down and keeps the aspect ratio', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 })
  })

  it('never enlarges', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 })
  })
})

describe('downscaleImage', () => {
  it('caps the long edge and encodes a photo as JPEG', async () => {
    const out = await downscaleImage(jpegFile(), { maxEdge: 1600, maxLength: 5_000_000 })
    expect(out.startsWith('data:image/jpeg')).toBe(true)
    expect(encodes).toEqual([{ type: 'image/jpeg', quality: 0.85, width: 1600, height: 1200 }])
  })

  it('keeps a small image untouched', async () => {
    decoded = { width: 400, height: 300 }
    const out = await downscaleImage(pngFile(), { maxEdge: 1600, maxLength: 5_000_000 })
    expect(out.startsWith('data:image/png;base64,')).toBe(true)
    expect(encodes).toEqual([])
  })

  it('lowers the quality, then the size, until it fits the budget', async () => {
    // 1600×1200 = 1.92M px; even quality 0.6 (~1.15M chars) is over budget, so it must shrink.
    const out = await downscaleImage(jpegFile(), { maxEdge: 1600, maxLength: 700_000 })
    expect(out.length).toBeLessThanOrEqual(700_000)
    expect(encodes.slice(0, 3).map((e) => e.quality)).toEqual([0.85, 0.72, 0.6])
    expect(encodes.at(-1)!.width).toBeLessThan(1600)
  })

  it('keeps a transparent image as PNG when it stays within budget', async () => {
    alpha = 0
    decoded = { width: 2000, height: 1000 }
    const out = await downscaleImage(pngFile(), { maxEdge: 500, maxLength: 200_000 })
    expect(out.startsWith('data:image/png')).toBe(true)
    expect(encodes).toEqual([{ type: 'image/png', quality: 0.92, width: 500, height: 250 }])
  })

  it('puts a too-large transparent image on a matte and uses JPEG', async () => {
    alpha = 0
    const out = await downscaleImage(pngFile(), { maxEdge: 1600, maxLength: 1_700_000, matte: '#123456' })
    expect(out.startsWith('data:image/jpeg')).toBe(true)
    expect(ctx.fillStyle).toBe('#123456')
    expect(ctx.fillRect).toHaveBeenCalled()
  })

  it('rejects an image the browser cannot decode', async () => {
    decoded = null
    await expect(downscaleImage(jpegFile(), { maxEdge: 1600, maxLength: 5_000_000 })).rejects.toThrow()
  })

  it('rejects a file that is not an image', async () => {
    const text = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    await expect(downscaleImage(text, { maxEdge: 1600, maxLength: 5_000_000 })).rejects.toThrow()
  })
})
