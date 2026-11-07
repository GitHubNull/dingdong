/**
 * 通用类型定义
 */

// 基础实体类型
export interface BaseEntity {
  id: string | number
  createdAt: Date | string
  updatedAt: Date | string
}

// 选择状态类型
export interface SelectionState<T = string> {
  selectedIds: Set<T>
  currentId: T | null
  lastSelectedId: T | null
  selectAll: boolean
  indeterminate: boolean
}

// 分页状态类型
export interface PaginationState {
  currentPage: number
  pageSize: number
  totalItems: number
  totalPages: number
}

// 加载状态类型
export interface LoadingState {
  loading: boolean
  error: string | null
  lastUpdated: Date | null
}

// 搜索状态类型
export interface SearchState {
  query: string
  results: any[]
  loading: boolean
  total: number
  hasMore: boolean
}

// 文件信息类型
export interface FileInfo {
  name: string
  size: number
  type: string
  lastModified: Date
  path?: string
  content?: string | ArrayBuffer
}

// 验证结果类型
export interface ValidationResult {
  valid: boolean
  errors: string[]
  warnings: string[]
}

// 操作结果类型
export interface OperationResult<T = any> {
  success: boolean
  data?: T
  error?: string
  message?: string
  code?: number
}

// 时间范围类型
export interface TimeRange {
  start: Date
  end: Date
}

// 大小范围类型
export interface SizeRange {
  min: number
  max: number
}

// 数值范围类型
export interface NumberRange {
  min: number
  max: number
  step?: number
}

// 位置信息类型
export interface Position {
  x: number
  y: number
}

// 尺寸信息类型
export interface Size {
  width: number
  height: number
}

// 矩形区域类型
export interface Rectangle extends Position, Size {}

// 颜色类型
export type Color = string // CSS颜色值

// 事件处理器类型
export type EventHandler<T = Event> = (event: T) => void

// 异步事件处理器类型
export type AsyncEventHandler<T = Event> = (event: T) => Promise<void>

// 可选的深度部分类型
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P]
}

// 必需的深度类型
export type DeepRequired<T> = {
  [P in keyof T]-?: T[P] extends object ? DeepRequired<T[P]> : T[P]
}

// 键值对类型
export type KeyValuePair<K = string, V = any> = {
  key: K
  value: V
}

// 字典类型
export type Dictionary<T = any> = Record<string, T>

// 函数类型
export type Fn<T = any> = (...args: any[]) => T

// 异步函数类型
export type AsyncFn<T = any> = (...args: any[]) => Promise<T>

// 可为空类型
export type Nullable<T> = T | null

// 可为undefined类型
export type Optional<T> = T | undefined

// 获取Promise解析类型
export type Awaited<T> = T extends PromiseLike<infer U> ? U : T

// 排除null和undefined的类型
export type NonNullable<T> = T extends null | undefined ? never : T

// 条件类型工具
export type If<C extends boolean, T, F> = C extends true ? T : F

// 元组转联合类型
export type TupleToUnion<T extends readonly any[]> = T[number]

// 联合类型转交集类型
export type UnionToIntersection<U> = (U extends any ? (k: U) => void : never) extends (k: infer I) => void ? I : never