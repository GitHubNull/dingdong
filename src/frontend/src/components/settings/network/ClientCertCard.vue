<template>
  <section class="card">
    <header class="card-title">客户端 TLS 证书</header>
    <p class="card-hint">
      当目标主机要求客户端证书时使用；可配置多张证书并指定适用主机。首条主机配置命中的证书生效。仅支持 PKCS#12 / PEM 文件（PKCS#11 硬件令牌为平台已知限制）。
    </p>
    <div class="toolbar">
      <button class="action-btn-sm" @click="addRule">添加</button>
      <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="removeSelected">
        删除
      </button>
      <button class="action-btn-sm" :disabled="selectedIndex <= 0" @click="move(-1)">上移</button>
      <button
        class="action-btn-sm"
        :disabled="selectedIndex < 0 || selectedIndex >= tls.clientCertificates.length - 1"
        @click="move(1)"
      >
        下移
      </button>
    </div>
    <div class="table-wrap">
      <table class="rule-table">
        <thead>
          <tr>
            <th class="check-cell">启用</th>
            <th>主机</th>
            <th>类型</th>
            <th>别名</th>
            <th>主题</th>
            <th>颁发者</th>
            <th>中间 CA</th>
            <th>密钥</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="tls.clientCertificates.length === 0">
            <td class="empty-cell" colspan="8">尚未配置客户端证书</td>
          </tr>
          <tr
            v-for="(rule, index) in tls.clientCertificates"
            :key="index"
            :class="{ 'bg-blue-50': index === selectedIndex }"
            @click="selectedIndex = index"
          >
            <td class="check-cell"><GCheckbox v-model="rule.enabled" /></td>
            <td>{{ rule.destinationHost }}</td>
            <td>{{ clientCertTypeLabel(rule.certType) }}</td>
            <td>{{ statusAt(index)?.alias || fileName(rule.certPath) }}</td>
            <td>
              <span v-if="statusAt(index)?.error" class="error-text">
                加载失败：{{ statusAt(index)?.error }}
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
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import { toast } from '@/composables/useToast'
import { clientCertTypeLabel } from './authLabels'
import type { ClientCertRule, ClientCertStatus, TlsSection } from '@/services/api/networkTypes'
import { moveItem, validateClientCertRule } from './networkRules'
import { injectClientCertStatuses, injectNetworkSection } from './networkContext'
import EditClientCertModal from './EditClientCertModal.vue'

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
