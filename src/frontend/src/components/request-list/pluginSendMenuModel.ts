import type { PluginSendTarget } from '@/composables/pluginSendTargets'

export interface PluginMenuHeader {
  name: string
  icon?: string | null
}

export interface PluginMenuLeaf {
  kind: 'leaf'
  key: string
  label: string
  target: PluginSendTarget
}

export interface PluginMenuSubmenu {
  kind: 'submenu'
  key: string
  label: string
  icon?: string | null
  children: PluginMenuNode[]
}

export type PluginMenuNode = PluginMenuLeaf | PluginMenuSubmenu

export interface PluginSendMenuModel {
  header?: PluginMenuHeader
  nodes: PluginMenuNode[]
}

interface PluginMenuOptions {
  selectionCount: number
  scanableCount: number
}

interface PluginBlock {
  id: string
  name: string
  icon?: string | null
  targets: PluginSendTarget[]
}

/** 构建「发送到插件」菜单模型：单插件出标题，多插件先列插件；分组按首次出现排序。 */
export function buildPluginSendMenu(
  targets: PluginSendTarget[],
  options: PluginMenuOptions
): PluginSendMenuModel {
  const multiSelect = options.selectionCount > 1
  const visible = targets
    .filter((target) => !target.singleSelectionOnly || !multiSelect)
    .map((target) =>
      multiSelect
        ? {
            ...target,
            hint: { scanable: options.scanableCount, total: options.selectionCount }
          }
        : { ...target, hint: undefined }
    )
  if (!visible.length) return { nodes: [] }

  const blocks = groupByPlugin(visible)
  if (blocks.length === 1) {
    const block = blocks[0]
    return {
      header: { name: block.name, icon: block.icon },
      nodes: buildPluginNodes(block.targets)
    }
  }
  return {
    nodes: blocks.map((block) => ({
      kind: 'submenu',
      key: `plugin:${block.id}`,
      label: block.name,
      icon: block.icon,
      children: buildPluginNodes(block.targets)
    }))
  }
}

function groupByPlugin(targets: PluginSendTarget[]): PluginBlock[] {
  const blocks: PluginBlock[] = []
  const byId = new Map<string, PluginBlock>()
  for (const target of targets) {
    let block = byId.get(target.pluginId)
    if (!block) {
      block = {
        id: target.pluginId,
        name: target.pluginName,
        icon: target.icon,
        targets: []
      }
      byId.set(target.pluginId, block)
      blocks.push(block)
    }
    block.targets.push(target)
  }
  return blocks
}

function buildPluginNodes(targets: PluginSendTarget[]): PluginMenuNode[] {
  const nodes: PluginMenuNode[] = []
  const groups = new Map<string, PluginMenuSubmenu>()
  for (const target of targets) {
    const group = target.group?.trim()
    if (!group) {
      nodes.push(leafOf(target))
      continue
    }
    let node = groups.get(group)
    if (!node) {
      node = {
        kind: 'submenu',
        key: `plugin:${target.pluginId}:group:${group}`,
        label: group,
        children: []
      }
      groups.set(group, node)
      nodes.push(node)
    }
    node.children.push(leafOf(target))
  }
  return nodes
}

function leafOf(target: PluginSendTarget): PluginMenuLeaf {
  return {
    kind: 'leaf',
    key: `plugin:${target.pluginId}:action:${target.actionId}`,
    label: target.label,
    target
  }
}
