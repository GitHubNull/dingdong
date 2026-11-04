<template>
  <div class="mobile-qr">
    <button
      type="button"
      class="mobile-qr__btn"
      title="移动端扫码配置"
      aria-label="移动端扫码配置"
      @click="open = true"
    >
      <RiSmartphoneLine size="16" />
    </button>
    <QrCodeModal v-model="open" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RiSmartphoneLine } from '@remixicon/vue'
import QrCodeModal from '@/components/mobile/QrCodeModal.vue'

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
