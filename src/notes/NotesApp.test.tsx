import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { NotesApp } from './NotesApp'
import { useNotesStore } from './store'
import { createNote } from './model'

beforeEach(() => {
  localStorage.clear()
  useNotesStore.setState({ notes: [createNote('# Hello world')] })
})

describe('NotesApp', () => {
  it('shows a live preview of the active note', () => {
    render(<NotesApp />)
    expect(screen.getByLabelText('Preview').innerHTML).toContain('<h1>Hello world</h1>')
  })

  it('updates the preview as you type', () => {
    render(<NotesApp />)
    fireEvent.change(screen.getByLabelText('Markdown'), { target: { value: '## New heading' } })
    expect(screen.getByLabelText('Preview').innerHTML).toContain('<h2>New heading</h2>')
  })

  it('creates a new note', () => {
    render(<NotesApp />)
    fireEvent.click(screen.getByRole('button', { name: /New note/i }))
    expect(screen.getByLabelText('Markdown')).toHaveValue('# New note\n\n')
  })

  it('filters notes by search', () => {
    render(<NotesApp />)
    fireEvent.change(screen.getByLabelText('Search notes'), { target: { value: 'zzz' } })
    expect(screen.getByText(/No notes match/i)).toBeInTheDocument()
  })

  it('shows a first-time empty state with a New note action when there are no notes', () => {
    useNotesStore.setState({ notes: [] })
    render(<NotesApp />)
    expect(screen.queryByText(/No notes match/i)).not.toBeInTheDocument()
    expect(screen.getByText('No notes yet')).toBeInTheDocument()
    const emptyState = screen.getByText('No notes yet').closest('div')!.parentElement!
    fireEvent.click(within(emptyState).getByRole('button', { name: /New note/i }))
    expect(useNotesStore.getState().notes).toHaveLength(1)
    expect(screen.getByLabelText('Markdown')).toHaveValue('# New note\n\n')
  })
})
