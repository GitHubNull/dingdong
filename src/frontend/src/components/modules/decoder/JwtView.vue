<!--
  JWT 专属视图：Header / Payload 美化 JSON、Signature、exp 过期徽标
-->
<template>
  <div class="jwt-view">
    <div v-if="parseError" class="jwt-error" role="alert">
      <DdWarning size="16" />
      <span>{{ parseError }}</span>
    </div>

    <template v-else-if="info">
      <div class="jwt-grid">
        <section class="jwt-section">
          <h4 class="jwt-section-title">
            {{ t('decoder.jwt.header') }}
            <span v-if="alg" class="alg-chip">{{ alg }}</span>
          </h4>
          <GCodeEditor
            :model-value="info.headerJson"
            language="json"
            :font-family="codeFontSettings.family"
            :font-size="codeFontSettings.size"
            :line-height="editorLineHeight"
            :show-toolbar="false"
            :show-minimap="false"
            readonly
            min-height="0"
            class="jwt-editor"
          />
        </section>

        <section class="jwt-section">
          <h4 class="jwt-section-title">
            {{ t('decoder.jwt.payload') }}
            <span v-if="expBadge" class="exp-chip" :class="info.expired ? 'expired' : 'valid'">
              {{ expBadge }}
            </span>
          </h4>
          <GCodeEditor
            :model-value="info.payloadJson"
            language="json"
            :font-family="codeFontSettings.family"
            :font-size="codeFontSettings.size"
            :line-height="editorLineHeight"
            :show-toolbar="false"
            :show-minimap="false"
            readonly
            min-height="0"
            class="jwt-editor"
          />
          <p v-if="expTimeText" class="jwt-time">{{ expTimeText }}</p>
        </section>
      </div>

      <section class="jwt-section">
        <h4 class="jwt-section-title">{{ t('decoder.jwt.signature') }}</h4>
        <p class="jwt-signature">{{ info.signature || t('decoder.jwt.emptySig') }}</p>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatDateTime } from '@/stores/datetimeFormat'
import { computed } from 'vue'
import { DdWarning } from '@/components/ui/icon/ddCompatIcons'
import GCodeEditor from 'dingdong-ui/components/form/GCodeEditor.vue'
import { codeFontSettings } from '@/stores/codeFont'
import { parseJwt, type JwtInfo } from '@/utils/codec'

const { t } = useI18n()

// GCodeEditor 行高是 px；应用报文字体设置的 lineHeight 是倍率
const editorLineHeight = computed(() =>
  Math.round(codeFontSettings.size * codeFontSettings.lineHeight)
)

const props = defineProps<{
  token: string
}>()

const parsed = computed<{ info: JwtInfo | null; error: string }>(() => {
  try {
    return { info: parseJwt(props.token), error: '' }
  } catch (error) {
    return { info: null, error: error instanceof Error ? error.message : String(error) }
  }
})

const info = computed(() => parsed.value.info)
const parseError = computed(() => parsed.value.error)

const alg = computed(() => {
  const algValue = info.value?.header.alg
  return typeof algValue === 'string' ? algValue : ''
})

const expBadge = computed(() => {
  if (info.value?.expired === null || info.value?.expired === undefined) return ''
  return info.value.expired ? t('decoder.jwt.expired') : t('decoder.jwt.valid')
})

const expTimeText = computed(() => {
  if (info.value?.exp === null || info.value?.exp === undefined) return ''
  const date = new Date(info.value.exp * 1000)
  return `exp: ${formatDateTime(date)}`
})
</script>

<style scoped>
.jwt-view {
  @apply space-y-2;
}

.jwt-error {
  @apply flex items-center gap-2 p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg;
}

.jwt-grid {
  @apply grid gap-2;
  grid-template-columns: 1fr 1fr;
}

.jwt-section {
  @apply border border-gray-200 rounded-lg overflow-hidden;
}

.jwt-section-title {
  @apply flex items-center gap-2 m-0 px-2 py-1.5 text-xs font-semibold text-gray-700 bg-gray-50 border-b border-gray-200;
}

.alg-chip {
  @apply px-1.5 py-0.5 text-[10px] font-medium text-violet-700 bg-violet-50 rounded;
}

.exp-chip {
  @apply px-1.5 py-0.5 text-[10px] font-medium rounded;
}

.exp-chip.valid {
  @apply text-emerald-700 bg-emerald-50;
}

.exp-chip.expired {
  @apply text-red-700 bg-red-50;
}

.jwt-editor {
  @apply max-h-64 overflow-y-auto;
}

.jwt-time {
  @apply m-0 px-2 py-1 text-[11px] text-gray-400 border-t border-gray-100;
}

.jwt-signature {
  @apply m-0 p-2 text-xs font-mono text-gray-600 break-all;
}
</style>
