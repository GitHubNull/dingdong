<template>
  <section class="card">
    <header class="card-title">{{ t('settings.network.conn.upstream.title') }}</header>
    <p class="card-hint">{{ t('settings.network.conn.upstream.hint') }}</p>
    <div class="toolbar">
      <button class="action-btn-sm" @click="addRule">{{ t('settings.network.common.add') }}</button>
      <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="editSelected">
        {{ t('settings.network.common.edit') }}
      </button>
      <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="removeSelected">
        {{ t('settings.network.common.remove') }}
      </button>
      <button class="action-btn-sm" :disabled="selectedIndex <= 0" @click="move(-1)">
        {{ t('settings.network.common.up') }}
      </button>
      <button
        class="action-btn-sm"
        :disabled="selectedIndex < 0 || selectedIndex >= section.upstreamProxies.length - 1"
        @click="move(1)"
      >
        {{ t('settings.network.common.down') }}
      </button>
    </div>
    <div class="table-wrap">
      <table class="rule-table">
        <thead>
          <tr>
            <th class="check-cell">{{ t('settings.network.common.enabled') }}</th>
            <th>{{ t('settings.network.conn.upstream.destHost') }}</th>
            <th>{{ t('settings.network.conn.upstream.proxyHost') }}</th>
            <th>{{ t('settings.network.conn.upstream.proxyPort') }}</th>
            <th>{{ t('settings.network.conn.upstream.authType') }}</th>
            <th>{{ t('settings.network.conn.upstream.username') }}</th>
            <th>{{ t('settings.network.conn.upstream.description') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="section.upstreamProxies.length === 0">
            <td class="empty-cell" colspan="7">
              <GEmpty size="small" :description="t('settings.network.conn.upstream.empty')">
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
            v-for="(rule, index) in section.upstreamProxies"
            :key="index"
            :class="{ 'bg-blue-50': index === selectedIndex }"
            @click="selectedIndex = index"
          >
            <td class="check-cell"><GCheckbox v-model="rule.enabled" /></td>
            <td>{{ rule.destinationHost }}</td>
            <td>{{ rule.proxyHost || t('settings.network.conn.upstream.direct') }}</td>
            <td>{{ rule.proxyHost ? rule.proxyPort : '' }}</td>
            <td>{{ proxyAuthTypeLabel(rule.authType, t) }}</td>
            <td>{{ rule.username }}</td>
            <td>{{ rule.description }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <EditUpstreamRuleModal v-model:visible="modalVisible" :initial="editingRule" @confirm="confirmEdit" />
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
import { proxyAuthTypeLabel } from './authLabels'
import type { ConnectionsSection, UpstreamProxyRule } from '@/services/api/networkTypes'
import { validateUpstreamRule, moveItem } from './networkRules'
import { injectNetworkSection } from './networkContext'
import EditUpstreamRuleModal from './EditUpstreamRuleModal.vue'

const { t } = useI18n()
const section = injectNetworkSection<ConnectionsSection>()

const selectedIndex = ref(-1)
const modalVisible = ref(false)
let editingIndex = -1
const editingRule = ref<UpstreamProxyRule>(createEmptyRule())

function createEmptyRule(): UpstreamProxyRule {
  return {
    enabled: true,
    destinationHost: '*',
    proxyHost: '',
    proxyPort: 0,
    authType: 'none',
    username: '',
    password: '',
    domain: '',
    domainHostname: '',
    spnegoEncoding: 'der',
    negotiateAuthScheme: 'negotiate',
    description: ''
  }
}

function addRule(): void {
  editingIndex = -1
  editingRule.value = createEmptyRule()
  modalVisible.value = true
}

function editSelected(): void {
  const rules = section.upstreamProxies
  if (selectedIndex.value < 0 || selectedIndex.value >= rules.length) return
  editingIndex = selectedIndex.value
  editingRule.value = JSON.parse(JSON.stringify(rules[editingIndex])) as UpstreamProxyRule
  modalVisible.value = true
}

function confirmEdit(rule: UpstreamProxyRule): void {
  const error = validateUpstreamRule(rule)
  if (error) {
    toast.warning(error)
    return
  }
  const rules = section.upstreamProxies
  if (editingIndex >= 0) {
    rules[editingIndex] = rule
  } else {
    rules.push(rule)
  }
  modalVisible.value = false
}

function removeSelected(): void {
  if (selectedIndex.value < 0) return
  section.upstreamProxies.splice(selectedIndex.value, 1)
  selectedIndex.value = -1
}

function move(delta: number): void {
  const rules = section.upstreamProxies
  const index = selectedIndex.value
  const target = index + delta
  if (index < 0 || index >= rules.length || target < 0 || target >= rules.length) return
  moveItem(rules, index, delta)
  selectedIndex.value = target
}
</script>

<style scoped src="./networkCards.css"></style>
