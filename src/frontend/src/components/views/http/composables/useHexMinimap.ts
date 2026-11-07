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

export function sampledLineIndices(lineCount: number, pixelHeight: number): number[] {
  const sampleCount = Math.min(Math.max(0, lineCount), Math.max(0, Math.floor(pixelHeight)))
  return Array.from({ length: sampleCount }, (_, index) => sampleCount === 1
    ? 0
    : Math.round(index * (lineCount - 1) / (sampleCount - 1)))
}
