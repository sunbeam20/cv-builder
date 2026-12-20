import { describe, expect, it } from 'vitest'
import {
  createCard,
  createColumn,
  emptyBoard,
  findColumnId,
  moveCard,
  removeCardFromColumns,
  resolveDrop,
  type Column,
} from './model'

const columns = (): Column[] => {
  const a = { ...createColumn('A'), id: 'a', cardIds: ['c1', 'c2'] }
  const b = { ...createColumn('B'), id: 'b', cardIds: ['c3'] }
  return [a, b]
}

describe('emptyBoard', () => {
  it('starts with three columns and no cards', () => {
    const board = emptyBoard()
    expect(board.columns).toHaveLength(3)
    expect(Object.keys(board.cards)).toHaveLength(0)
  })
})

describe('createCard', () => {
  it('trims labels and defaults priority', () => {
    const card = createCard({ title: '  Task ', labels: [' a ', '', 'b'] })
    expect(card.title).toBe('Task')
    expect(card.labels).toEqual(['a', 'b'])
    expect(card.priority).toBe('medium')
  })
})

describe('findColumnId / removeCardFromColumns', () => {
  it('locates the owning column', () => {
    expect(findColumnId(columns(), 'c3')).toBe('b')
    expect(findColumnId(columns(), 'nope')).toBeNull()
  })

  it('removes a card from its column', () => {
    const list = columns()
    removeCardFromColumns(list, 'c2')
    expect(list[0]?.cardIds).toEqual(['c1'])
  })
})

describe('moveCard', () => {
  it('appends to the target column by default', () => {
    const list = columns()
    moveCard(list, 'c1', 'b')
    expect(list[0]?.cardIds).toEqual(['c2'])
    expect(list[1]?.cardIds).toEqual(['c3', 'c1'])
  })

  it('inserts at a given index', () => {
    const list = columns()
    moveCard(list, 'c2', 'b', 0)
    expect(list[1]?.cardIds).toEqual(['c2', 'c3'])
  })

  it('reorders within a column', () => {
    const list = columns()
    moveCard(list, 'c1', 'a', 1)
    expect(list[0]?.cardIds).toEqual(['c2', 'c1'])
    moveCard(list, 'c1', 'a', 0)
    expect(list[0]?.cardIds).toEqual(['c1', 'c2'])
  })

  it('leaves the columns untouched when the card is already in place', () => {
    const list = columns()
    const before = list[0]!.cardIds
    moveCard(list, 'c2', 'a', 1)
    moveCard(list, 'c2', 'a')
    expect(list[0]!.cardIds).toBe(before)
    expect(before).toEqual(['c1', 'c2'])
  })

  it('ignores unknown columns', () => {
    const list = columns()
    moveCard(list, 'c1', 'missing')
    expect(list[0]?.cardIds).toEqual(['c1', 'c2'])
  })
})

describe('resolveDrop', () => {
  const board = (): Column[] => [
    { ...createColumn('A'), id: 'a', cardIds: ['c1', 'c2', 'c3'] },
    { ...createColumn('B'), id: 'b', cardIds: ['c4'] },
    { ...createColumn('C'), id: 'c', cardIds: [] },
  ]

  const drop = (activeId: string, overId: string) => {
    const list = board()
    const target = resolveDrop(list, activeId, overId)
    if (target) moveCard(list, activeId, target.columnId, target.index)
    return list.map((column) => column.cardIds)
  }

  it('reorders within a column, down and up', () => {
    expect(drop('c1', 'c3')).toEqual([['c2', 'c3', 'c1'], ['c4'], []])
    expect(drop('c3', 'c1')).toEqual([['c3', 'c1', 'c2'], ['c4'], []])
  })

  it('puts a card before the card it is dropped on in another column', () => {
    expect(drop('c2', 'c4')).toEqual([['c1', 'c3'], ['c2', 'c4'], []])
  })

  it('puts a card at the end of a column dropped on its free space', () => {
    expect(drop('c1', 'b')).toEqual([['c2', 'c3'], ['c4', 'c1'], []])
    expect(drop('c1', 'c')).toEqual([['c2', 'c3'], ['c4'], ['c1']])
    expect(drop('c1', 'a')).toEqual([['c2', 'c3', 'c1'], ['c4'], []])
  })

  it('does nothing when dropped on itself or something unknown', () => {
    expect(resolveDrop(board(), 'c1', 'c1')).toBeNull()
    expect(resolveDrop(board(), 'c1', 'nope')).toBeNull()
  })
})
