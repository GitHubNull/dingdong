<template>
  <section class="card">
    <header class="card-title">{{ t('settings.network.tls.clientCert.title') }}</header>
    <p class="card-hint">{{ t('settings.network.tls.clientCert.hint') }}</p>
    <div class="toolbar">
      <button class="action-btn-sm" @click="addRule">{{ t('settings.network.common.add') }}</button>
      <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="removeSelected">
        {{ t('settings.network.common.remove') }}
      </button>
      <button class="action-btn-sm" :disabled="selectedIndex <= 0" @click="move(-1)">
        {{ t('settings.network.common.up') }}
      </button>
      <button
        class="action-btn-sm"
        :disabled="selectedIndex < 0 || selectedIndex >= tls.clientCertificates.length - 1"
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
            <th>{{ t('settings.network.tls.clientCert.host') }}</th>
            <th>{{ t('settings.network.tls.clientCert.type') }}</th>
            <th>{{ t('settings.network.tls.clientCert.alias') }}</th>
            <th>{{ t('settings.network.tls.clientCert.subject') }}</th>
            <th>{{ t('settings.network.tls.clientCert.issuer') }}</th>
            <th>{{ t('settings.network.tls.clientCert.intermediateCas') }}</th>
            <th>{{ t('settings.network.tls.clientCert.key') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="tls.clientCertificates.length === 0">
            <td class="empty-cell" colspan="8">
              <GEmpty size="small" :description="t('settings.network.tls.clientCert.empty')">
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
            v-for="(rule, index) in tls.clientCertificates"
            :key="index"
            :class="{ 'bg-blue-50': index === selectedIndex }"
            @click="selectedIndex = index"
          >
            <td class="check-cell"><GCheckbox v-model="rule.enabled" /></td>
            <td>{{ rule.destinationHost }}</td>
            <td>{{ clientCertTypeLabel(rule.certType, t) }}</td>
            <td>{{ statusAt(index)?.alias || fileName(rule.certPath) }}</td>
            <td>
              <span v-if="statusAt(index)?.error" class="error-text">
                {{ t('settings.network.tls.clientCert.loadFailedInline', { message: statusAt(index)?.error }) }}
              </span>
              <span v-else>{{ statusAt(index)?.subject || '—' }}</span>
            </td>
            <td>{{ statusAt(index)?.issuer || '—' }}</td>
            <td>{{ statusAt(index)?.intermediateCas ?? '—' }}</td>
            <td>{{ statusAt(index)?.keyAlgorithm || '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <EditClientCertModal v-model:visible="modalVisible" :initial="editingRule" @confirm="confirmAdd" />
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
import { clientCertTypeLabel } from './authLabels'
import type { ClientCertRule, ClientCertStatus, TlsSection } from '@/services/api/networkTypes'
import { moveItem, validateClientCertRule } from './networkRules'
import { injectClientCertStatuses, injectNetworkSection } from './networkContext'
import EditClientCertModal from './EditClientCertModal.vue'

const { t } = useI18n()
const tls = injectNetworkSection<TlsSection>()
const clientCertStatuses = injectClientCertStatuses()

const selectedIndex = ref(-1)
const modalVisible = ref(false)
const editingRule = ref<ClientCertRule>(createEmptyRule())

function createEmptyRule(): ClientCertRule {
  return {
    enabled: true,
    destinationHost: '',
    certType: 'pkcs12',
    certPath: '',
    password: ''
  }
}

function statusAt(index: number): ClientCertStatus | undefined {
  return clientCertStatuses.value[index]
}

function fileName(path: string): string {
  const index = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return index >= 0 ? path.slice(index + 1) : path
}

function addRule(): void {
  editingRule.value = createEmptyRule()
  modalVisible.value = true
}

function confirmAdd(rule: ClientCertRule): void {
  const error = validateClientCertRule(rule)
  if (error) {
    toast.warning(error)
    return
  }
  tls.clientCertificates.push(rule)
  modalVisible.value = false
}

function removeSelected(): void {
  if (selectedIndex.value < 0) return
  tls.clientCertificates.splice(selectedIndex.value, 1)
  selectedIndex.value = -1
}

function move(delta: number): void {
  const rules = tls.clientCertificates
  const index = selectedIndex.value
  const target = index + delta
  if (index < 0 || index >= rules.length || target < 0 || target >= rules.length) return
  moveItem(rules, index, delta)
  selectedIndex.value = target
}
</script>

<style scoped src="./networkCards.css"></style>
