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
  RiStickyNoteLine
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
  comment: { color: '#78716c', dark: '#57534e', icon: RiStickyNoteLine }
}

export type NodeCategoryId = 'trigger' | 'data' | 'codec' | 'crypto' | 'script' | 'note'

export interface NodeCategoryMeta {
  id: NodeCategoryId
  labelKey: string
  kinds: PipelineNodeKind[]
}

/** 节点面板/右键子菜单的分类顺序；新增节点在此登记所属分类即可。 */
export const NODE_CATEGORIES: NodeCategoryMeta[] = [
  { id: 'trigger', labelKey: 'pipeline.node.categories.trigger', kinds: ['inject', 'debug'] },
  { id: 'data', labelKey: 'pipeline.node.categories.data', kinds: ['extract', 'template'] },
  { id: 'codec', labelKey: 'pipeline.node.categories.codec', kinds: ['decode', 'encode'] },
  { id: 'crypto', labelKey: 'pipeline.node.categories.crypto', kinds: ['decrypt', 'encrypt', 'hash'] },
  { id: 'script', labelKey: 'pipeline.node.categories.script', kinds: ['goScript'] },
  { id: 'note', labelKey: 'pipeline.node.categories.note', kinds: ['comment'] }
]

/** 目标端口（左）：注释节点无端口，注入节点只出不进。 */
export function nodeHasTarget(kind: PipelineNodeKind): boolean {
  return kind !== 'inject' && kind !== 'comment'
}

/** 源端口（右）：注释节点无端口。 */
export function nodeHasSource(kind: PipelineNodeKind): boolean {
  return kind !== 'comment'
}

/** 钩子色标（侧栏图列表左侧色条）。 */
export const HOOK_COLORS: Record<HookPoint, string> = {
  preSend: '#d97706',
  postSend: '#94a3b8',
  postReceive: '#3b82f6',
  preDisplay: '#16a34a',
  postDisplay: '#94a3b8'
}
