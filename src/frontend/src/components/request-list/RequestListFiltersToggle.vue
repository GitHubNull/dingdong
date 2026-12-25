<!--
  过滤栏伸展/收缩开关：放在表格工具条上，过滤栏收缩时完全隐藏后的唯一入口
  有激活过滤条件时显示数量角标；浮窗态点击停靠回内联
-->
<template>
  <GButton
    variant="toolbar"
    size="xs"
    icon-only
    :class="{ active: pref.state !== 'collapsed' }"
    :title="title"
    :aria-label="title"
    @click="onClick"
  >
    <template #icon>
      <span class="filter-toggle-icon">
        <DdFilter size="14" />
        <span v-if="activeCount" class="filter-toggle-badge">{{ activeCount }}</span>
      </span>
    </template>
  </GButton>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdFilter } from '@/components/ui/icon/ddCompatIcons'
import type { FilterConfig } from '../../composables/useRequestFiltering'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import { getActiveFilterChips } from './filters/ActiveFilterChips.vue'
import { filterPanelPref, setFilterPanelState, type FilterPanelSurface } from '@/stores/filterPanelPrefs'

const { t } = useI18n()

const props = defineProps<{ surface: FilterPanelSurface; filters: FilterConfig }>()

const pref = filterPanelPref(props.surface)
const activeCount = computed(
  () => getActiveFilterChips(props.filters, { hideSource: props.surface !== 'traffic' }).length
)

const title = computed(() => {
  if (pref.state === 'collapsed') return t('filter.panel.expand')
  if (pref.state === 'floating') return t('filter.panel.dock')
  return t('filter.panel.collapse')
})

function onClick() {
  setFilterPanelState(props.surface, pref.state === 'inline' ? 'collapsed' : 'inline')
}
</script>

<style scoped>
.filter-toggle-icon {
  position: relative;
  display: inline-flex;
}
.filter-toggle-badge {
  position: absolute;
  top: -6px;
  right: -9px;
  min-width: 14px;
  height: 14px;
  padding: 0 3px;
  border-radius: 9999px;
  background: rgb(var(--c-blue-600));
  color: rgb(var(--c-on-accent));
  font-size: 9px;
  line-height: 14px;
  text-align: center;
  pointer-events: none;
}
</style>
