/** 贝塞尔连线路径（与 vue-flow 默认 Bezier 同款，自写避免深泛型 props 的 TS2589）。 */
export function bezierPath(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number
): string {
  const distance = Math.max(Math.abs(targetX - sourceX) / 2, 24)
  return `M ${sourceX} ${sourceY} C ${sourceX + distance} ${sourceY}, ${targetX - distance} ${targetY}, ${targetX} ${targetY}`
}
