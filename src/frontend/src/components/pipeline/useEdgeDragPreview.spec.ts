import { afterEach, describe, expect, it } from 'vitest'

import { useEdgeDragPreview } from './useEdgeDragPreview'

describe('useEdgeDragPreview', () => {
  afterEach(() => {
    useEdgeDragPreview().clear()
  })

  it('拖动单个节点时其入边与出边均命中预览', () => {
    const drag = useEdgeDragPreview()
    drag.start(['n2'])
    expect(drag.isDragging('n1', 'n2')).toBe(true)
    expect(drag.isDragging('n2', 'n3')).toBe(true)
    expect(drag.isDragging('n1', 'n3')).toBe(false)
    drag.stop(['n2'])
    expect(drag.isDragging('n1', 'n2')).toBe(false)
    expect(drag.isDragging('n2', 'n3')).toBe(false)
  })

  it('多选拖动时仅松开部分节点仍保持其余节点的关联边预览', () => {
    const drag = useEdgeDragPreview()
    drag.start(['n1', 'n2', ''])
    expect(drag.isDragging('n1', 'n3')).toBe(true)
    drag.stop(['n1'])
    expect(drag.isDragging('n1', 'n3')).toBe(false)
    expect(drag.isDragging('n2', 'n3')).toBe(true)
    drag.clear()
    expect(drag.isDragging('n2', 'n3')).toBe(false)
  })
})
