// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import {
  buildHexShotNode,
  FULL_SHOT_MAX_LINES,
  FullShotTooLargeError,
  scrollOffsetStyle
} from './messageScreenshot'
import {
  buildCanvasRows,
  computeRenderScale,
  wrapSegmentWidths
} from './messageShotCanvas'
import {
  CANVAS_SHOT_MAX_CHUNK_HEIGHT,
  FULL_SHOT_MAX_PIXELS,
  SHOT_DISPLAY_MAX_ROWS
} from './messageShotLimits'

describe('scrollOffsetStyle', () => {
  it('offsets frozen content by the current scroll position', () => {
    expect(scrollOffsetStyle(120, 4)).toBe('position:relative;top:-120px;left:-4px;')
  })

  it('keeps zero offsets at the origin', () => {
    expect(scrollOffsetStyle(0, 0)).toBe('position:relative;top:0px;left:0px;')
  })
})

describe('buildHexShotNode', () => {
  function makeHexView(rows: number): HTMLElement {
    const root = document.createElement('div')
    root.className = 'http-hex-view'
    const scroll = document.createElement('div')
    scroll.className = 'hex-scroll'
    for (let i = 0; i < rows; i++) {
      const row = document.createElement('div')
      row.className = 'hex-row hex-data-row'
      scroll.appendChild(row)
    }
    const minimap = document.createElement('div')
    minimap.className = 'hex-minimap'
    root.append(scroll, minimap)
    return root
  }

  it('drops the minimap and unlocks the scroll container', () => {
    const { node, lines } = buildHexShotNode(makeHexView(3))
    expect(lines).toBe(3)
    expect(node.querySelector('.hex-minimap')).toBeNull()
    expect(node.querySelectorAll('.hex-data-row')).toHaveLength(3)
    const scroll = node.querySelector<HTMLElement>('.hex-scroll')
    expect(scroll?.style.overflow).toBe('visible')
    expect(node.style.height).toBe('auto')
  })

  it('rejects dumps beyond the line limit', () => {
    expect(() => buildHexShotNode(makeHexView(FULL_SHOT_MAX_LINES + 1))).toThrow(FullShotTooLargeError)
  })
})

/** 等宽测量：ASCII=1、CJK=2（Sarasa Mono 1:2 比例） */
const measureChar = (char: string): number => ((char.codePointAt(0) ?? 0) > 0xff ? 2 : 1)

describe('wrapSegmentWidths', () => {
  it('splits ascii lines by pixel width budget', () => {
    expect(wrapSegmentWidths('abcdef', measureChar, 4)).toEqual([
      { start: 0, end: 4 },
      { start: 4, end: 6 }
    ])
  })

  it('counts CJK characters as double width', () => {
    const wide = wrapSegmentWidths('中文中文', measureChar, 4).map(seg => '中文中文'.slice(seg.start, seg.end))
    expect(wide).toEqual(['中文', '中文'])
    expect(wrapSegmentWidths('a中b', measureChar, 4)).toEqual([{ start: 0, end: 3 }])
    const mixed = wrapSegmentWidths('a中b', measureChar, 2)
    expect(mixed.map(seg => 'a中b'.slice(seg.start, seg.end))).toEqual(['a', '中', 'b'])
  })

  it('keeps empty and undersized lines intact', () => {
    expect(wrapSegmentWidths('', measureChar, 4)).toEqual([{ start: 0, end: 0 }])
    expect(wrapSegmentWidths('line', measureChar, 40)).toEqual([{ start: 0, end: 4 }])
  })
})

describe('buildCanvasRows', () => {
  it('splits oversized wrapped lines with continuation rows and line numbers', () => {
    const { rows, lines } = buildCanvasRows(
      { text: 'aa\nbbbbbb', softWrap: true, showEol: true },
      measureChar,
      2
    )
    expect(lines).toBe(2)
    expect(rows.map(row => row.lineNumber)).toEqual([1, 2, null, null])
    expect(rows.map(row => row.text)).toEqual(['aa', 'bb', 'bb', 'bb'])
    // 只有被换行终止的逻辑行（第一行）末段带 EOL 标记
    expect(rows.map(row => row.eol)).toEqual([true, false, false, false])
  })

  it('keeps one row per logical line without wrapping', () => {
    const noWrap = buildCanvasRows(
      { text: 'a\nb', softWrap: false, showEol: false },
      measureChar,
      1
    )
    expect(noWrap.rows.map(row => row.lineNumber)).toEqual([1, 2])
    expect(noWrap.rows.map(row => row.text)).toEqual(['a', 'b'])
  })

  it('tracks global offsets across wrapped segments', () => {
    const { rows } = buildCanvasRows(
      { text: 'ab\ncdef', softWrap: true, showEol: false },
      measureChar,
      2
    )
    expect(rows.map(row => [row.offset, row.text])).toEqual([
      [0, 'ab'],
      [3, 'cd'],
      [5, 'ef']
    ])
  })

  it('rejects documents beyond the logical or display line limits', () => {
    const tooManyLines = Array.from({ length: FULL_SHOT_MAX_LINES + 1 }, () => 'x').join('\n')
    expect(() =>
      buildCanvasRows({ text: tooManyLines, softWrap: true, showEol: false }, measureChar, 100)
    ).toThrow(FullShotTooLargeError)
    const tooManyDisplayRows = 'a'.repeat(SHOT_DISPLAY_MAX_ROWS + 1)
    expect(() =>
      buildCanvasRows({ text: tooManyDisplayRows, softWrap: true, showEol: false }, measureChar, 1)
    ).toThrow(FullShotTooLargeError)
  })
})

describe('computeRenderScale', () => {
  it('keeps 2x output for small messages', () => {
    expect(computeRenderScale(600, 2000)).toBe(2)
  })

  it('downscales large messages so output pixels stay within budget', () => {
    const width = 700
    const height = 57000
    const scale = computeRenderScale(width, height)
    expect(scale).toBeLessThan(2)
    expect(scale).toBeGreaterThan(1)
    expect(width * height * scale * scale).toBeLessThanOrEqual(FULL_SHOT_MAX_PIXELS)
  })

  it('rejects astronomically large messages below the minimum scale', () => {
    expect(() => computeRenderScale(2000, 10_000_000)).toThrow(FullShotTooLargeError)
  })

  it('keeps canvas chunk height safely below the WebKitGTK canvas ceiling', () => {
    expect(CANVAS_SHOT_MAX_CHUNK_HEIGHT).toBeLessThan(16384)
  })
})
