import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { KanbanApp } from './KanbanApp'
import { useKanbanStore } from './store'
import { emptyBoard } from './model'

const columns = () => useKanbanStore.getState().board.columns
const titlesIn = (index: number) => {
  const { board } = useKanbanStore.getState()
  return board.columns[index]!.cardIds.map((id) => board.cards[id]?.title)
}
const seed = (...titles: string[]) => {
  for (const title of titles) useKanbanStore.getState().addCard(columns()[0]!.id, { title })
}
const openCard = (title: string) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${title}`) }))
const save = () => fireEvent.click(screen.getByRole('button', { name: /Save card/i }))

beforeEach(() => {
  localStorage.clear()
  useKanbanStore.setState({ board: emptyBoard() })
})

describe('KanbanApp', () => {
  it('renders the default columns', () => {
    render(<KanbanApp />)
    expect(screen.getByDisplayValue('To do')).toBeInTheDocument()
    expect(screen.getByDisplayValue('In progress')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Done')).toBeInTheDocument()
  })

  it('adds a card through the editor', () => {
    render(<KanbanApp />)
    fireEvent.click(screen.getAllByRole('button', { name: /Add card/i })[0]!)
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Write tests' } })
    fireEvent.click(screen.getByRole('button', { name: /Save card/i }))
    expect(screen.getByText('Write tests')).toBeInTheDocument()
  })

  it('adds a new column', () => {
    render(<KanbanApp />)
    fireEvent.change(screen.getByLabelText('New column name'), { target: { value: 'Blocked' } })
    fireEvent.click(screen.getByRole('button', { name: 'Column' }))
    expect(screen.getByDisplayValue('Blocked')).toBeInTheDocument()
  })

  it('opens and edits an existing card', () => {
    render(<KanbanApp />)
    fireEvent.click(screen.getAllByRole('button', { name: /Add card/i })[0]!)
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Draft' } })
    fireEvent.click(screen.getByRole('button', { name: /Save card/i }))
    fireEvent.click(screen.getByRole('button', { name: /^Draft/ }))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Final' } })
    fireEvent.click(screen.getByRole('button', { name: /Save card/i }))
    expect(screen.getByText('Final')).toBeInTheDocument()
  })

  it('keeps spaces in a column name while typing and saves it on blur', () => {
    render(<KanbanApp />)
    const field = screen.getByLabelText('Rename column To do')
    fireEvent.change(field, { target: { value: 'Ready ' } })
    expect(field).toHaveValue('Ready ')
    fireEvent.change(field, { target: { value: 'Ready now ' } })
    expect(field).toHaveValue('Ready now ')
    fireEvent.blur(field)
    expect(columns()[0]!.title).toBe('Ready now')
    expect(screen.getByLabelText('Rename column Ready now')).toHaveValue('Ready now')
  })

  it('lets a column name be cleared while typing and restores it if left empty', () => {
    render(<KanbanApp />)
    const field = screen.getByLabelText('Rename column To do')
    fireEvent.change(field, { target: { value: '' } })
    expect(field).toHaveValue('')
    fireEvent.blur(field)
    expect(field).toHaveValue('To do')
    expect(columns()[0]!.title).toBe('To do')
  })

  it('saves a column name on Enter and drops the edit on Escape', () => {
    render(<KanbanApp />)
    const field = screen.getByLabelText('Rename column Done')
    fireEvent.change(field, { target: { value: '  Shipped  ' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(columns()[2]!.title).toBe('Shipped')
    fireEvent.change(field, { target: { value: 'Oops' } })
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(field).toHaveValue('Shipped')
    fireEvent.blur(field)
    expect(columns()[2]!.title).toBe('Shipped')
  })

  it('moves a card to another column from the editor', () => {
    seed('Alpha', 'Beta')
    render(<KanbanApp />)
    openCard('Alpha')
    fireEvent.change(screen.getByLabelText('Column'), { target: { value: columns()[2]!.id } })
    expect(screen.getByText('Position 1 of 1')).toBeInTheDocument()
    save()
    expect(titlesIn(0)).toEqual(['Beta'])
    expect(titlesIn(2)).toEqual(['Alpha'])
  })

  it('reorders a card within its column from the editor', () => {
    seed('Alpha', 'Beta', 'Gamma')
    render(<KanbanApp />)
    openCard('Gamma')
    expect(screen.getByText('Position 3 of 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Move down/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /Move up/ }))
    fireEvent.click(screen.getByRole('button', { name: /Move up/ }))
    expect(screen.getByText('Position 1 of 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Move up/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /Move down/ }))
    save()
    expect(titlesIn(0)).toEqual(['Alpha', 'Gamma', 'Beta'])
  })

  it('leaves the card where it was when the editor is closed without saving', () => {
    seed('Alpha', 'Beta')
    render(<KanbanApp />)
    openCard('Beta')
    fireEvent.click(screen.getByRole('button', { name: /Move up/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(titlesIn(0)).toEqual(['Alpha', 'Beta'])
  })

  it('places a new card in the chosen column and position', () => {
    seed('Alpha')
    useKanbanStore.getState().addCard(columns()[1]!.id, { title: 'Doing it' })
    render(<KanbanApp />)
    fireEvent.click(screen.getAllByRole('button', { name: /Add card/i })[0]!)
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Urgent' } })
    fireEvent.change(screen.getByLabelText('Column'), { target: { value: columns()[1]!.id } })
    expect(screen.getByText('Position 2 of 2')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Move up/ }))
    save()
    expect(titlesIn(0)).toEqual(['Alpha'])
    expect(titlesIn(1)).toEqual(['Urgent', 'Doing it'])
  })

  it('gives the drag handle a 32px target on touch screens', () => {
    seed('Alpha')
    render(<KanbanApp />)
    expect(screen.getByRole('button', { name: 'Drag Alpha' })).toHaveClass('pointer-coarse:h-8', 'pointer-coarse:w-8')
  })
})
