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
  @apply flex flex-col gap-2 rounded-lg border border-amber-200/70 bg-gradient-to-br from-[#151a22] to-[#0d1117] px-3 py-2.5;
}

.qr-id__head {
  @apply flex items-center gap-2.5;
}

.qr-id__avatar {
  @apply flex h-11 w-11 shrink-0 items-center justify-center rounded-full
         bg-gradient-to-br from-[#E8C97A] to-[#C9A45C] text-base font-semibold text-[#0d1117];
}

.qr-id__info {
  @apply min-w-0 flex-1;
}

.qr-id__name {
  @apply truncate text-sm font-semibold text-[#F2EFE8];
}

.qr-id__host {
  @apply truncate font-mono text-[11px] text-[#9AA3AF];
}

.qr-id__regen {
  @apply flex shrink-0 items-center gap-1 rounded border border-amber-500/40 px-2 py-1 text-xs text-[#E8C97A]
         hover:bg-amber-500/10 disabled:opacity-50;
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
  @apply rounded-full border border-gray-600/60 px-2.5 py-0.5 text-[11px] text-gray-300
         hover:border-amber-400/60 hover:text-amber-200 disabled:opacity-50;
}

.qr-id__style--active {
  @apply border-amber-400/80 bg-amber-400/15 text-[#E8C97A];
}
</style>
