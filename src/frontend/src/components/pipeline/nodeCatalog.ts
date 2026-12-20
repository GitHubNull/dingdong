/**
 * 节点类别元数据：图标与类别色（亮暗主题通用的语义色板）。
 * 视觉基准：Node-RED 经典节点（左图标格 + 类别色 + 大圆端口）。
 */

import type { Component } from 'vue'
import {
  RiSendPlaneLine,
  RiFilterLine,
  RiBracesLine,
  RiArrowDownWideLine,
  RiArrowUpWideLine,
  RiLockUnlockLine,
  RiLockLine,
  RiHashtag,
  RiCodeSSlashLine,
  RiBugLine,
  RiStickyNoteLine,
  RiFunctionLine,
  RiGitBranchLine,
  RiEdit2Line,
  RiScalesLine,
  RiText,
  RiTimeLine,
  RiTimerFlashLine,
  RiTerminalBoxLine,
  RiFilter2Line,
  RiCalendarScheduleLine,
  RiLoginBoxLine,
  RiLogoutBoxLine,
  RiGlobalLine,
  RiSplitCellsHorizontal,
  RiMergeCellsHorizontal,
  RiSortAsc,
  RiStackLine,
  RiFileExcelLine,
  RiHtml5Line,
  RiCodeBoxLine,
  RiCodeLine,
  RiFileListLine,
  RiFileAddLine,
  RiFileSearchLine,
  RiLoginCircleLine,
  RiLogoutCircleRLine
} from '@remixicon/vue'

import type { HookPoint, PipelineNodeKind } from '@/services/api/pipelineTypes'

export interface NodeKindMeta {
  color: string
  /** 图标格底色（类别色的深色变体，白字图标）。 */
  dark: string
  icon: Component
}

export const NODE_KIND_META: Record<PipelineNodeKind, NodeKindMeta> = {
  inject: { color: '#6366f1', dark: '#4f46e5', icon: RiSendPlaneLine },
  extract: { color: '#3b82f6', dark: '#2563eb', icon: RiFilterLine },
  template: { color: '#8b5cf6', dark: '#7c3aed', icon: RiBracesLine },
  decode: { color: '#0d9488', dark: '#0f766e', icon: RiArrowDownWideLine },
  encode: { color: '#0d9488', dark: '#0f766e', icon: RiArrowUpWideLine },
  decrypt: { color: '#16a34a', dark: '#15803d', icon: RiLockUnlockLine },
  encrypt: { color: '#d97706', dark: '#b45309', icon: RiLockLine },
  hash: { color: '#64748b', dark: '#475569', icon: RiHashtag },
  goScript: { color: '#0891b2', dark: '#0e7490', icon: RiCodeSSlashLine },
  debug: { color: '#65a30d', dark: '#4d7c0f', icon: RiBugLine },
  comment: { color: '#78716c', dark: '#57534e', icon: RiStickyNoteLine },
  hookIn: { color: '#2563eb', dark: '#1d4ed8', icon: RiLoginCircleLine },
  hookOut: { color: '#16a34a', dark: '#15803d', icon: RiLogoutCircleRLine },
  function: { color: '#7c3aed', dark: '#6d28d9', icon: RiFunctionLine },
  switch: { color: '#db2777', dark: '#be185d', icon: RiGitBranchLine },
  change: { color: '#2563eb', dark: '#1d4ed8', icon: RiEdit2Line },
  range: { color: '#0891b2', dark: '#0e7490', icon: RiScalesLine },
  textTemplate: { color: '#8b5cf6', dark: '#7c3aed', icon: RiText },
  delay: { color: '#ca8a04', dark: '#a16207', icon: RiTimeLine },
  trigger: { color: '#dc2626', dark: '#b91c1c', icon: RiTimerFlashLine },
  exec: { color: '#334155', dark: '#1e293b', icon: RiTerminalBoxLine },
  filter: { color: '#059669', dark: '#047857', icon: RiFilter2Line },
  timeRange: { color: '#ea580c', dark: '#c2410c', icon: RiCalendarScheduleLine },
  httpIn: { color: '#0284c7', dark: '#0369a1', icon: RiLoginBoxLine },
  httpResponse: { color: '#0284c7', dark: '#0369a1', icon: RiLogoutBoxLine },
  httpRequest: { color: '#0284c7', dark: '#0369a1', icon: RiGlobalLine },
  split: { color: '#0d9488', dark: '#0f766e', icon: RiSplitCellsHorizontal },
  join: { color: '#0d9488', dark: '#0f766e', icon: RiMergeCellsHorizontal },
  sort: { color: '#0d9488', dark: '#0f766e', icon: RiSortAsc },
  batch: { color: '#0d9488', dark: '#0f766e', icon: RiStackLine },
  csv: { color: '#65a30d', dark: '#4d7c0f', icon: RiFileExcelLine },
  html: { color: '#ea580c', dark: '#c2410c', icon: RiHtml5Line },
  json: { color: '#65a30d', dark: '#4d7c0f', icon: RiCodeBoxLine },
  xml: { color: '#65a30d', dark: '#4d7c0f', icon: RiCodeLine },
  yaml: { color: '#65a30d', dark: '#4d7c0f', icon: RiFileListLine },
  fileWrite: { color: '#57534e', dark: '#44403c', icon: RiFileAddLine },
  fileRead: { color: '#57534e', dark: '#44403c', icon: RiFileSearchLine }
}

