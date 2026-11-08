<template>
  <div class="bg-white border-b border-gray-200">
    <div class="flex items-center gap-2 p-2 flex-wrap">
      <GSearchInput
        v-model="searchValue"
        :placeholder="t('filter.quick.urlPlaceholder')"
        size="sm"
        :show-settings="false"
        class="flex-1 min-w-[180px]"
        @search="handleSearch"
      />
      <GSelect
        :model-value="filters.method"
        :options="methodOptions"
        :placeholder="t('filter.meta.allMethods')"
        size="small"
        class="w-28"
        @update:model-value="update({ method: String($event) })"
      />
      <GInput
        :model-value="filters.host"
        :placeholder="t('filter.quick.hostPlaceholder')"
        size="sm"
        class="w-36"
        @update:model-value="update({ host: $event })"
      />
      <GSelect
        :model-value="filters.statusCode"
        :options="statusOptions"
        :placeholder="t('filter.meta.allStatus')"
        size="small"
        class="w-32"
        @update:model-value="update({ statusCode: String($event) })"
      />
      <GButton variant="secondary" size="sm" @click="showAdvanced = true">
        <template #icon><RiFilterLine size="14" /></template>
        {{ advancedLabel }}
        <span v-if="activeCount" class="rounded-full bg-blue-100 px-1.5 text-xs text-blue-700">{{ activeCount }}</span>
      </GButton>
      <GButton variant="icon" size="sm" icon-only :title="t('filter.quick.reset')" :aria-label="t('filter.quick.reset')" @click="emit('reset-filters')">
        <template #icon><RiRefreshLine size="14" /></template>
      </GButton>
      <span class="ml-auto text-xs text-gray-500">{{ t('filter.quick.count', { filtered: filteredCount, total: totalCount }) }}</span>
    </div>

    <ActiveFilterChips v-if="activeCount" :filters="filters" @update:filters="update" />

    <AdvancedFilterModal v-model="showAdvanced" :filters="filters" :title="advancedLabel" @apply="update" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiFilterLine, RiRefreshLine } from '@remixicon/vue'
import type { FilterConfig } from '../../composables/useRequestFiltering'
import GButton from '../ui/basic/GButton.vue'
import GInput from '../ui/basic/GInput.vue'
import GSelect from '../ui/basic/GSelect.vue'
import GSearchInput from '../ui/form/GSearchInput.vue'
import AdvancedFilterModal from './filters/AdvancedFilterModal.vue'
import ActiveFilterChips from './filters/ActiveFilterChips.vue'
import { getActiveFilterChips } from './filters/ActiveFilterChips.vue'

const { t } = useI18n()
const methodOptions = computed(() =>
  ['', 'GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'].map(value => ({
    label: value || t('filter.meta.allMethods'), value
  }))
)
const statusOptions = computed(() => [
  { value: '', label: t('filter.meta.allStatus') },
  { value: '200-299', label: t('filter.meta.status2xx') },
  { value: '300-399', label: t('filter.meta.status3xx') },
  { value: '400-499', label: t('filter.meta.status4xx') },
  { value: '500-599', label: t('filter.meta.status5xx') },
  { value: '200', label: '200 OK' }, { value: '404', label: '404 Not Found' },
  { value: '500', label: '500 Internal Server Error' }
])

const props = withDefaults(
  defineProps<{ filters: FilterConfig; filteredCount: number; totalCount: number; advancedTitle?: string }>(),
  { advancedTitle: undefined }
)
const emit = defineEmits<{
  'update:filters': [filters: Partial<FilterConfig>]
  'reset-filters': []
}>()

const advancedLabel = computed(() => props.advancedTitle ?? t('filter.modal.title'))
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
