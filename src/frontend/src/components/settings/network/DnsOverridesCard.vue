<template>
  <section class="card">
    <header class="card-title">{{ t('settings.network.dns.overrides.title') }}</header>
    <p class="card-hint">{{ t('settings.network.dns.overrides.hint') }}</p>
    <div class="toolbar">
      <button class="action-btn-sm" @click="addRule">{{ t('settings.network.common.add') }}</button>
      <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="editSelected">
        {{ t('settings.network.common.edit') }}
      </button>
      <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="removeSelected">
        {{ t('settings.network.common.remove') }}
      </button>
    </div>
    <div class="table-wrap">
      <table class="rule-table">
        <thead>
          <tr>
            <th class="check-cell">{{ t('settings.network.common.enabled') }}</th>
            <th>{{ t('settings.network.dns.overrides.hostname') }}</th>
            <th>{{ t('settings.network.dns.overrides.ipAddress') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="dns.overrides.length === 0">
            <td class="empty-cell" colspan="3">
              <GEmpty size="small" :description="t('settings.network.dns.overrides.empty')">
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
            v-for="(rule, index) in dns.overrides"
            :key="index"
            :class="{ 'bg-blue-50': index === selectedIndex }"
            @click="selectedIndex = index"
          >
            <td class="check-cell"><GCheckbox v-model="rule.enabled" /></td>
            <td>{{ rule.hostname }}</td>
            <td>{{ rule.ipAddress }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <EditDnsOverrideModal v-model:visible="modalVisible" :initial="editingRule" @confirm="confirmEdit" />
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
import type { DnsOverrideRule, DnsSection } from '@/services/api/networkTypes'
import { validateDnsOverride } from './networkRules'
import { injectNetworkSection } from './networkContext'
import EditDnsOverrideModal from './EditDnsOverrideModal.vue'

const { t } = useI18n()
const dns = injectNetworkSection<DnsSection>()

const selectedIndex = ref(-1)
const modalVisible = ref(false)
let editingIndex = -1
const editingRule = ref<DnsOverrideRule>(createEmptyRule())

function createEmptyRule(): DnsOverrideRule {
  return { enabled: true, hostname: '', ipAddress: '' }
}

function addRule(): void {
  editingIndex = -1
  editingRule.value = createEmptyRule()
  modalVisible.value = true
}

function editSelected(): void {
  const rules = dns.overrides
  if (selectedIndex.value < 0 || selectedIndex.value >= rules.length) return
  editingIndex = selectedIndex.value
  editingRule.value = JSON.parse(JSON.stringify(rules[editingIndex])) as DnsOverrideRule
  modalVisible.value = true
}

function confirmEdit(rule: DnsOverrideRule): void {
  const error = validateDnsOverride(rule)
  if (error) {
    toast.warning(error)
    return
  }
  rule.hostname = rule.hostname.trim()
  rule.ipAddress = rule.ipAddress.trim()
  const rules = dns.overrides
  if (editingIndex >= 0) {
    rules[editingIndex] = rule
  } else {
    rules.push(rule)
  }
  modalVisible.value = false
}

function removeSelected(): void {
  if (selectedIndex.value < 0) return
  dns.overrides.splice(selectedIndex.value, 1)
  selectedIndex.value = -1
}
</script>

<style scoped src="./networkCards.css"></style>
