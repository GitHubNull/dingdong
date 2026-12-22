<template>
  <section class="card">
    <header class="card-title">
      {{ t('settings.network.tls.serverCerts.title') }}
      <button class="icon-btn-sm ml-2" :disabled="loading" @click="load">
        {{ t('settings.network.common.refresh') }}
      </button>
    </header>
    <p class="card-hint">{{ t('settings.network.tls.serverCerts.hint') }}</p>
    <div class="table-wrap">
      <GDataTable
        class="rule-datatable certs-datatable"
        :value="certs"
        data-key="id"
        @row-dblclick="onRowDblClick"
      >
        <GColumn field="host" :header="t('settings.network.tls.serverCerts.host')" />
        <GColumn field="name" :header="t('settings.network.tls.serverCerts.name')" />
        <GColumn field="issuer" :header="t('settings.network.tls.serverCerts.issuer')" />
        <GColumn field="firstSeen" :header="t('settings.network.tls.serverCerts.firstSeen')" />
        <template #empty>
          <GEmpty size="small" :description="t('settings.network.tls.serverCerts.empty')" />
        </template>
      </GDataTable>
    </div>

    <CertificateDetailModal
      v-model:visible="detailVisible"
      :detail="detail"
      @closed="detail = null"
    />
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import GColumn from 'dingdong-ui/components/display/GColumn.vue'
import GDataTable from 'dingdong-ui/components/display/GDataTable.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { SeenCertDetail, SeenCertSummary } from '@/services/api/networkTypes'
import CertificateDetailModal from './CertificateDetailModal.vue'

const { t } = useI18n()
const certs = ref<SeenCertSummary[]>([])
const loading = ref(false)
const detailVisible = ref(false)
const detail = ref<SeenCertDetail | null>(null)

async function load(): Promise<void> {
  loading.value = true
  try {
    certs.value = await ipcApiService.getSeenServerCertificates()
  } catch (error) {
    toast.error(t('settings.network.common.promptCertLoadFailed', {
      message: error instanceof Error ? error.message : String(error)
    }))
  } finally {
    loading.value = false
  }
}

async function openDetail(id: string): Promise<void> {
  try {
    detail.value = await ipcApiService.getSeenServerCertificate(id)
    detailVisible.value = true
  } catch (error) {
    toast.error(t('settings.network.common.promptCertDetailFailed', {
      message: error instanceof Error ? error.message : String(error)
    }))
  }
}

function onRowDblClick(event: { data: SeenCertSummary }): void {
  void openDetail(event.data.id)
}

onMounted(() => {
  void load()
})
</script>

<style scoped src="./networkCards.css"></style>
