<template>
  <GModal
    :model-value="modelValue"
    :title="t('environment.info.title')"
    :width="880"
    size="large"
    compact-header
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="info-grid">
      <section class="info-card span-2">
        <h4>{{ t('environment.info.syntaxTitle') }}</h4>
        <p>{{ t('environment.info.syntaxBody') }}</p>
        <div class="sample-row">
          <code v-pre>https://api.example.com/users/{{ user_id }}?token={{ token }}</code>
        </div>
      </section>
      <section class="info-card">
        <h4>{{ t('environment.info.scopeTitle') }}</h4>
        <p>{{ t('environment.info.scopeBody') }}</p>
      </section>
      <section class="info-card">
        <h4>{{ t('environment.info.modeTitle') }}</h4>
        <p>{{ t('environment.info.modeBody') }}</p>
      </section>
      <section class="info-card span-2">
        <h4>{{ t('environment.info.autoTitle') }}</h4>
        <p>{{ t('environment.info.autoBody') }}</p>
      </section>
      <section class="info-card">
        <h4>{{ t('environment.info.scriptTitle') }}</h4>
        <p>{{ t('environment.info.scriptBody') }}</p>
      </section>
      <section class="info-card">
        <h4>{{ t('environment.info.yamlTitle') }}</h4>
        <p>{{ t('environment.info.yamlBody') }}</p>
      </section>
    </div>
    <template #footer>
      <GButton variant="primary" size="sm" @click="emit('update:modelValue', false)">
        {{ t('environment.info.close') }}
      </GButton>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'

defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const { t } = useI18n()
</script>

<style scoped>
.info-grid {
  @apply grid grid-cols-2 gap-3;
}

.info-card {
  @apply rounded-lg border border-gray-200 bg-white p-3;
}

.info-card.span-2 {
  @apply col-span-2;
}

.info-card h4 {
  @apply mb-1.5 text-xs font-semibold text-gray-800;
}

.info-card p {
  @apply text-xs leading-5 text-gray-600;
}

.sample-row {
  @apply mt-2 overflow-x-auto rounded-md bg-gray-50 px-2.5 py-1.5;
}

.sample-row code {
  @apply whitespace-nowrap font-mono text-[11px] text-gray-700;
}
</style>
