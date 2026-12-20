import { beforeEach, describe, expect, it } from 'vitest'
import { useCoverStore } from './store'
import { emptyLetter, emptySender } from './model'

const cvSender = { ...emptySender(), name: 'Jordan Avery', email: 'jordan@cv.com' }

beforeEach(() => {
  localStorage.clear()
  useCoverStore.setState({ letters: [emptyLetter()], sender: emptySender() })
})

const letter = (id: string) => useCoverStore.getState().letters.find((item) => item.id === id)!

describe('cover letter store', () => {
  it('signs a new letter from the CV profile when no letter is signed yet', () => {
    const id = useCoverStore.getState().addLetter(cvSender)
    expect(letter(id).sender).toEqual(cvSender)
  })

  it('signs a new letter like the last edited one, over the CV profile', () => {
    const { letters, updateLetter, addLetter } = useCoverStore.getState()
    updateLetter(letters[0].id, { sender: { ...emptySender(), name: 'Sam Writer', phone: '0123' } })
    expect(useCoverStore.getState().sender.name).toBe('Sam Writer')

    const id = addLetter(cvSender)
    expect(letter(id).sender).toMatchObject({ name: 'Sam Writer', phone: '0123' })
    expect(letter(id).sender).not.toBe(useCoverStore.getState().sender)
  })

  it('falls back to a signed letter when the shared sender was never set (older saves)', () => {
    useCoverStore.setState({
      letters: [{ ...emptyLetter(), sender: { ...emptySender(), name: 'Saved Before' } }],
      sender: emptySender(),
    })
    const id = useCoverStore.getState().addLetter(cvSender)
    expect(letter(id).sender.name).toBe('Saved Before')
  })

  it('starts blank with nothing to sign from', () => {
    const id = useCoverStore.getState().addLetter()
    expect(letter(id).sender).toEqual(emptySender())
  })
})
