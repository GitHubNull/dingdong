<template>
  <section class="card">
    <header class="card-title">{{ t('settings.network.http.streaming.title') }}</header>
    <p class="card-hint">{{ t('settings.network.http.streaming.hint') }}</p>
    <div class="row">
      <GCheckbox v-model="streaming.useAdvancedScopeControl" :label="t('settings.network.http.streaming.advancedScope')" />
    </div>
    <template v-if="!streaming.useAdvancedScopeControl">
      <div class="toolbar">
        <button class="action-btn-sm" @click="addRule">{{ t('settings.network.common.add') }}</button>
        <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="editSelected">
          {{ t('settings.network.common.edit') }}
        </button>
        <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="removeSelected">
          {{ t('settings.network.common.remove') }}
        </button>
        <button class="action-btn-sm" @click="pasteUrl">{{ t('settings.network.http.streaming.pasteUrl') }}</button>
        <button class="action-btn-sm" @click="loadFromFile">{{ t('settings.network.http.streaming.loadFromFile') }}</button>
      </div>
      <div class="table-wrap">
        <table class="rule-table">
          <thead>
            <tr>
              <th class="check-cell">{{ t('settings.network.common.enabled') }}</th>
              <th>{{ t('settings.network.http.streaming.prefix') }}</th>
              <th class="check-cell">{{ t('settings.network.http.streaming.includeSubdomains') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="streaming.rules.length === 0">
              <td class="empty-cell" colspan="3">
                <GEmpty size="small" :description="t('settings.network.http.streaming.empty')">
                  <template #actions>
                    <GEmptyAction
                      :icon="DdPlus"
                      :label="t('settings.network.common.add')"
                      @click="addRule"
                    />
                  </template>
                </GEmpty>
              </td>
            </tr>
            <tr
              v-for="(rule, index) in streaming.rules"
              :key="index"
              :class="{ 'bg-blue-50': index === selectedIndex }"
              @click="selectedIndex = index"
            >
              <td class="check-cell"><GCheckbox v-model="rule.enabled" /></td>
              <td>{{ rule.prefix }}</td>
              <td class="check-cell"><GCheckbox v-model="rule.includeSubdomains" /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <div class="flex flex-col gap-1.5 mt-2">
      <GCheckbox v-model="streaming.storeResponses" :label="t('settings.network.http.streaming.store')" />
      <GCheckbox v-model="streaming.stripChunkedMetadata" :label="t('settings.network.http.streaming.stripChunked')" />
    </div>

    <EditStreamingRuleModal v-model:visible="modalVisible" :initial="editingRule" @confirm="confirmEdit" />
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { HttpSection, StreamingRule } from '@/services/api/networkTypes'
import { validateUrlPrefix } from './networkRules'
import { injectNetworkSection } from './networkContext'
import EditStreamingRuleModal from './EditStreamingRuleModal.vue'

const { t } = useI18n()
const section = injectNetworkSection<HttpSection>()
const streaming = section.streaming

const selectedIndex = ref(-1)
const modalVisible = ref(false)
let editingIndex = -1
const editingRule = ref<StreamingRule>(createEmptyRule())

function createEmptyRule(): StreamingRule {
  return { enabled: true, prefix: '', includeSubdomains: false }
}

function addRule(): void {
  editingIndex = -1
  editingRule.value = createEmptyRule()
  modalVisible.value = true
}

function editSelected(): void {
  const rules = streaming.rules
  if (selectedIndex.value < 0 || selectedIndex.value >= rules.length) return
  editingIndex = selectedIndex.value
  editingRule.value = JSON.parse(JSON.stringify(rules[editingIndex])) as StreamingRule
  modalVisible.value = true
}

function confirmEdit(rule: StreamingRule): void {
  const error = validateUrlPrefix(rule.prefix)
  if (error) {
    toast.warning(error)
    return
  }
  rule.prefix = rule.prefix.trim()
  const rules = streaming.rules
  if (editingIndex >= 0) {
    rules[editingIndex] = rule
  } else {
    rules.push(rule)
  }
  modalVisible.value = false
}

function removeSelected(): void {
  if (selectedIndex.value < 0) return
  streaming.rules.splice(selectedIndex.value, 1)
  selectedIndex.value = -1
}

async function pasteUrl(): Promise<void> {
  try {
    const text = (await ipcApiService.readClipboardText()).trim()
    if (!text) {
      toast.warning(t('settings.network.common.promptEmptyClipboard'))
      return
    }
    const error = validateUrlPrefix(text)
    if (error) {
      toast.warning(error)
      return
    }
    streaming.rules.push({ enabled: true, prefix: text, includeSubdomains: false })
    toast.success(t('settings.network.common.promptClipAdded'))
  } catch (error) {
    toast.error(t('settings.network.common.promptClipReadFailed', {
      message: error instanceof Error ? error.message : String(error)
    }))
  }
}

async function loadFromFile(): Promise<void> {
  try {
    const path = await ipcApiService.openFileDialog([{ name: 'URL', extensions: ['txt'] }])
    if (!path) return
    const text = await ipcApiService.readTextFile(path)
    const lines = text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
    const invalid = lines.find((line) => validateUrlPrefix(line) !== null)
    if (invalid) {
      toast.warning(t('settings.network.common.promptFileInvalid', { value: invalid }))
      return
    }
    for (const line of lines) {
      streaming.rules.push({ enabled: true, prefix: line, includeSubdomains: false })
    }
    toast.success(t('settings.network.common.promptFileAdded', { count: lines.length }))
  } catch (error) {
    toast.error(t('settings.network.common.promptFileLoadFailed', {
      message: error instanceof Error ? error.message : String(error)
    }))
  }
}
</script>

<style scoped src="./networkCards.css"></style>
