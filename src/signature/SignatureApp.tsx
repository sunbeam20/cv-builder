import { useEffect, useRef, useState } from 'react'
import { Code, Copy, Download, Mail, Plus, Trash2, Upload } from 'lucide-react'
import { ToolHeader } from '../components/ui/ToolHeader'
import { toast } from '../lib/toast'
import { downloadBlob } from '../lib/helpers'
import { downscaleImage } from '../lib/image'
import { copyRichText } from './clipboard'
import {
  LAYOUTS,
  MAX_PHOTO_LENGTH,
  PHOTO_EDGE,
  SOCIAL_PRESETS,
  loadSignature,
  saveSignature,
  signatureHtml,
  signatureText,
  signatureVCard,
  uid,
  type SignatureInput,
  type SignatureLayout,
} from './model'

const inputClass =
  'w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500'

export function SignatureApp() {
  const [input, setInput] = useState<SignatureInput>(loadSignature)
  const patch = (updater: Partial<SignatureInput>) => setInput((prev) => ({ ...prev, ...updater }))
  const html = signatureHtml(input)

  // Warn once when saving starts failing, not on every keystroke.
  const saved = useRef(true)
  useEffect(() => {
    const ok = saveSignature(input)
    if (!ok && saved.current) {
      toast.error('Couldn’t save your signature', {
        description: 'This browser’s storage is full or blocked, so changes won’t survive a reload.',
        key: 'signature-save',
        duration: 8000,
      })
    }
    saved.current = ok
  }, [input])

  const copy = async (value: string, message: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(message)
    } catch {
      toast.error('Clipboard unavailable')
    }
  }

  const copySignature = async () => {
    try {
      const result = await copyRichText(html, signatureText(input))
      if (result === 'rich') {
        toast.success('Signature copied', { description: 'Paste it into your mail app’s signature settings.' })
      } else {
        toast.info('Copied as plain text', {
          description: 'This browser can’t copy formatted text. Try another browser, or “Copy HTML source” if your mail app accepts HTML.',
          duration: 8000,
        })
      }
    } catch {
      toast.error('Clipboard unavailable', { description: 'Select the preview and copy it with Ctrl+C (⌘C on a Mac).' })
    }
  }

  const onPickPhoto = (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose an image file')
      return
    }
    // Small enough to store and to keep the copied signature light.
    downscaleImage(file, { maxEdge: PHOTO_EDGE, maxLength: MAX_PHOTO_LENGTH })
      .then((photo) => patch({ photo }))
      .catch(() => toast.error('Couldn’t read that image', { description: 'Try a JPEG or PNG file.' }))
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-800">
      <ToolHeader icon={Mail} title="Email Signature" subtitle="Build a table-based HTML signature that works in any mail client." />

      <main className="mx-auto grid max-w-4xl grid-cols-1 gap-4 px-4 py-6 md:grid-cols-2">
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
          {(
            [
              ['name', 'Full name'],
              ['role', 'Role'],
              ['company', 'Company'],
              ['email', 'Email'],
              ['phone', 'Phone'],
              ['website', 'Website'],
              ['location', 'Location'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              {label}
              <input aria-label={label} className={inputClass} value={input[key]} onChange={(e) => patch({ [key]: e.target.value })} />
            </label>
          ))}

          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Layout
            <select
              aria-label="Layout"
              className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-2 text-sm text-slate-600 dark:text-slate-300"
              value={input.layout}
              onChange={(e) => patch({ layout: e.target.value as SignatureLayout })}
            >
              {LAYOUTS.map((layout) => (
                <option key={layout.id} value={layout.id}>
                  {layout.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Photo</span>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload size={14} /> Upload photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  aria-label="Upload photo"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) onPickPhoto(file)
                    e.target.value = ''
                  }}
                />
              </label>
              {input.photo ? (
                <button
                  type="button"
                  aria-label="Remove photo"
                  onClick={() => patch({ photo: '' })}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                >
                  <Trash2 size={14} /> Remove photo
                </button>
              ) : null}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
            Accent
            <input aria-label="Accent" type="color" className="h-8 w-16 rounded-md border border-slate-200 dark:border-slate-700" value={input.accent} onChange={(e) => patch({ accent: e.target.value })} />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500">Social links</span>
            {input.socials.map((social) => (
              <div key={social.id} className="flex gap-1.5">
                <select
                  aria-label="Network"
                  className="rounded-md border border-slate-200 dark:border-slate-700 px-2 text-sm text-slate-600 dark:text-slate-300"
                  value={social.label}
                  onChange={(e) =>
                    patch({ socials: input.socials.map((entry) => (entry.id === social.id ? { ...entry, label: e.target.value } : entry)) })
                  }
                >
                  {SOCIAL_PRESETS.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset}
                    </option>
                  ))}
                </select>
                <input
                  aria-label="Social url"
                  className={inputClass}
                  value={social.url}
                  onChange={(e) =>
                    patch({ socials: input.socials.map((entry) => (entry.id === social.id ? { ...entry, url: e.target.value } : entry)) })
                  }
                />
                <button
                  type="button"
                  aria-label="Remove social"
                  onClick={() => patch({ socials: input.socials.filter((entry) => entry.id !== social.id) })}
                  className="px-1 text-slate-400 dark:text-slate-500 hover:text-red-500"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => patch({ socials: [...input.socials, { id: uid(), label: 'GitHub', url: '' }] })}
              className="inline-flex items-center gap-1.5 self-start rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus size={13} /> Add social
            </button>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500">Preview</span>
            <div className="mt-3" dangerouslySetInnerHTML={{ __html: html }} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copySignature}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              <Copy size={15} /> Copy signature
            </button>
            <button
              type="button"
              onClick={() => copy(html, 'HTML source copied')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Code size={15} /> Copy HTML source
            </button>
            <button
              type="button"
              onClick={() => copy(signatureText(input), 'Text copied')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Copy size={15} /> Copy plain text
            </button>
            <button
              type="button"
              onClick={() => downloadBlob(new Blob([signatureVCard(input)], { type: 'text/vcard' }), 'contact.vcf')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download size={15} /> Download vCard
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Paste the copied signature into <strong className="font-medium text-slate-600 dark:text-slate-300">Gmail</strong>: Settings → See all
            settings → Signature, or <strong className="font-medium text-slate-600 dark:text-slate-300">Outlook</strong>: Settings → Mail → Compose
            and reply.
          </p>
          <details className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-xs text-slate-500 dark:text-slate-400 shadow-sm">
            <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-300">HTML source</summary>
            <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all font-mono text-[11px]">{html}</pre>
          </details>
        </section>
      </main>
    </div>
  )
}

export default SignatureApp
