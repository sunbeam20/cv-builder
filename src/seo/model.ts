export interface SeoInput {
  title: string
  description: string
  url: string
  siteName: string
  /** Public, absolute URL of the share image; feeds og:image and twitter:image. */
  imageUrl: string
  imageAlt: string
  /** Uploaded image (data URL), only for the previews on this page. */
  ogImage: string
  /** Uploaded favicon (data URL), only for the Google preview. */
  favicon: string
}

export const LIMITS = { title: 60, description: 160 } as const

export const emptySeo = (): SeoInput => ({
  title: '',
  description: '',
  url: 'https://example.com',
  siteName: 'Example',
  imageUrl: '',
  imageAlt: '',
  ogImage: '',
  favicon: '',
})

export const STORAGE_KEY = 'seo-preview-v1'

/** Uploaded preview images are shrunk before saving: storage is small and shared. */
export const PREVIEW_IMAGE = { maxEdge: 960, maxLength: 200_000 } as const
export const FAVICON_IMAGE = { maxEdge: 64, maxLength: 20_000 } as const

/** Read the saved page, falling back to the defaults for anything missing or malformed. */
export function loadSeo(): SeoInput {
  const defaults = emptySeo()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaults
    const saved = JSON.parse(raw) as Partial<Record<keyof SeoInput, unknown>>
    if (!saved || typeof saved !== 'object') return defaults
    const result = { ...defaults }
    for (const key of Object.keys(defaults) as (keyof SeoInput)[]) {
      const value = saved[key]
      if (typeof value === 'string') result[key] = value
    }
    return result
  } catch {
    return defaults
  }
}

/**
 * - `saved`: everything was written.
 * - `saved-without-images`: the uploaded preview images didn't fit, so the text was saved without them.
 * - `failed`: nothing could be written (storage full or blocked).
 */
export type SaveResult = 'saved' | 'saved-without-images' | 'failed'

const write = (input: SeoInput): boolean => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(input))
    return true
  } catch {
    return false
  }
}

export function saveSeo(input: SeoInput): SaveResult {
  if (write(input)) return 'saved'
  if ((input.ogImage || input.favicon) && write({ ...input, ogImage: '', favicon: '' })) return 'saved-without-images'
  return 'failed'
}

/** Escape a value for an HTML attribute or text node. */
export const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The image URL as an absolute http(s) URL, or `''` if it isn't one. */
export function socialImageUrl(input: Pick<SeoInput, 'imageUrl'>): string {
  const value = input.imageUrl.trim()
  if (!value) return ''
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : ''
  } catch {
    return ''
  }
}

export function truncateText(text: string, max: number): string {
  const trimmed = text.trim()
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, max - 1).trimEnd()}…`
}

export const hostFromUrl = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0] || url
  }
}

export const crumbsFromUrl = (url: string): string => {
  try {
    const parsed = new URL(url)
    const segments = parsed.pathname.split('/').filter(Boolean)
    return [parsed.hostname.replace(/^www\./, ''), ...segments].join(' › ')
  } catch {
    return hostFromUrl(url)
  }
}

export function seoWarnings(input: SeoInput): string[] {
  const warnings: string[] = []
  if (!input.title.trim()) warnings.push('Add a page title.')
  else if (input.title.trim().length > LIMITS.title)
    warnings.push(`Title is ${input.title.trim().length} characters — Google truncates after ~${LIMITS.title}.`)
  if (!input.description.trim()) warnings.push('Add a meta description.')
  else if (input.description.trim().length > LIMITS.description)
    warnings.push(`Description is ${input.description.trim().length} characters — aim for under ${LIMITS.description}.`)
  else if (input.description.trim().length < 70)
    warnings.push('Description is short; 120–160 characters uses the space well.')
  const image = socialImageUrl(input)
  if (!input.imageUrl.trim())
    warnings.push(
      input.ogImage
        ? 'The uploaded image only shows here. Add its public image URL so shared links show it too.'
        : 'Add an image URL so the preview has a picture.',
    )
  else if (!image || !image.startsWith('https:'))
    warnings.push('Image URL should be a full https:// link, like https://example.com/share.png.')
  else if (!input.imageAlt.trim()) warnings.push('Add social image alt text for accessibility.')
  if (!/^https?:\/\/.+/.test(input.url.trim())) warnings.push('URL should start with http:// or https://.')
  return warnings
}

export const titleStatus = (title: string): 'empty' | 'good' | 'short' | 'long' => {
  const length = title.trim().length
  if (length === 0) return 'empty'
  if (length > LIMITS.title) return 'long'
  if (length < 30) return 'short'
  return 'good'
}

export const descriptionStatus = (description: string): 'empty' | 'good' | 'short' | 'long' => {
  const length = description.trim().length
  if (length === 0) return 'empty'
  if (length > LIMITS.description) return 'long'
  if (length < 70) return 'short'
  return 'good'
}

/** Ready-to-paste `<head>` tags. Every value is escaped; empty ones are left out. */
export function metaTags(input: SeoInput): string {
  const title = input.title.trim()
  const description = input.description.trim()
  const url = input.url.trim()
  const image = socialImageUrl(input)
  const imageAlt = image ? input.imageAlt.trim() : ''
  const meta = (attr: 'name' | 'property', key: string, value: string) =>
    value ? `<meta ${attr}="${key}" content="${escapeHtml(value)}" />` : ''
  const lines = [
    title ? `<title>${escapeHtml(title)}</title>` : '',
    meta('name', 'description', description),
    url ? `<link rel="canonical" href="${escapeHtml(url)}" />` : '',
    meta('property', 'og:type', 'website'),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:url', url),
    meta('property', 'og:site_name', input.siteName.trim()),
    meta('property', 'og:image', image),
    meta('property', 'og:image:alt', imageAlt),
    // The large card needs an image; without one X shows the compact card.
    meta('name', 'twitter:card', image ? 'summary_large_image' : 'summary'),
    meta('name', 'twitter:title', title),
    meta('name', 'twitter:description', description),
    meta('name', 'twitter:image', image),
    meta('name', 'twitter:image:alt', imageAlt),
  ]
  return lines.filter(Boolean).join('\n')
}
