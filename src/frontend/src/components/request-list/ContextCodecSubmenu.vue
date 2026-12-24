<!--
  右键菜单编解码子菜单（正文查看器精简模式用）：
  hover 展开的左侧跟随子面板；编码/解码两组 × Base64/URL/HTML 实体/Unicode/Hex。
-->
<template>
  <div class="relative group">
    <div class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100">
      <div class="flex items-center gap-3">
        <DdBraces size="14" />
        {{ t('ui.httpViewer.codec.menu') }}
      </div>
      <DdChevronRight size="14" />
    </div>

    <div class="absolute left-full top-0 ml-1 min-w-[150px] rounded-lg border border-gray-200 bg-white py-2 opacity-0 invisible shadow-lg transition-all group-hover:visible group-hover:opacity-100">
      <div class="px-4 py-1 text-xs text-gray-400">{{ t('ui.httpViewer.codec.encode') }}</div>
      <div
        v-for="kind in kinds"
        :key="`encode-${kind}`"
        class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100"
        @click="emit('pick', { kind, direction: 'encode' })"
      >
        {{ t(labelKeys[kind]) }}
      </div>
      <div class="my-1 h-px bg-gray-200"></div>
      <div class="px-4 py-1 text-xs text-gray-400">{{ t('ui.httpViewer.codec.decode') }}</div>
      <div
        v-for="kind in kinds"
        :key="`decode-${kind}`"
        class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100"
        @click="emit('pick', { kind, direction: 'decode' })"
      >
        {{ t(labelKeys[kind]) }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { DdBraces, DdChevronRight } from '@/components/ui/icon/ddCompatIcons'
import type { CodecDirection, CodecKind } from 'dingdong-ui/components/display/httpUtils/httpTypes.ts'

const { t } = useI18n()

const kinds: CodecKind[] = ['base64', 'url', 'htmlEntity', 'unicode', 'hex']
const labelKeys: Record<CodecKind, string> = {
  base64: 'ui.httpViewer.codec.base64',
  url: 'ui.httpViewer.codec.url',
  htmlEntity: 'ui.httpViewer.codec.htmlEntity',
  unicode: 'ui.httpViewer.codec.unicode',
  hex: 'ui.httpViewer.codec.hex'
}

const emit = defineEmits<{
  pick: [payload: { kind: CodecKind; direction: CodecDirection }]
}>()
</script>
