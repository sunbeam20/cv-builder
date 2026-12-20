import { describe, expect, it } from 'vitest'
import { isValidElement, type ReactNode } from 'react'
import { pdf } from '@react-pdf/renderer'
import { CoverLetterPdf } from './CoverLetterPdf'
import { emptyLetter, emptySender, type CoverLetter } from './model'

const letter = (): CoverLetter => ({
  ...emptyLetter(),
  company: 'Acme',
  body: 'Body paragraph.',
  sender: { ...emptySender(), name: 'Jordan Avery', email: 'jordan@mail.com' },
})

/** Every text run in the document, in reading order. */
function textRuns(node: ReactNode): string[] {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)]
  if (Array.isArray(node)) return node.flatMap(textRuns)
  if (!isValidElement<{ children?: ReactNode }>(node)) return []
  const children = node.props.children
  // A <Text> holds one run, even when React splits it into several children.
  if (Array.isArray(children) && children.every((c) => typeof c === 'string' || typeof c === 'number')) {
    return [children.join('')]
  }
  return textRuns(children)
}

const runs = (value: CoverLetter) => textRuns(CoverLetterPdf({ letter: value }))

describe('CoverLetterPdf', () => {
  it('signs the letter with the sender name under the sign-off', () => {
    const text = runs(letter())
    const closing = text.lastIndexOf('Sincerely,')
    expect(closing).toBeGreaterThan(-1)
    expect(text[closing + 1]).toBe('Jordan Avery')
  })

  it('leaves the signature line out when there is no name', () => {
    const text = runs({ ...letter(), sender: emptySender() })
    expect(text[text.length - 1]).toBe('Sincerely,')
  })

  it('renders to a PDF', async () => {
    const blob = await pdf(<CoverLetterPdf letter={letter()} />).toBlob()
    expect(blob.size).toBeGreaterThan(0)
  })
})
