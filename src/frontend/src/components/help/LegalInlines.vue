<template>
  <template v-for="item in items" :key="item.key">
    <button
      v-if="item.inline.type === 'link' && isExternal(item.inline.href)"
      type="button"
      class="legal-inline-link"
      :title="item.inline.href"
      @click="openExternal(item.inline.href)"
    >
      {{ item.inline.text }}
    </button>
    <span
      v-else-if="item.inline.type === 'link'"
      class="legal-inline-link legal-inline-link--static"
    >
      {{ item.inline.text }}
    </span>
    <strong v-else-if="item.inline.type === 'bold'">{{ item.inline.text }}</strong>
    <span v-else>{{ item.inline.text }}</span>
  </template>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ipcApiService } from '@/services/api'
import { useToast } from '@/composables/useToast'
import type { LegalInline } from '@/utils/markdownLite'

interface Props {
  inlines: LegalInline[]
}

const props = defineProps<Props>()

const { t } = useI18n()
const toast = useToast()

const items = computed(() => props.inlines.map((inline, index) => ({ key: index, inline })))

function isExternal(href?: string): href is string {
  return !!href && /^https?:\/\//.test(href)
}

async function openExternal(href: string): Promise<void> {
  try {
    await ipcApiService.openUrl(href)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    toast.error(t('common.operationFailed', { message }))
  }
}
</script>

<style scoped>
.legal-inline-link {
  @apply inline break-all text-blue-600 hover:text-blue-700 hover:underline;
}

.legal-inline-link--static {
  @apply text-gray-500 no-underline;
}
</style>
