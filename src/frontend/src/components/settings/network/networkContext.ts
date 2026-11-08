import { inject, provide, ref, type InjectionKey, type Ref } from 'vue'
import type { ClientCertStatus } from '@/services/api/networkTypes'

/**
 * 网络设置页把当前节的 reactive 表单对象 provide 给子卡片，
 * 卡片修改的是同一对象（避免 vue/no-mutating-props，也保持单一数据源）。
 */
const NETWORK_SECTION_KEY: InjectionKey<Record<string, unknown>> = Symbol('networkSection')
const CLIENT_CERT_STATUS_KEY: InjectionKey<Ref<ClientCertStatus[]>> = Symbol('clientCertStatuses')

export function provideNetworkSection(section: object): void {
  provide(NETWORK_SECTION_KEY, section as Record<string, unknown>)
}

export function injectNetworkSection<T>(): T {
  const section = inject(NETWORK_SECTION_KEY)
  if (!section) {
    throw new Error('网络设置节未 provide（仅能在 Network*Settings 页面内使用该卡片）')
  }
  return section as T
}

export function provideClientCertStatuses(statuses: Ref<ClientCertStatus[]>): void {
  provide(CLIENT_CERT_STATUS_KEY, statuses)
}

export function injectClientCertStatuses(): Ref<ClientCertStatus[]> {
  return inject(CLIENT_CERT_STATUS_KEY, ref([]))
}
