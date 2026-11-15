<template>
  <div class="mobile-qr">
    <button
      type="button"
      class="mobile-qr__btn"
      :title="t('mobile.qr.title')"
      :aria-label="t('mobile.qr.title')"
      @click="open = true"
    >
      <DdIcon name="dd-mobile-qr" size="16" />
    </button>
    <QrCodeModal v-model="open" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref } from 'vue'
import { DdIcon } from '@/components/ui/icon'
import QrCodeModal from '@/components/mobile/QrCodeModal.vue'

const { t } = useI18n()

const open = ref(false)
</script>

<style scoped>
.mobile-qr {
  @apply flex items-center;
}

.mobile-qr__btn {
  @apply w-7 h-7 flex items-center justify-center rounded text-gray-400
         hover:text-emerald-600 hover:bg-gray-100 transition-colors;
}
</style>
