<!--
  报文查看器扩展能力宿主：库的编解码结果弹窗与 JSON/XML 路径筛选弹窗。
  自定义右键菜单模式（contextMenu=custom）下库内径向菜单被禁用，
  各面板改由自身右键菜单项调用本宿主的 openCodec / openPathFilter。
-->
<template>
  <GHttpCodecResultModal
    v-model="codecModal.visible"
    :label="codecModal.label"
    :result="codecModal.result"
    :error="codecModal.error"
  />
  <GHttpPathFilterModal
    v-model="pathModal.visible"
    :lang="pathModal.lang"
    :body="pathModal.body"
    :initial-expression="pathModal.expression"
  />
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import { useI18n } from 'vue-i18n'

import GHttpCodecResultModal from 'dingdong-ui/components/display/GHttpCodecResultModal.vue'
import GHttpPathFilterModal from 'dingdong-ui/components/display/GHttpPathFilterModal.vue'
import { applyCodec } from 'dingdong-ui/components/display/httpUtils/httpCodecs.ts'
import type { CodecDirection, CodecKind } from 'dingdong-ui/components/display/httpUtils/httpTypes.ts'

const { t } = useI18n()

const CODEC_LABEL_KEYS: Record<CodecKind, string> = {
  base64: 'ui.httpViewer.codec.base64',
  url: 'ui.httpViewer.codec.url',
  htmlEntity: 'ui.httpViewer.codec.htmlEntity',
  unicode: 'ui.httpViewer.codec.unicode',
  hex: 'ui.httpViewer.codec.hex'
}

const codecModal = reactive({ visible: false, label: '', result: '', error: '' })
const pathModal = reactive<{ visible: boolean; lang: 'json' | 'xml'; body: string; expression: string }>({
  visible: false,
  lang: 'json',
  body: '',
  expression: ''
})

/** 对当前选区文本执行编解码并弹出结果；无选区时退化为空串（弹窗内可看到失败提示）。 */
function openCodec(kind: CodecKind, direction: CodecDirection): void {
  const selection = window.getSelection()?.toString() ?? ''
  const outcome = applyCodec(kind, direction, selection)
  codecModal.label = `${t(CODEC_LABEL_KEYS[kind])} ${
    direction === 'encode' ? t('ui.httpViewer.codec.encode') : t('ui.httpViewer.codec.decode')
  }`
  codecModal.result = outcome.result
  codecModal.error = outcome.ok ? '' : (outcome.error ?? t('ui.httpViewer.codec.failed'))
  codecModal.visible = true
}

/** 以指定语言与正文打开路径筛选弹窗；initialExpression 可空（手输表达式）。 */
function openPathFilter(lang: 'json' | 'xml', body: string, initialExpression = ''): void {
  pathModal.lang = lang
  pathModal.body = body
  pathModal.expression = initialExpression
  pathModal.visible = true
}

defineExpose({ openCodec, openPathFilter })
</script>
