import { defineComponent, h, type Component } from 'vue'
import DdIcon from './DdIcon.vue'
import type { DdIconName } from './ddIconRegistry'

/**
 * 将 dd-<kebab> 名称包装成组件（透传 size/class 等 attrs），
 * 供 resolveFasIcon / pluginIcons 等「返回 Component」的旧接口复用。
 */
const cache = new Map<DdIconName, Component>()

export function ddIconComponent(name: DdIconName): Component {
  let component = cache.get(name)
  if (!component) {
    component = defineComponent({
      name: name.replace(/(^|-)(\w)/g, (_m, _sep, c: string) => c.toUpperCase()),
      inheritAttrs: true,
      setup: (_props, { attrs }) => () => h(DdIcon, { name, ...attrs })
    })
    cache.set(name, component)
  }
  return component
}
