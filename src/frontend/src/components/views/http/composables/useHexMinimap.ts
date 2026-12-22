export interface HexScrollMetrics {
  scrollTop: number
  clientHeight: number
  scrollHeight: number
}

export interface MinimapViewport {
  top: number
  height: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function calculateMinimapViewport(
  metrics: HexScrollMetrics,
  trackHeight: number,
  minimumHeight = 14
): MinimapViewport {
  const track = Math.max(0, trackHeight)
  if (metrics.scrollHeight <= metrics.clientHeight || metrics.scrollHeight <= 0) {
    return { top: 0, height: track }
  }
  const height = Math.min(track, Math.max(
    Math.min(minimumHeight, track),
    track * metrics.clientHeight / metrics.scrollHeight
  ))
  const maximumScroll = metrics.scrollHeight - metrics.clientHeight
  const ratio = maximumScroll > 0 ? clamp(metrics.scrollTop / maximumScroll, 0, 1) : 0
  return { top: ratio * (track - height), height }
}

export function scrollTopFromMinimapPointer(
  pointerY: number,
  trackHeight: number,
  metrics: HexScrollMetrics,
  minimumHeight = 14
): number {
  const maximumScroll = Math.max(0, metrics.scrollHeight - metrics.clientHeight)
  if (!maximumScroll) return 0
  const viewport = calculateMinimapViewport(metrics, trackHeight, minimumHeight)
  const availableTrack = trackHeight - viewport.height
  if (availableTrack <= 0) return 0
  const ratio = clamp((pointerY - viewport.height / 2) / availableTrack, 0, 1)
  return ratio * maximumScroll
}

/** 每个画布像素行对应的报文行下标：总是铺满整条轨道（行少于像素时一行占多像素，反之多行合并）。 */
export function sampledLineIndices(lineCount: number, pixelHeight: number): number[] {
  const lines = Math.max(0, Math.floor(lineCount))
  const rows = Math.max(0, Math.floor(pixelHeight))
  if (lines === 0 || rows === 0) return []
  if (rows === 1) return [0]
  return Array.from({ length: rows }, (_, row) => (
    Math.min(lines - 1, Math.round(row * (lines - 1) / (rows - 1)))
  ))
}
