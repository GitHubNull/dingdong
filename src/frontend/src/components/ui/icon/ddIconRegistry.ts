import { DD_ICON_NAMES_NAV } from './ddIconNamesNav'
import { DD_ICON_NAMES_PLUGIN } from './ddIconNamesPlugin'
import { DD_ICON_NAMES_DOMAIN } from './ddIconNamesDomain'
import { DD_ICON_NAMES_STATE } from './ddIconNamesState'

/** 全部 DdIcon 图标名称（联合类型，组件 props 与查表均以此为准）。 */
export const DD_ICON_NAMES = [
  ...DD_ICON_NAMES_NAV,
  ...DD_ICON_NAMES_PLUGIN,
  ...DD_ICON_NAMES_DOMAIN,
  ...DD_ICON_NAMES_STATE
] as const

export type DdIconName = (typeof DD_ICON_NAMES)[number]

export const DD_ICON_NAME_SET: ReadonlySet<string> = new Set(DD_ICON_NAMES)

export function isDdIconName(name: string): name is DdIconName {
  return DD_ICON_NAME_SET.has(name)
}

/** SVG 源文件内容（含外层 <svg> 标签）；key 为 dd-<kebab> 名称。 */
const modules = import.meta.glob('../../../assets/icons/dd-*.svg', {
  as: 'raw',
  eager: true
}) as Record<string, string>

const solidModules = import.meta.glob('../../../assets/icons/solid/dd-*.svg', {
  as: 'raw',
  eager: true
}) as Record<string, string>

function toName(path: string): string {
  return path.replace(/^.*\//, '').replace(/\.svg$/, '')
}

function extractInner(svg: string): string {
  return svg
    .replace(/<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .trim()
}

/** 图标内层片段（已剥外层标签，可直接嵌入 <svg viewBox="0 0 24 24">）。 */
export const DD_ICON_INNER: Record<DdIconName, string> = Object.fromEntries(
  Object.entries(modules).map(([path, svg]) => [toName(path), extractInner(svg)])
) as Record<DdIconName, string>

/** 实心变体内层片段；key 集合与线性版一致（scripts/check-icons.mjs 强校验）。 */
export const DD_ICON_SOLID_INNER: Record<DdIconName, string> = Object.fromEntries(
  Object.entries(solidModules).map(([path, svg]) => [toName(path), extractInner(svg)])
) as Record<DdIconName, string>
