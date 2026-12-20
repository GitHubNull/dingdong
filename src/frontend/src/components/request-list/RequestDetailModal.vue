<!--
  HTTP 报文详情弹窗
  双击历史表格行后打开，仅展示请求/响应报文，复刻主详情区的全部布局与功能
-->
<template>
  <GModal
    :model-value="modelValue"
    :size="isFullscreen ? 'fullscreen' : 'xlarge'"
    compact-header
    :mask-closable="false"
    :close-on-escape="false"
    body-class="g-modal__body--flush"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template #header>
      <h3 class="text-base font-semibold text-gray-900">{{ t('request.detail.title') }}</h3>
    </template>

    <template #header-actions>
      <ViewModeToggle
        v-model="toggleMode"
        variant="accent"
        class="mr-1"
        :group-label="t('proxy.layoutGroups.message.label')"
        :group-description="t('proxy.layoutGroups.message.description')"
      />
      <button
        type="button"
        class="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
        :title="isFullscreen ? t('common.fullscreenExit') : t('common.fullscreenEnter')"
        :aria-label="isFullscreen ? t('common.fullscreenExit') : t('common.fullscreenEnter')"
        @click="isFullscreen = !isFullscreen"
      >
        <DdFullscreenExit v-if="isFullscreen" size="16" />
        <DdFullscreen v-else size="16" />
      </button>
    </template>

    <div class="relative h-full min-h-0">
      <ContentPanel
        :selected-request="detail"
        :readonly="readonly"
        :allow-manual-pipeline="true"
        hide-toolbar
        @update-request="detail = $event"
      />
      <div
        v-if="loading"
        class="absolute inset-0 flex items-center justify-center bg-white/70"
      >
        <span class="text-sm text-gray-500">{{ t('request.detail.loading') }}</span>
      </div>
    </div>
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdFullscreen, DdFullscreenExit } from '@/components/ui/icon/ddCompatIcons'
import type { RequestItem } from '@/services/api'
import { apiService } from '@/services/api'
import { toast } from '@/composables/useToast'
import { viewLayoutStore } from '@/stores/viewLayout'
import GModal from '../ui/feedback/GModal.vue'
import ContentPanel from '../panels/ContentPanel.vue'
import ViewModeToggle from '../common/ViewModeToggle.vue'

interface Props {
  modelValue: boolean
  request: RequestItem | null
  readonly?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  readonly: false
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const { t } = useI18n()

const isFullscreen = ref(false)
const detail = ref<RequestItem | null>(null)
const loading = ref(false)

// 报文布局与主界面共享（与代理页签栏、流量日志联动）
const toggleMode = computed<'left-right' | 'top-bottom' | 'tabs'>({
  get: () => viewLayoutStore.messageViewMode.value,
  set: (value) => {
    viewLayoutStore.messageViewMode.value = value
  }
})

let loadedId: RequestItem['id'] | null = null
let loadToken = 0

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

const loadDetail = async () => {
  if (!props.modelValue || !props.request) return
  const row = props.request
  const token = ++loadToken
  detail.value = { ...row }
  if (loadedId === row.id) return

  loading.value = true
  try {
    const full = await apiService.getRequestDetail(row.id)
    if (token !== loadToken || !props.modelValue) return
    if (full) {
      detail.value = { ...row, ...full }
      loadedId = row.id
    }
  } catch (error) {
    if (token === loadToken) {
      toast.error(t('request.detail.loadFailed', { message: messageOf(error) }))
    }
  } finally {
    if (token === loadToken) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.request?.id] as const,
  () => {
    if (!props.modelValue) {
      loadToken++
      isFullscreen.value = false
      loadedId = null
      detail.value = null
      return
    }
    void loadDetail()
  }
)
</script>
