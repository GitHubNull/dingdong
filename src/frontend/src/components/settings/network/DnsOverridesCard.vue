<template>
  <section class="card">
    <header class="card-title">主机名解析覆盖</header>
    <p class="card-hint">
      指定主机名到 IP 地址的映射；仅替换拨号地址，TLS SNI 与 Host 头保持原域名。作用于代理上游与重放。
    </p>
    <div class="toolbar">
      <button class="action-btn-sm" @click="addRule">添加</button>
      <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="editSelected">编辑</button>
      <button class="action-btn-sm" :disabled="selectedIndex < 0" @click="removeSelected">
        删除
      </button>
    </div>
    <div class="table-wrap">
      <table class="rule-table">
        <thead>
          <tr>
            <th class="check-cell">启用</th>
            <th>主机名</th>
            <th>IP 地址</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="dns.overrides.length === 0">
            <td class="empty-cell" colspan="3">尚未配置解析覆盖</td>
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
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import { toast } from '@/composables/useToast'
import type { DnsOverrideRule, DnsSection } from '@/services/api/networkTypes'
import { validateDnsOverride } from './networkRules'
import { injectNetworkSection } from './networkContext'
import EditDnsOverrideModal from './EditDnsOverrideModal.vue'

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
