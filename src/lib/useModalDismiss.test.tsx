import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { useModalDismiss } from './useModalDismiss'

function Dialog({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('')
  // An inline callback: a new function on every render, as many parents write it.
  const ref = useModalDismiss(true, () => onClose())
  return (
    <div ref={ref} tabIndex={-1} role="dialog" aria-label="Test dialog">
      <input aria-label="Name" value={text} onChange={(event) => setText(event.target.value)} />
    </div>
  )
}

describe('useModalDismiss', () => {
  it('focuses the dialog on open, then leaves focus alone while typing', () => {
    render(<Dialog onClose={() => {}} />)
    expect(screen.getByRole('dialog')).toHaveFocus()
    const input = screen.getByLabelText('Name')
    input.focus()
    fireEvent.change(input, { target: { value: 'Ada' } })
    expect(input).toHaveFocus()
  })

  it('closes on Escape with the latest callback', () => {
    const onClose = vi.fn()
    render(<Dialog onClose={onClose} />)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
