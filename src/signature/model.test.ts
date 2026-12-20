import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  STORAGE_KEY,
  emptySignature,
  linkHref,
  loadSignature,
  saveSignature,
  signatureHtml,
  signatureText,
  signatureVCard,
} from './model'

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('linkHref', () => {
  it('adds https:// to bare domains', () => {
    expect(linkHref('janedoe.dev')).toBe('https://janedoe.dev')
    expect(linkHref('  linkedin.com/in/jane ')).toBe('https://linkedin.com/in/jane')
    expect(linkHref('www.janedoe.dev')).toBe('https://www.janedoe.dev')
    expect(linkHref('localhost:3000/about')).toBe('https://localhost:3000/about')
    expect(linkHref('//cdn.example.com/a')).toBe('https://cdn.example.com/a')
  })

  it('keeps links that already have a scheme', () => {
    expect(linkHref('https://janedoe.dev')).toBe('https://janedoe.dev')
    expect(linkHref('http://janedoe.dev')).toBe('http://janedoe.dev')
    expect(linkHref('mailto:jane@doe.dev')).toBe('mailto:jane@doe.dev')
    expect(linkHref('tel:+15550100')).toBe('tel:+15550100')
  })

  it('refuses script and other schemes, and empty values', () => {
    expect(linkHref('javascript:alert(1)')).toBe('')
    expect(linkHref('data:text/html,hi')).toBe('')
    expect(linkHref('   ')).toBe('')
  })
})

describe('signatureHtml', () => {
  it('includes name, role and company', () => {
    const html = signatureHtml({ ...emptySignature(), name: 'Ada', role: 'Engineer', company: 'Acme' })
    expect(html).toContain('Ada')
    expect(html).toContain('Engineer · Acme')
    expect(html).toContain('<table')
  })

  it('links contact details', () => {
    const html = signatureHtml({ ...emptySignature(), email: 'a@b.com', phone: '+1 555' })
    expect(html).toContain('mailto:a@b.com')
    expect(html).toContain('tel:+1555')
  })

  it('escapes markup in fields', () => {
    expect(signatureHtml({ ...emptySignature(), name: '<script>' })).toContain('&lt;script&gt;')
  })

  it('applies the accent colour', () => {
    expect(signatureHtml({ ...emptySignature(), accent: '#ff0000' })).toContain('#ff0000')
  })

  it('renders distinct markup per layout', () => {
    const classic = signatureHtml({ ...emptySignature(), layout: 'classic' })
    const compact = signatureHtml({ ...emptySignature(), layout: 'compact' })
    const banner = signatureHtml({ ...emptySignature(), layout: 'banner' })
    expect(compact).not.toBe(classic)
    expect(banner).not.toBe(classic)
    expect(banner).not.toBe(compact)
  })

  it('fills the banner with the accent colour', () => {
    expect(signatureHtml({ ...emptySignature(), layout: 'banner', accent: '#ff0000' })).toContain('background:#ff0000')
  })

  it('adds a rounded photo for an image data URL', () => {
    const html = signatureHtml({ ...emptySignature(), photo: 'data:image/png;base64,AAAA' })
    expect(html).toContain('<img')
    expect(html).toContain('border-radius:50%')
  })

  it('omits the photo when empty', () => {
    expect(signatureHtml({ ...emptySignature(), photo: '' })).not.toContain('<img')
  })

  it('turns bare domains into absolute links', () => {
    const html = signatureHtml({
      ...emptySignature(),
      website: 'janedoe.dev',
      socials: [{ id: '1', label: 'GitHub', url: 'github.com/janedoe' }],
    })
    expect(html).toContain('href="https://janedoe.dev"')
    expect(html).toContain('>janedoe.dev</a>')
    expect(html).toContain('href="https://github.com/janedoe"')
    expect(html).not.toContain('href="janedoe.dev"')
  })

  it('never links a script URL', () => {
    const html = signatureHtml({
      ...emptySignature(),
      website: 'javascript:alert(1)',
      socials: [{ id: '1', label: 'GitHub', url: 'javascript:alert(1)' }],
    })
    expect(html).not.toContain('href="javascript:')
    expect(html).not.toContain('>GitHub</a>')
  })
})

describe('signatureVCard', () => {
  it('produces a valid vCard 3.0 with the contact details', () => {
    const card = signatureVCard({ ...emptySignature(), name: 'Ada Lovelace' })
    expect(card).toContain('BEGIN:VCARD')
    expect(card).toContain('VERSION:3.0')
    expect(card).toContain('FN:Ada Lovelace')
    expect(card).toContain('END:VCARD')
    expect(card).toContain('\r\n')
  })

  it('stores absolute URLs', () => {
    const card = signatureVCard({ ...emptySignature(), website: 'janedoe.dev', socials: [] })
    expect(card).toContain('URL:https://janedoe.dev')
  })
})

describe('loadSignature / saveSignature', () => {
  it('returns the defaults when nothing is saved', () => {
    const loaded = loadSignature()
    expect({ ...loaded, socials: [] }).toEqual({ ...emptySignature(), socials: [] })
  })

  it('round-trips a saved signature under its backup key', () => {
    const input = { ...emptySignature(), name: 'Ada Lovelace', layout: 'banner' as const }
    expect(saveSignature(input)).toBe(true)
    expect(STORAGE_KEY).toBe('email-signature-v1')
    expect(localStorage.getItem('email-signature-v1')).toContain('Ada Lovelace')
    expect(loadSignature()).toEqual(input)
  })

  it('repairs missing or malformed fields', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ name: 'Ada', layout: 'weird', socials: [null, { label: 'GitHub', url: 'x.dev' }], phone: 5 }))
    const loaded = loadSignature()
    expect(loaded.name).toBe('Ada')
    expect(loaded.layout).toBe('classic')
    expect(loaded.phone).toBe(emptySignature().phone)
    expect(loaded.socials).toHaveLength(1)
    expect(loaded.socials[0]).toMatchObject({ label: 'GitHub', url: 'x.dev' })
    expect(loaded.socials[0]!.id).toBeTruthy()
  })

  it('ignores corrupt data', () => {
    localStorage.setItem(STORAGE_KEY, '{nope')
    expect(loadSignature().name).toBe(emptySignature().name)
  })

  it('reports a write the browser refuses', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })
    expect(saveSignature(emptySignature())).toBe(false)
  })
})

describe('signatureText', () => {
  it('produces a plain-text signature', () => {
    const text = signatureText({ ...emptySignature(), name: 'Ada', role: 'Dev', company: 'Acme', location: '' })
    expect(text.split('\n')[0]).toBe('Ada')
    expect(text).toContain('Dev · Acme')
  })
})
