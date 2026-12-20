import { beforeEach, describe, expect, it } from 'vitest'
import { useKanbanStore } from './store'
import { emptyBoard } from './model'

const board = () => useKanbanStore.getState().board
const firstColumn = () => board().columns[0]!

beforeEach(() => {
  localStorage.clear()
  useKanbanStore.setState({ board: emptyBoard() })
})

describe('kanban store', () => {
  it('renames a column, keeping inner spaces and trimming the ends', () => {
    useKanbanStore.getState().renameColumn(firstColumn().id, '  Ready now ')
    expect(firstColumn().title).toBe('Ready now')
  })

  it('keeps the old name when the new one is empty', () => {
    useKanbanStore.getState().renameColumn(firstColumn().id, '   ')
    expect(firstColumn().title).toBe('To do')
  })

  it('adds a card at a chosen position', () => {
    const { addCard } = useKanbanStore.getState()
    const columnId = firstColumn().id
    addCard(columnId, { title: 'First' })
    addCard(columnId, { title: 'Second' })
    addCard(columnId, { title: 'Top' }, 0)
    expect(firstColumn().cardIds.map((id) => board().cards[id]?.title)).toEqual(['Top', 'First', 'Second'])
  })

  it('cleans up an edited card like a new one', () => {
    useKanbanStore.getState().addCard(firstColumn().id, { title: 'Task' })
    const id = firstColumn().cardIds[0]!
    useKanbanStore.getState().updateCard(id, { title: '  Renamed ', description: ' Notes ', labels: ['a', ' b', '', ' '] })
    expect(board().cards[id]).toMatchObject({ title: 'Renamed', description: 'Notes', labels: ['a', 'b'] })
    useKanbanStore.getState().updateCard(id, { title: '   ' })
    expect(board().cards[id]?.title).toBe('Renamed')
  })
})
