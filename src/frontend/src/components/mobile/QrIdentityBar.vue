<template>
  <div class="qr-id">
    <div class="qr-id__head">
      <div class="qr-id__avatar" aria-hidden="true">{{ initial }}</div>
      <div class="qr-id__info">
        <p class="qr-id__name">{{ displayName }}</p>
        <p class="qr-id__host">{{ payload.hostname || '—' }}<span v-if="payload.port"> · {{ payload.port }}</span></p>
      </div>
      <button type="button" class="qr-id__regen" :disabled="busy" @click="emit('regenerate')">
        <span class="qr-id__regen-icon" :class="{ 'qr-id__regen-icon--spin': busy }" aria-hidden="true">⟳</span>
        {{ t('mobile.qr.regenerate') }}
      </button>
    </div>
    <div class="qr-id__styles" role="group" :aria-label="t('mobile.qr.styleLabel')">
      <button
        v-for="style in NICKNAME_STYLES"
        :key="style"
        type="button"
        class="qr-id__style"
        :class="{ 'qr-id__style--active': payload.style === style }"
        :disabled="busy"
        :aria-pressed="payload.style === style"
        @click="emit('regenerate', style)"
      >
        {{ t(`mobile.qr.style.${style}`) }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NICKNAME_STYLES, type ProxyQrPayload } from '@/services/api/mobileTypes'

const { t } = useI18n()

const props = defineProps<{
  payload: ProxyQrPayload
  busy?: boolean
}>()

const emit = defineEmits<{ regenerate: [style?: string] }>()

const displayName = computed(
  () => props.payload.nickname || props.payload.hostname || t('mobile.qr.unnamed')
)
const initial = computed(() => displayName.value.trim().charAt(0).toUpperCase() || 'D')
</script>

<style scoped>
.qr-id {
  @apply flex flex-col gap-2 rounded-lg border border-gray-200 bg-gradient-to-br from-gray-50 to-gray-100 px-3 py-2.5 shadow-sm;
}

.qr-id__head {
  @apply flex items-center gap-2.5;
}

.qr-id__avatar {
  @apply flex h-11 w-11 shrink-0 items-center justify-center rounded-full
         bg-gradient-to-br from-emerald-500 to-emerald-600 text-base font-semibold text-on-accent shadow-sm;
}

.qr-id__info {
  @apply min-w-0 flex-1;
}

.qr-id__name {
  @apply truncate text-sm font-semibold text-gray-900;
}

.qr-id__host {
  @apply truncate font-mono text-[11px] text-gray-500;
}

.qr-id__regen {
  @apply flex shrink-0 items-center gap-1 rounded border border-emerald-600/40 px-2 py-1 text-xs text-emerald-700
         hover:bg-emerald-50 disabled:opacity-50;
}

.qr-id__regen-icon {
  @apply inline-block;
}

.qr-id__regen-icon--spin {
  animation: qr-id-spin 1s linear infinite;
}

@keyframes qr-id-spin {
  to {
    transform: rotate(360deg);
  }
}

.qr-id__styles {
  @apply flex flex-wrap gap-1.5;
}

.qr-id__style {
  @apply rounded-full border border-gray-300 px-2.5 py-0.5 text-[11px] text-gray-600
         hover:border-emerald-500 hover:text-emerald-700 disabled:opacity-50;
}

.qr-id__style--active {
  @apply border-emerald-600 bg-emerald-50 text-emerald-700;
}
</style>
