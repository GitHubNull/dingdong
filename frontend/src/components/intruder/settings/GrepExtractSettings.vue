<template>
  <section class="intr-setting-section">
    <div class="intr-rule-row">
      <h4 class="intr-section-heading flex-1">Grep - Extract（正则提取）</h4>
      <button type="button" class="intr-mini-btn" :disabled="running" @click="addRule">
        <RiAddLine size="12" />Add
      </button>
      <button
        type="button"
        class="intr-mini-btn"
        :disabled="running || grep.extract.length === 0"
        @click="update({ extract: [] })"
      >
        Clear
      </button>
    </div>
    <p class="intr-section-desc">从响应提取信息到结果表动态列。</p>
    <div v-for="(rule, index) in grep.extract" :key="index" class="intr-rule-row">
      <input
        class="intr-field-input w-20"
        placeholder="列名"
        :value="rule.name"
        :disabled="running"
        @input="updateRule(index, 'name', $event)"
      />
      <input
        class="intr-field-input flex-1"
        placeholder="正则，如 token=([a-z0-9]+)"
        :value="rule.regex"
        :disabled="running"
        @input="updateRule(index, 'regex', $event)"
      />
      <input
        class="intr-field-input w-14"
        type="number"
        min="0"
        title="捕获组下标（0 为整个匹配）"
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
      Maximum capture length:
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
    extract: [...grep.value.extract, { name: `列${grep.value.extract.length + 1}`, regex: '', group: 1 }]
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
