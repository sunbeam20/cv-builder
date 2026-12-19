const SVG_NS = 'http://www.w3.org/2000/svg'

export const POSTER_BASENAME = 'career-timeline'

/** A standalone SVG document for the poster, at its full pixel size. */
export function serializePoster(svg: SVGSVGElement, width: number, height: number): string {
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('width', String(width))
  clone.setAttribute('height', String(height))
  clone.removeAttribute('class')
  clone.removeAttribute('style')
  let markup = new XMLSerializer().serializeToString(clone)
  if (!/^<svg[^>]*\sxmlns="/.test(markup)) markup = markup.replace(/^<svg/, `<svg xmlns="${SVG_NS}"`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n${markup}`
}

export const svgBlob = (markup: string): Blob => new Blob([markup], { type: 'image/svg+xml;charset=utf-8' })

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The poster image could not be loaded'))
    image.src = src
  })

/** Rasterise SVG markup: load it into an Image, draw it on a canvas, encode a PNG. */
export async function svgToPng(markup: string, width: number, height: number): Promise<Blob> {
  const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is not available')
  context.drawImage(image, 0, 0, width, height)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed'))), 'image/png')
  })
}
