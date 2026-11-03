<template>
  <div class="bg-white border-b border-gray-200">
    <div class="flex items-center gap-2 p-2 flex-wrap">
      <GSearchInput
        v-model="searchValue"
        placeholder="过滤 URL、方法、主机或路径..."
        size="sm"
        :show-settings="false"
        class="flex-1 min-w-[180px]"
        @search="handleSearch"
      />
      <GSelect
        :model-value="filters.method"
        :options="methodOptions"
        placeholder="所有方法"
        size="small"
        class="w-28"
        @update:model-value="update({ method: String($event) })"
      />
      <GInput
        :model-value="filters.host"
        placeholder="主机名过滤..."
        size="sm"
        class="w-36"
        @update:model-value="update({ host: $event })"
      />
      <GSelect
        :model-value="filters.statusCode"
        :options="statusOptions"
        placeholder="所有状态"
        size="small"
        class="w-32"
        @update:model-value="update({ statusCode: String($event) })"
      />
      <GButton variant="secondary" size="sm" @click="showAdvanced = true">
        <template #icon><RiFilterLine size="14" /></template>
        {{ advancedTitle }}
        <span v-if="activeCount" class="rounded-full bg-blue-100 px-1.5 text-xs text-blue-700">{{ activeCount }}</span>
      </GButton>
      <GButton variant="icon" size="sm" icon-only title="重置过滤器" aria-label="重置过滤器" @click="emit('reset-filters')">
        <template #icon><RiRefreshLine size="14" /></template>
      </GButton>
      <span class="ml-auto text-xs text-gray-500">{{ filteredCount }} / {{ totalCount }} 项</span>
    </div>

    <ActiveFilterChips v-if="activeCount" :filters="filters" @update:filters="update" />

    <AdvancedFilterModal v-model="showAdvanced" :filters="filters" :title="advancedTitle" @apply="update" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RiFilterLine, RiRefreshLine } from '@remixicon/vue'
import type { FilterConfig } from '../../composables/useRequestFiltering'
import GButton from '../ui/basic/GButton.vue'
import GInput from '../ui/basic/GInput.vue'
import GSelect from '../ui/basic/GSelect.vue'
import GSearchInput from '../ui/form/GSearchInput.vue'
import AdvancedFilterModal from './filters/AdvancedFilterModal.vue'
import ActiveFilterChips from './filters/ActiveFilterChips.vue'
import { getActiveFilterChips } from './filters/ActiveFilterChips.vue'

const methodOptions = ['', 'GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'].map(value => ({
  label: value || '所有方法', value
}))
const statusOptions = [
  ['', '所有状态'], ['200-299', '2xx 成功'], ['300-399', '3xx 重定向'],
  ['400-499', '4xx 客户端错误'], ['500-599', '5xx 服务器错误'],
  ['200', '200 OK'], ['404', '404 Not Found'], ['500', '500 Internal Server Error']
].map(([value, label]) => ({ label, value }))

const props = withDefaults(
  defineProps<{ filters: FilterConfig; filteredCount: number; totalCount: number; advancedTitle?: string }>(),
  { advancedTitle: '高级过滤' }
)
const emit = defineEmits<{
  'update:filters': [filters: Partial<FilterConfig>]
  'reset-filters': []
}>()

const showAdvanced = ref(false)
const searchValue = ref(props.filters.search)
const activeCount = computed(() => getActiveFilterChips(props.filters).length)

function update(filters: Partial<FilterConfig>) {
  emit('update:filters', filters)
}
function handleSearch(query: string) {
  searchValue.value = query
  update({ search: query })
}
watch(() => props.filters.search, value => {
  if (value !== searchValue.value) searchValue.value = value
})
</script>
