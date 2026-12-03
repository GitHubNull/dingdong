<template>
  <div class="qr-adb">
    <p class="qr-adb__msg" :class="result.success ? 'qr-adb__msg--ok' : 'qr-adb__msg--err'">
      {{ result.message }}
    </p>
    <p v-if="result.success && !result.persistent" class="qr-adb__warning">
      {{ t('mobile.qr.overlay1') }}
      {{ t('mobile.qr.overlay2') }}
    </p>
    <details v-if="result.steps.length" class="qr-adb__steps">
      <summary>
        {{ t('mobile.qr.stepLog', { ok: okCount, total: result.steps.length }) }}
      </summary>
      <ul>
        <li
          v-for="(step, index) in result.steps"
          :key="index"
          class="qr-adb__step"
          :class="step.ok ? 'qr-adb__step--ok' : 'qr-adb__step--err'"
        >
          <span>{{ step.ok ? '✓' : '✗' }}</span>
          <div>
            <p>{{ step.name }}</p>
            <p v-if="step.output" class="qr-adb__step-out">{{ step.output }}</p>
          </div>
        </li>
      </ul>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AdbInstallResult } from '@/services/api/mobileTypes'

const { t } = useI18n()

const props = defineProps<{ result: AdbInstallResult }>()

const okCount = computed(() => props.result.steps.filter((step) => step.ok).length)
</script>

<style scoped>
.qr-adb {
  @apply flex flex-col gap-2 rounded border border-gray-200 bg-gray-50 px-3 py-2;
}

.qr-adb__msg {
  @apply text-xs leading-5;
}

.qr-adb__msg--ok {
  @apply text-emerald-700;
}

.qr-adb__msg--err {
  @apply text-red-600;
}

.qr-adb__warning {
  @apply text-xs leading-5 text-amber-600;
}

.qr-adb__steps summary {
  @apply cursor-pointer text-xs text-gray-500 hover:text-gray-700;
}

.qr-adb__steps ul {
  @apply mt-1 flex flex-col gap-1;
}

.qr-adb__step {
  @apply flex items-start gap-2 text-xs;
}

.qr-adb__step > span {
  @apply shrink-0 font-mono;
}

.qr-adb__step--ok {
  @apply text-gray-700;
}

.qr-adb__step--err {
  @apply text-red-600;
}

.qr-adb__step-out {
  @apply font-mono text-[11px] whitespace-pre-wrap break-all text-gray-500;
}

.qr-adb__step--err .qr-adb__step-out {
  @apply text-red-500;
}
</style>
