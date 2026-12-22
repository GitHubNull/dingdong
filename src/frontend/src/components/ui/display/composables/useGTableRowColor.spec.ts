import { describe, expect, it, vi } from 'vitest'
import { useGTableRowColor } from './useGTableRowColor'

describe('useGTableRowColor', () => {
  it('maps builtin colors to tailwind classes without inline style', () => {
    const { getRowColorClass, getRowColorStyle } = useGTableRowColor()
    expect(getRowColorClass({ color: '#ff4444' })).toBe('bg-red-50 border-l-4 border-red-400')
    expect(getRowColorClass({ color: '#44ff44' })).toBe('bg-green-50 border-l-4 border-green-400')
    expect(getRowColorClass({ color: '#4444ff' })).toBe('bg-blue-50 border-l-4 border-blue-400')
    expect(getRowColorClass({ color: '#ffff44' })).toBe('bg-yellow-50 border-l-4 border-yellow-400')
    expect(getRowColorStyle({ color: '#ff4444' })).toEqual({})
  })

  it('returns inline background and border for custom colors', () => {
    const { getRowColorClass, getRowColorStyle } = useGTableRowColor()
    expect(getRowColorClass({ color: '#123456' })).toBe('')
    expect(getRowColorStyle({ color: '#123456' })).toEqual({
      backgroundColor: '#12345620',
      borderLeft: '4px solid #123456'
    })
  })

  it('returns empty class/style without a color and logs nothing', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const { getRowColorClass, getRowColorStyle } = useGTableRowColor()

    expect(getRowColorClass(null)).toBe('')
    expect(getRowColorClass({ color: '' })).toBe('')
    expect(getRowColorStyle(null)).toEqual({})
    expect(getRowColorStyle({})).toEqual({})
    expect(log).not.toHaveBeenCalled()
    log.mockRestore()
  })
})
