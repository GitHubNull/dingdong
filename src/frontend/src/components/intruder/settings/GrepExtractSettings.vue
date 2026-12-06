<template>
  <section class="intr-setting-section">
    <div class="intr-rule-row">
      <h4 class="intr-section-heading flex-1">{{ t('intruder.setGrepExtract.title') }}</h4>
      <button type="button" class="intr-mini-btn" :disabled="running" @click="addRule">
        <RiAddLine size="12" />{{ t('common.add') }}
      </button>
      <button
        type="button"
        class="intr-mini-btn"
        :disabled="running || grep.extract.length === 0"
        @click="update({ extract: [] })"
      >
        {{ t('common.clear') }}
      </button>
    </div>
    <p class="intr-section-desc">{{ t('intruder.setGrepExtract.desc') }}</p>
    <div v-for="(rule, index) in grep.extract" :key="index" class="intr-rule-row">
      <input
        class="intr-field-input w-20"
        :placeholder="t('intruder.setGrepExtract.colNamePlaceholder')"
        :value="rule.name"
        :disabled="running"
        @input="updateRule(index, 'name', $event)"
      />
      <input
        class="intr-field-input flex-1"
        :placeholder="t('intruder.setGrepExtract.regexPlaceholder')"
        :value="rule.regex"
        :disabled="running"
        @input="updateRule(index, 'regex', $event)"
      />
      <input
        class="intr-field-input w-14"
        type="number"
        min="0"
        :title="t('intruder.setGrepExtract.groupTitle')"
        :value="rule.group"
        :disabled="running"
        @input="updateRuleGroup(index, $event)"
      />
      <button type="button" class="intr-mini-btn" :disabled="running" @click="moveRule(index, -1)">
        <RiArrowUpLine size="12" />
      </button>
      <button type="button" class="intr-mini-btn" :disabled="running" @click="moveRule(index, 1)">
        <RiArrowDownLine size="12" />
      </button>
      <button type="button" class="intr-mini-btn" :disabled="running" @click="duplicateRule(index)">
        <RiFileCopyLine size="12" />
      </button>
      <button type="button" class="intr-mini-btn" :disabled="running" @click="removeRule(index)">
        <RiDeleteBinLine size="12" />
      </button>
    </div>
    <label class="intr-field-label">
      {{ t('intruder.setGrepExtract.maxCaptureLength') }}
      <input
        class="intr-field-input w-16"
        type="number"
        min="0"
        :value="grep.maxCaptureLength ?? 100"
        :disabled="running"
        @input="updateMaxCapture"
      />
    </label>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { RiAddLine, RiArrowDownLine, RiArrowUpLine, RiDeleteBinLine, RiFileCopyLine } from '@remixicon/vue'

import type { GrepConfig } from '@/services/api'
import { useIntruderSettings } from '@/components/modules/composables/useIntruderSettings'

defineProps<{ running: boolean }>()

const settings = useIntruderSettings()
const grep = settings.grep

function update(patch: Partial<GrepConfig>) {
  grep.value = { ...grep.value, ...patch }
}

function addRule() {
  update({
    extract: [...grep.value.extract, { name: t('intruder.setGrepExtract.defaultColName', { n: grep.value.extract.length + 1 }), regex: '', group: 1 }]
  })
}

function updateRule(index: number, field: 'name' | 'regex', event: Event) {
  const extract = grep.value.extract.slice()
  extract[index] = { ...extract[index], [field]: (event.target as HTMLInputElement).value }
  update({ extract })
}

function updateRuleGroup(index: number, event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  const extract = grep.value.extract.slice()
  extract[index] = { ...extract[index], group: Math.max(0, Math.trunc(value)) }
  update({ extract })
}

function moveRule(index: number, delta: -1 | 1) {
  const extract = grep.value.extract.slice()
  const target = index + delta
  if (target < 0 || target >= extract.length) return
  const [rule] = extract.splice(index, 1)
  extract.splice(target, 0, rule)
  update({ extract })
}

function duplicateRule(index: number) {
  const extract = grep.value.extract.slice()
  extract.splice(index + 1, 0, { ...extract[index] })
  update({ extract })
}

function removeRule(index: number) {
  update({ extract: grep.value.extract.filter((_, i) => i !== index) })
}

function updateMaxCapture(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value)) {
    update({ maxCaptureLength: Math.max(0, Math.trunc(value)) })
  }
}
</script>

<style src="./intruder-settings.css"></style>
