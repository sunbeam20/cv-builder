import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { Toaster } from './Toaster'
import { toast, useToastStore } from '../../lib/toast'

beforeEach(() => {
  useToastStore.setState({ toasts: [] })
})

describe('Toaster', () => {
  it('closes a toast once its action runs, so Undo applies only once', () => {
    const undo = vi.fn()
    render(<Toaster />)
    act(() => {
      useToastStore.getState().push({
        message: 'Removed Acme',
        variant: 'info',
        duration: 6000,
        actions: [{ label: 'Undo', primary: true, onClick: undo }],
      })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(undo).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })

  it('renders notifications pushed through the toast helper', () => {
    render(<Toaster />)
    act(() => {
      toast.info('Heads up')
    })
    expect(screen.getByText('Heads up')).toBeInTheDocument()
  })

  it('renders action buttons for a confirm toast', () => {
    render(<Toaster />)
    act(() => {
      toast.confirm({ message: 'Clear data?', confirmLabel: 'Clear', onConfirm: () => {} })
    })
    expect(screen.getByText('Clear data?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  })

  it('shows an animated spinner for a loading toast', () => {
    const { container } = render(<Toaster />)
    act(() => {
      toast.loading('Preparing PDF…')
    })
    expect(screen.getByText('Preparing PDF…')).toBeInTheDocument()
    expect(container.querySelector('.animate-spin')).not.toBeNull()
  })

  it('uses the alert role for errors', () => {
    render(<Toaster />)
    act(() => {
      toast.error('Invalid file')
    })
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid file')
  })
})