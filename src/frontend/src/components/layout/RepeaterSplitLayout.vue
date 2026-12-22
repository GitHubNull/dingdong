<!--
  重放器类三栏布局：左上原始请求 / 左下重放历史（或会话/帧）+ 右侧内容。
  基于 AppSplitter（库 GSplitter）实现双轴分栏；旧双轴 JSON 键首次挂载自动迁移为单轴新键。
-->
<template>
  <div class="repeater-split-layout">
    <AppSplitter
      class="repeater-split-layout__horizontal"
      layout="horizontal"
      :default-split="45"
      :min-percent="25"
      :max-percent="75"
      :min-size="200"
      :persistent-key="leftKey"
      :legacy-key="storageKey"
      legacy-field="leftWidth"
      legacy-shared
    >
      <template #first>
        <AppSplitter
          class="repeater-split-layout__vertical"
          layout="vertical"
          :default-split="50"
          :min-percent="20"
          :max-percent="80"
          :min-size="150"
          :persistent-key="topKey"
          :legacy-key="storageKey"
          legacy-field="topHeight"
          legacy-shared
        >
          <template #first>
            <div class="top-section">
              <slot name="original-requests" />
            </div>
          </template>
          <template #second>
            <div class="bottom-section">
              <slot name="replay-history" />
            </div>
          </template>
        </AppSplitter>
      </template>

      <template #second>
        <div class="right-panel">
          <slot name="content" />
        </div>
      </template>
    </AppSplitter>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppSplitter from './AppSplitter.vue'

// 旧布局比例持久化键：默认重放器；其他模块（如权限测试、WebSocket 历史）经 prop 隔离
const props = withDefaults(defineProps<{ storageKey?: string }>(), {
  storageKey: 'dingdong_repeater_layout'
})

// 新键按模块分轴：dingdong_<module>:left / :top
const moduleKey = computed(() => {
  const stripped = props.storageKey.replace(/^dingdong_/, '').replace(/_layout$/, '')
  return stripped || 'repeater'
})
const leftKey = computed(() => `dingdong_split:${moduleKey.value}:left`)
const topKey = computed(() => `dingdong_split:${moduleKey.value}:top`)
</script>

<style scoped>
.repeater-split-layout {
  @apply h-full w-full;
  background: rgb(var(--c-page));
}

.top-section,
.bottom-section,
.right-panel {
  @apply h-full overflow-hidden;
  min-height: 0;
}
</style>