export type NodeCategoryId =
  | 'trigger'
  | 'function'
  | 'data'
  | 'network'
  | 'sequence'
  | 'parse'
  | 'storage'
  | 'codec'
  | 'crypto'
  | 'script'
  | 'note'

export interface NodeCategoryMeta {
  id: NodeCategoryId
  labelKey: string
  kinds: PipelineNodeKind[]
}

/** 节点面板/右键子菜单的分类顺序；新增节点在此登记所属分类即可。 */
export const NODE_CATEGORIES: NodeCategoryMeta[] = [
  { id: 'trigger', labelKey: 'pipeline.node.categories.trigger', kinds: ['inject', 'debug'] },
  {
    id: 'function',
    labelKey: 'pipeline.node.categories.function',
    kinds: [
      'function',
      'switch',
      'change',
      'range',
      'textTemplate',
      'delay',
      'trigger',
      'exec',
      'filter',
      'timeRange'
    ]
  },
  { id: 'data', labelKey: 'pipeline.node.categories.data', kinds: ['extract', 'template'] },
  {
    id: 'network',
    labelKey: 'pipeline.node.categories.network',
    kinds: ['httpIn', 'httpResponse', 'httpRequest']
  },
  {
    id: 'sequence',
    labelKey: 'pipeline.node.categories.sequence',
    kinds: ['split', 'join', 'sort', 'batch']
  },
  {
    id: 'parse',
    labelKey: 'pipeline.node.categories.parse',
    kinds: ['csv', 'html', 'json', 'xml', 'yaml']
  },
  { id: 'storage', labelKey: 'pipeline.node.categories.storage', kinds: ['fileWrite', 'fileRead'] },
  { id: 'codec', labelKey: 'pipeline.node.categories.codec', kinds: ['decode', 'encode'] },
  {
    id: 'crypto',
    labelKey: 'pipeline.node.categories.crypto',
    kinds: ['decrypt', 'encrypt', 'hash']
  },
  { id: 'script', labelKey: 'pipeline.node.categories.script', kinds: ['goScript'] },
  { id: 'note', labelKey: 'pipeline.node.categories.note', kinds: ['comment'] }
]

/** 目标端口（左）：注释无端口；注入与钩子输入只出不进。 */
export function nodeHasTarget(kind: PipelineNodeKind): boolean {
  return kind !== 'inject' && kind !== 'comment' && kind !== 'hookIn'
}

/** 源端口（右）：注释无端口；调试与钩子输出是终点节点，只进不出。 */
export function nodeHasSource(kind: PipelineNodeKind): boolean {
  return kind !== 'comment' && kind !== 'debug' && kind !== 'hookOut'
}

/** 图边界锚点（钩子输入/输出）：自动维护，每图至多一个，不可删除/复制/剪切。 */
export function isBoundaryKind(kind: PipelineNodeKind): boolean {
  return kind === 'hookIn' || kind === 'hookOut'
}

/** 钩子色标（侧栏图列表左侧色条）。 */
export const HOOK_COLORS: Record<HookPoint, string> = {
  preSend: '#d97706',
  postSend: '#94a3b8',
  postReceive: '#3b82f6',
  preDisplay: '#16a34a',
  postDisplay: '#94a3b8',
  manual: '#7c3aed'
}
