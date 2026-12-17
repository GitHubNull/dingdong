export const SHOT_PIXEL_RATIO = 2
/** 完整报文长图行数与输出像素上限：防御 WebKitGTK 大 foreignObject 栅格失败/OOM */
export const FULL_SHOT_MAX_LINES = 20000
export const FULL_SHOT_MAX_PIXELS = 1.2e8
/** 单张分段 DOM 高度上限（×dpr2=12000px，低于 WebKitGTK canvas 单边上限）；超出则分段栅格化后由后端拼接 */
export const FULL_SHOT_CHUNK_MAX_HEIGHT = 6000
/** Canvas 文本长图单段输出高度上限（px）：低于 16384 canvas 单边上限 */
export const CANVAS_SHOT_MAX_CHUNK_HEIGHT = 12000
/** 文本长图最大输出缩放像素总量（略低于 FULL_SHOT_MAX_PIXELS，留取整余量） */
export const SHOT_EXPORT_PIXEL_BUDGET = FULL_SHOT_MAX_PIXELS * 0.98
/** 文本长图最小渲染缩放（低于此值拒绝，防止天文数字量的报文） */
export const SHOT_MIN_RENDER_SCALE = 0.25
/** 文本长图最大显示行数（软换行展开后的物理行） */
export const SHOT_DISPLAY_MAX_ROWS = FULL_SHOT_MAX_LINES * 5
/** 分段 toPng 图片加载失败时的降级分片高度序列 */
export const SHOT_CHUNK_FALLBACK_HEIGHTS = [FULL_SHOT_CHUNK_MAX_HEIGHT, 3000, 1500]
/** canvas 单边输出像素上限：超过即拒绝，避免静默截断 */
export const SHOT_CANVAS_MAX_HEIGHT = 16000
/** 大行数长图位图异常小 → 判定为栅格化白图 */
export const BLANK_SHOT_MIN_BYTES = 16384
export const BLANK_SHOT_LINE_THRESHOLD = 50

/** 完整长图超出大小上限 */
export class FullShotTooLargeError extends Error {
  constructor() {
    super('full message shot exceeds size limits')
    this.name = 'FullShotTooLargeError'
  }
}

/** 完整长图被栅格化为空白（WebKitGTK 大 foreignObject 已知缺陷） */
export class FullShotBlankError extends Error {
  constructor() {
    super('full message shot rasterized blank')
    this.name = 'FullShotBlankError'
  }
}

/** 分段 toPng 失败（WebKitGTK 下多为 SVG foreignObject 图片加载事件），可降级更小分片重试 */
export class ShotChunkRenderError extends Error {
  constructor(readonly widthPx: number, readonly heightPx: number, cause: unknown) {
    super(`chunk ${widthPx}x${heightPx} render failed: ${describeShotError(cause)}`)
    this.name = 'ShotChunkRenderError'
  }
}

/** 把 Event/DOMException 等非 Error 抛出错转成可读诊断信息 */
export function describeShotError(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof Event !== 'undefined' && error instanceof Event) {
    const target = error.target as { tagName?: string } | null
    return `${error.type}${target?.tagName ? ` <${target.tagName.toLowerCase()}>` : ''}`
  }
  return String(error)
}
