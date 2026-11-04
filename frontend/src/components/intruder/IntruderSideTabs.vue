<template>
  <div class="intruder-side-tabs">
    <nav class="side-tab-bar">
      <button
        v-for="tab in TABS"
        :key="tab.key"
        type="button"
        class="side-tab"
        :class="{ active: activeTab === tab.key }"
        :title="tab.title"
        @click="selectTab(tab.key)"
      >
        <component :is="tab.icon" size="17" />
        <span class="tab-label">{{ tab.label }}</span>
      </button>
    </nav>
    <div class="side-tab-content">
      <slot :name="modelValue" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RiListCheck2, RiSettings3Line, RiSpeedUpLine } from '@remixicon/vue'

const STORAGE_KEY = 'dingdong_intruder_side_tab'

export type SideTabKey = 'payloads' | 'resourcePool' | 'settings'

const TABS: Array<{ key: SideTabKey; label: string; title: string; icon: unknown }> = [
  { key: 'payloads', label: 'Payloads', title: 'Payload 配置', icon: RiListCheck2 },
  { key: 'resourcePool', label: 'Resource pool', title: '资源池', icon: RiSpeedUpLine },
  { key: 'settings', label: 'Settings', title: '攻击设置', icon: RiSettings3Line }
]

function loadTab(): SideTabKey {
  try {
    const stored = localStorage.getItem(STORAGE_KEY) as SideTabKey | null
    return TABS.some((tab) => tab.key === stored) ? (stored as SideTabKey) : 'payloads'
  } catch {
    return 'payloads'
  }
}

const props = defineProps<{ modelValue?: SideTabKey }>()

const emit = defineEmits<{
  'update:modelValue': [value: SideTabKey]
}>()

// 未受控时使用本地值（并持久化）；受控（v-model）时跟随外部
const fallbackTab = ref<SideTabKey>(loadTab())

const activeTab = computed<SideTabKey>(() => props.modelValue ?? fallbackTab.value)

function selectTab(key: SideTabKey): void {
  fallbackTab.value = key
  emit('update:modelValue', key)
  try {
    localStorage.setItem(STORAGE_KEY, key)
  } catch {
    // 忽略持久化失败
  }
}
</script>

<style scoped>
.intruder-side-tabs {
  @apply flex h-full min-h-0 bg-white border-l border-gray-200;
}

.side-tab-bar {
  @apply flex flex-col gap-1 py-2 border-r border-gray-200 bg-gray-50 shrink-0;
  width: 44px;
}

.side-tab {
  @apply flex flex-col items-center gap-0.5 py-2 text-gray-400 hover:text-gray-600
         border-l-2 border-transparent;
}

.side-tab.active {
  @apply text-blue-600 border-blue-600 bg-white;
}

.tab-label {
  @apply text-[10px] leading-tight;
  writing-mode: vertical-rl;
}

.side-tab-content {
  @apply flex-1 min-w-0 min-h-0 flex flex-col;
}
</style>
