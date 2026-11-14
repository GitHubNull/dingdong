import { describe, expect, it } from 'vitest'
import { deleteLineAt, isDeleteLineShortcut } from './deleteLine'

describe('deleteLineAt', () => {
  it('deletes the first line with its newline', () => {
    expect(deleteLineAt('a\nb\nc', 0, 0)).toEqual({ text: 'b\nc', caret: 0 })
  })

  it('deletes a middle line with its newline', () => {
    expect(deleteLineAt('a\nb\nc', 2, 2)).toEqual({ text: 'a\nc', caret: 2 })
  })

  it('deletes the last line including the preceding newline', () => {
    expect(deleteLineAt('a\nb\nc', 4, 4)).toEqual({ text: 'a\nb', caret: 3 })
  })

  it('deletes a caret line when the caret sits on its newline', () => {
    expect(deleteLineAt('a\nb', 1, 1)).toEqual({ text: 'b', caret: 0 })
  })

  it('deletes the only line of a single-line text', () => {
    expect(deleteLineAt('abc', 1, 1)).toEqual({ text: '', caret: 0 })
  })

  it('deletes all lines covered by a multi-line selection', () => {
    expect(deleteLineAt('a\nb\nc\nd', 2, 5)).toEqual({ text: 'a\nd', caret: 2 })
  })

  it('does not remove the following line when the selection ends at its start', () => {
    expect(deleteLineAt('a\nb\nc', 0, 2)).toEqual({ text: 'b\nc', caret: 0 })
  })

  it('deletes the whole text when the selection covers everything', () => {
    expect(deleteLineAt('a\nb\nc', 0, 5)).toEqual({ text: '', caret: 0 })
  })

  it('returns empty text for empty input', () => {
    expect(deleteLineAt('', 0, 0)).toEqual({ text: '', caret: 0 })
  })

  it('clamps out-of-range selections', () => {
    expect(deleteLineAt('a\nb', -5, 99)).toEqual({ text: '', caret: 0 })
  })
})

describe('isDeleteLineShortcut', () => {
  const event = (init: KeyboardEventInit) => init as KeyboardEvent

  it('matches Ctrl+D and Cmd+D', () => {
    expect(isDeleteLineShortcut(event({ key: 'd', ctrlKey: true }))).toBe(true)
    expect(isDeleteLineShortcut(event({ key: 'D', metaKey: true }))).toBe(true)
  })

  it('ignores other modifiers and keys', () => {
    expect(isDeleteLineShortcut(event({ key: 'd' }))).toBe(false)
    expect(isDeleteLineShortcut(event({ key: 'd', ctrlKey: true, shiftKey: true }))).toBe(false)
    expect(isDeleteLineShortcut(event({ key: 'd', ctrlKey: true, altKey: true }))).toBe(false)
    expect(isDeleteLineShortcut(event({ key: 'x', ctrlKey: true }))).toBe(false)
  })
})
