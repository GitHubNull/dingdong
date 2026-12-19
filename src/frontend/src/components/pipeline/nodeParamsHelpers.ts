/**
 * 新节点参数面板共享模型：property（属性读取）与 writeRef（写入引用）的
 * 读写代理与选项表；供 NodeParams*.vue 复用，useNodeParams 不再增长。
 * 所有模型接受 params 的 computed 引用（切换同类型节点时代理始终指向当前节点）。
 */

import { computed, type ComputedRef, type WritableComputedRef } from 'vue'

type Params = Record<string, unknown>
export type ParamsRef = ComputedRef<Params>

function objectAt(params: Params, key: string): Record<string, unknown> {
  const value = params[key]
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return {}
}

/** property 对象读写：{"source": ..., "selector": ...}。 */
export function propertyModel(params: ParamsRef, key = 'property') {
  const source = computed({
    get: () => String(objectAt(params.value, key).source ?? 'body'),
    set: (value: string) => {
      params.value[key] = { ...objectAt(params.value, key), source: value }
    }
  })
  const selector = computed({
    get: () => String(objectAt(params.value, key).selector ?? ''),
    set: (value: string) => {
      params.value[key] = { ...objectAt(params.value, key), selector: value }
    }
  })
  return { source, selector }
}

export type WriteRefMode = 'var' | 'body' | 'jsonPointer' | 'formField' | 'header' | 'urlQuery'

/** writeRef 对象读写：{"var": name} 或 {"location": ..., "selector": ...}。 */
export function writeRefModel(params: ParamsRef, key: string) {
  const mode = computed<WriteRefMode>({
    get: () => {
      const object = objectAt(params.value, key)
      if (typeof object.var === 'string' && object.var !== '') return 'var'
      const location = String(object.location ?? 'body')
      return (
        ['body', 'jsonPointer', 'formField', 'header', 'urlQuery'].includes(location)
          ? location
          : 'body'
      ) as WriteRefMode
    },
    set: (value: WriteRefMode) => {
      const current = objectAt(params.value, key)
      if (value === 'var') {
        params.value[key] = { var: String(current.var ?? '') }
      } else {
        params.value[key] = { location: value, selector: String(current.selector ?? '') }
      }
    }
  })
  const varName = computed({
    get: () => String(objectAt(params.value, key).var ?? ''),
    set: (value: string) => {
      params.value[key] = { ...objectAt(params.value, key), var: value }
    }
  })
  const selector = computed({
    get: () => String(objectAt(params.value, key).selector ?? ''),
    set: (value: string) => {
      params.value[key] = { ...objectAt(params.value, key), selector: value }
    }
  })
  return { mode, varName, selector }
}

/** 数组参数读写（rules/windows 等）。 */
export function arrayParam<T>(params: ParamsRef, key: string): WritableComputedRef<T[]> {
  return computed({
    get: () => (Array.isArray(params.value[key]) ? (params.value[key] as T[]) : []),
    set: (value: T[]) => {
      params.value[key] = value
    }
  })
}

/** 布尔参数代理。 */
export function boolParam(params: ParamsRef, key: string): WritableComputedRef<boolean> {
  return computed({
    get: () => params.value[key] === true,
    set: (value: boolean) => {
      params.value[key] = value
    }
  })
}

export interface OptionItem {
  value: string
  label: string
}

/** 属性来源选项（含 var/meta）。 */
export function propertySourceOptions(t: (key: string) => string): OptionItem[] {
  return ['body', 'jsonPointer', 'formField', 'header', 'urlQuery', 'var', 'meta'].map(
    (value) => ({ value, label: t(`pipeline.params.propertySources.${value}`) })
  )
}

/** 写入位置选项（含变量）。 */
export function writeRefModeOptions(t: (key: string) => string): OptionItem[] {
  return (['body', 'jsonPointer', 'formField', 'header', 'urlQuery', 'var'] as WriteRefMode[]).map(
    (value) => ({ value, label: t(`pipeline.params.writeRefModes.${value}`) })
  )
}

/** 条件运算符选项。 */
export function conditionOpOptions(): OptionItem[] {
  return [
    'eq',
    'neq',
    'lt',
    'lte',
    'gt',
    'gte',
    'contains',
    'notContains',
    'regex',
    'startsWith',
    'endsWith',
    'empty',
    'notEmpty',
    'between',
    'always'
  ].map((value) => ({ value, label: value }))
}

/** 简单字符串数组选项。 */
export function optionsOf(values: string[]): OptionItem[] {
  return values.map((value) => ({ value, label: value }))
}
