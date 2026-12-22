<template>
  <GModal
    :model-value="modelValue"
    :title="t('traffic.captureDialog.title')"
    size="large"
    :mask-closable="!saving"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-3">
      <div v-if="errorText" class="rounded bg-red-50 px-3 py-2 text-xs text-red-700 whitespace-pre-wrap break-words">
        {{ errorText }}
      </div>
      <TrafficCaptureFilterForm
        v-if="draft"
        :filter="draft"
        @update:filter="draft = $event"
      />
    </div>
    <template #footer>
      <div class="flex w-full items-center justify-between gap-2">
        <GButton variant="secondary" size="sm" :disabled="saving" @click="resetDefaults">
          {{ t('traffic.captureDialog.restore') }}
        </GButton>
        <div class="flex items-center gap-2">
          <GButton variant="secondary" size="sm" :disabled="saving" @click="close">{{ t('traffic.captureDialog.cancel') }}</GButton>
          <GButton variant="primary" size="sm" :loading="saving" @click="save">{{ t('traffic.captureDialog.save') }}</GButton>
        </div>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch } from 'vue'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import {
  defaultCaptureFilter,
  defaultTrafficConfig,
  type CaptureFilter,
  type TrafficConfig
} from '@/services/api'
import { trafficStore } from '@/stores/traffic'

const { t } = useI18n()
import TrafficCaptureFilterForm from './TrafficCaptureFilterForm.vue'

const props = defineProps<{ modelValue: boolean; filter: CaptureFilter }>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: [config: TrafficConfig]
}>()

const draft = ref<CaptureFilter | null>(null)
const saving = ref(false)
const localError = ref('')
const errorText = computed(() => localError.value)

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    draft.value = { ...defaultCaptureFilter(), ...props.filter }
    localError.value = ''
  },
  { immediate: true }
)

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function close(): void {
  if (saving.value) return
  emit('update:modelValue', false)
}

function resetDefaults(): void {
  draft.value = defaultCaptureFilter()
  localError.value = ''
}

async function save(): Promise<void> {
  if (!draft.value || saving.value) return
  saving.value = true
  localError.value = ''
  try {
    const current = trafficStore.config.value ?? defaultTrafficConfig()
    await trafficStore.saveConfig({ ...current, filter: draft.value })
    emit('saved', trafficStore.config.value)
    emit('update:modelValue', false)
  } catch (error) {
    localError.value = messageOf(error)
  } finally {
    saving.value = false
  }
}
</script>
