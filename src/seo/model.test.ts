import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  STORAGE_KEY,
  crumbsFromUrl,
  descriptionStatus,
  emptySeo,
  escapeHtml,
  hostFromUrl,
  loadSeo,
  metaTags,
  saveSeo,
  seoWarnings,
  socialImageUrl,
  titleStatus,
  truncateText,
} from './model'

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('truncateText', () => {
  it('leaves short text alone', () => {
    expect(truncateText('hello', 10)).toBe('hello')
  })

  it('adds an ellipsis when too long', () => {
    const result = truncateText('abcdefghij', 5)
    expect(result.endsWith('…')).toBe(true)
    expect(result.length).toBeLessThanOrEqual(5)
  })
})

describe('hostFromUrl / crumbsFromUrl', () => {
  it('strips the protocol and www', () => {
    expect(hostFromUrl('https://www.example.com/a/b')).toBe('example.com')
  })

  it('builds breadcrumb style crumbs', () => {
    expect(crumbsFromUrl('https://example.com/blog/post')).toBe('example.com › blog › post')
  })
})

describe('seoWarnings', () => {
  it('flags missing fields', () => {
    const warnings = seoWarnings({
      title: '',
      description: '',
      url: 'example.com',
      siteName: '',
      imageUrl: '',
      imageAlt: '',
      ogImage: '',
      favicon: '',
    })
    expect(warnings.some((w) => /title/i.test(w))).toBe(true)
    expect(warnings.some((w) => /description/i.test(w))).toBe(true)
    expect(warnings.some((w) => /http/i.test(w))).toBe(true)
    expect(warnings).toContain('Add an image URL so the preview has a picture.')
  })

  const good = () => ({
    ...emptySeo(),
    title: 'A clear, descriptive page title for search',
    description: 'x'.repeat(150),
    url: 'https://example.com',
    imageUrl: 'https://example.com/share.png',
    imageAlt: 'A screenshot of the dashboard',
  })

  it('explains that an uploaded image is only a preview', () => {
    const warnings = seoWarnings({ ...good(), imageUrl: '', ogImage: 'data:image/png;base64,abc' })
    expect(warnings.some((w) => /only shows here/i.test(w) && /image URL/.test(w))).toBe(true)
  })

  it('asks for an absolute https image URL', () => {
    for (const imageUrl of ['/share.png', 'share.png', 'http://example.com/share.png']) {
      expect(seoWarnings({ ...good(), imageUrl }).some((w) => /https:\/\//.test(w))).toBe(true)
    }
  })

  it('asks for alt text only once there is an image', () => {
    expect(seoWarnings({ ...good(), imageAlt: '' }).some((w) => /alt text/i.test(w))).toBe(true)
    expect(seoWarnings({ ...good(), imageUrl: '', imageAlt: '' }).some((w) => /alt text/i.test(w))).toBe(false)
  })

  it('is happy with well-formed input', () => {
    expect(seoWarnings(good())).toEqual([])
  })
})

describe('status helpers', () => {
  it('classifies title and description lengths', () => {
    expect(titleStatus('')).toBe('empty')
    expect(titleStatus('x'.repeat(70))).toBe('long')
    expect(titleStatus('A perfectly reasonable page title')).toBe('good')
    expect(descriptionStatus('too short')).toBe('short')
    expect(descriptionStatus('x'.repeat(200))).toBe('long')
  })
})

describe('metaTags', () => {
  const base = {
    title: 'T',
    description: 'D',
    url: 'https://e.com',
    siteName: 'E',
    imageUrl: '',
    imageAlt: 'A',
    ogImage: '',
    favicon: '',
  }

  it('emits og and twitter tags', () => {
    const tags = metaTags(base)
    expect(tags).toContain('<meta property="og:title" content="T" />')
    expect(tags).toContain('<meta name="twitter:title" content="T" />')
    expect(tags).toContain('<meta name="twitter:description" content="D" />')
    expect(tags).toContain('<link rel="canonical" href="https://e.com" />')
  })

  it('escapes every value', () => {
    const tags = metaTags({
      ...base,
      title: 'Jane "JD" Doe & Co',
      description: '<b>Bold</b> & "quoted"',
      url: 'https://e.com/?a=1&b="2"',
      siteName: 'A&B',
      imageUrl: 'https://e.com/og.png?x=1&y=2',
    })
    expect(tags).toContain('<title>Jane &quot;JD&quot; Doe &amp; Co</title>')
    expect(tags).toContain('<meta property="og:title" content="Jane &quot;JD&quot; Doe &amp; Co" />')
    expect(tags).toContain('<meta name="description" content="&lt;b&gt;Bold&lt;/b&gt; &amp; &quot;quoted&quot;" />')
    expect(tags).toContain('<meta property="og:site_name" content="A&amp;B" />')
    expect(tags).toContain('<meta property="og:image" content="https://e.com/og.png?x=1&amp;y=2" />')
    expect(tags).not.toContain('content="Jane "JD"')
    // every attribute value is closed by its own quote
    for (const line of tags.split('\n')) expect((line.match(/"/g) ?? []).length % 2).toBe(0)
  })

  it('adds og:image and twitter:image from the image URL, with the large card', () => {
    const tags = metaTags({ ...base, imageUrl: 'https://e.com/og.png' })
    expect(tags).toContain('<meta property="og:image" content="https://e.com/og.png" />')
    expect(tags).toContain('<meta name="twitter:image" content="https://e.com/og.png" />')
    expect(tags).toContain('<meta property="og:image:alt" content="A" />')
    expect(tags).toContain('<meta name="twitter:card" content="summary_large_image" />')
  })

  it('uses the small card and no image tags without an image URL', () => {
    const tags = metaTags({ ...base, ogImage: 'data:image/png;base64,abc' })
    expect(tags).toContain('<meta name="twitter:card" content="summary" />')
    expect(tags).not.toContain('summary_large_image')
    expect(tags).not.toContain('og:image')
    expect(tags).not.toContain('twitter:image')
    expect(tags).not.toContain('data:image')
  })

  it('leaves out a relative image URL and empty values', () => {
    const tags = metaTags({ ...base, imageUrl: '/og.png', siteName: '' })
    expect(tags).not.toContain('og:image')
    expect(tags).not.toContain('og:site_name')
    expect(tags).not.toContain('content=""')
  })
})

describe('escapeHtml / socialImageUrl', () => {
  it('escapes the HTML specials', () => {
    expect(escapeHtml(`<a href="x">&</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;')
  })

  it('accepts only absolute http(s) image URLs', () => {
    expect(socialImageUrl({ imageUrl: ' https://e.com/a.png ' })).toBe('https://e.com/a.png')
    expect(socialImageUrl({ imageUrl: 'e.com/a.png' })).toBe('')
    expect(socialImageUrl({ imageUrl: 'javascript:alert(1)' })).toBe('')
    expect(socialImageUrl({ imageUrl: '' })).toBe('')
  })
})

describe('loadSeo / saveSeo', () => {
  it('returns the defaults when nothing is saved', () => {
    expect(loadSeo()).toEqual(emptySeo())
  })

  it('round-trips under its backup key', () => {
    const input = { ...emptySeo(), title: 'Saved title', imageUrl: 'https://e.com/a.png' }
    expect(saveSeo(input)).toBe('saved')
    expect(STORAGE_KEY).toBe('seo-preview-v1')
    expect(localStorage.getItem('seo-preview-v1')).toContain('Saved title')
    expect(loadSeo()).toEqual(input)
  })

  it('fills in missing fields and drops malformed ones', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ title: 'Old save', imageUrl: 42 }))
    expect(loadSeo()).toEqual({ ...emptySeo(), title: 'Old save' })
  })

  it('ignores corrupt data', () => {
    localStorage.setItem(STORAGE_KEY, 'not json')
    expect(loadSeo()).toEqual(emptySeo())
  })

  it('saves the text without the images when the images do not fit', () => {
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (value.includes('data:image/')) throw new DOMException('Quota exceeded', 'QuotaExceededError')
      setItem.call(this, key, value)
    })
    expect(saveSeo({ ...emptySeo(), title: 'Kept', ogImage: 'data:image/jpeg;base64,AAAA' })).toBe('saved-without-images')
    expect(loadSeo()).toMatchObject({ title: 'Kept', ogImage: '' })
  })

  it('reports failure when storage refuses every write', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })
    expect(saveSeo(emptySeo())).toBe('failed')
  })
})
