import type { ComputedRef, InjectionKey } from 'vue'

/**
 * HttpMessageViewer 提供给 HttpMessageSection 的标题行挂载点：
 * 分栏模式为各 pane 标题行，标签页模式为标签栏尾部（请求/响应共用）。
 * 未提供时（拦截编辑器、Mock 编辑器等宿主）报文区头部原地渲染。
 */
export interface MessageHeaderTargets {
  request: ComputedRef<HTMLElement | null>
  response: ComputedRef<HTMLElement | null>
}

export const messageHeaderTargetsKey: InjectionKey<MessageHeaderTargets> = Symbol('message-header-targets')
