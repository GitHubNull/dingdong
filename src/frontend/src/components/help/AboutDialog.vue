<template>
  <GModal
    :model-value="modelValue"
    width="420px"
    draggable
    :title="t('help.about.title')"
    :close-on-escape="!nestedOpen"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="about-dialog">
      <img class="about-dialog__icon" :src="appIcon" alt="Dingdong" />
      <h3 class="about-dialog__name">{{ t('help.about.appName') }}</h3>
      <p class="about-dialog__version">
        {{ version ? t('help.about.version', { version }) : t('help.about.versionUnknown') }}
      </p>

      <div class="about-dialog__section about-dialog__section--warning">
        <h4 class="about-dialog__section-title">{{ t('help.about.disclaimerTitle') }}</h4>
        <p class="about-dialog__section-body">{{ t('help.about.disclaimer') }}</p>
        <button
          type="button"
          class="about-dialog__doc-link about-dialog__doc-link--disclaimer"
          @click="openDoc('disclaimer')"
        >
          <span>{{ t('help.about.viewDisclaimer') }}</span>
          <DdChevronRight size="14" />
        </button>
      </div>

      <div class="about-dialog__section">
        <h4 class="about-dialog__section-title">{{ t('help.about.licenseTitle') }}</h4>
        <p class="about-dialog__section-body">{{ t('help.about.license') }}</p>
        <button
          type="button"
          class="about-dialog__doc-link about-dialog__doc-link--license"
          @click="openDoc('license')"
        >
          <span>{{ t('help.about.viewLicense') }}</span>
          <DdChevronRight size="14" />
        </button>
      </div>

      <div class="about-dialog__repo">
        <span class="about-dialog__repo-label">{{ t('help.about.repoLabel') }}</span>
        <button
          type="button"
          class="about-dialog__repo-link"
          :title="t('help.about.repoOpen')"
          @click="openRepo"
        >
          <DdExternalLink size="14" />
          <span>github.com/GitHubNull/dingdong</span>
        </button>
      </div>
    </div>
  </GModal>
  <LegalDocDialog v-model="docOpen" :doc="docKind" />
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdChevronRight, DdExternalLink } from '@/components/ui/icon/ddCompatIcons'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import LegalDocDialog from './LegalDocDialog.vue'
import { useNestedModalGuard } from '@/components/intruder/useNestedModalGuard'
import { ipcApiService } from '@/services/api'
import { useToast } from '@/composables/useToast'
import appIcon from '@/assets/images/app-icon.png'

const REPO_URL = 'https://github.com/GitHubNull/dingdong'

interface Props {
  modelValue: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const { t } = useI18n()
const toast = useToast()
const version = ref<string | null>(null)
const { nestedOpen } = useNestedModalGuard()

const docOpen = ref(false)
const docKind = ref<'license' | 'disclaimer'>('license')

function openDoc(kind: 'license' | 'disclaimer'): void {
  docKind.value = kind
  docOpen.value = true
}

// 打开时取一次真实版本号；浏览器调试桥不含 get_app_version，静默兜底
watch(
  () => props.modelValue,
  async (open) => {
    if (!open || version.value !== null) return
    try {
      version.value = await ipcApiService.getAppVersion()
    } catch {
      version.value = null
    }
  }
)

async function openRepo(): Promise<void> {
  try {
    await ipcApiService.openUrl(REPO_URL)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    toast.error(t('common.operationFailed', { message }))
  }
}
</script>

<style scoped>
.about-dialog {
  @apply flex flex-col items-center;
}

.about-dialog__icon {
  @apply h-16 w-16 rounded-2xl;
}

.about-dialog__name {
  @apply mt-3 text-lg font-semibold text-gray-900;
}

.about-dialog__version {
  @apply mt-1 text-sm text-gray-500;
}

.about-dialog__section {
  @apply mt-4 w-full rounded-lg border border-gray-200 bg-gray-50 px-4 py-3;
}

.about-dialog__section--warning {
  @apply border-amber-200 bg-amber-50;
}

.about-dialog__section-title {
  @apply text-sm font-semibold text-gray-900;
}

.about-dialog__section-body {
  @apply mt-1 text-sm leading-6 text-gray-600;
}

.about-dialog__doc-link {
  @apply mt-2 inline-flex items-center gap-0.5 text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline;
}

.about-dialog__repo {
  @apply mt-4 flex w-full items-center justify-between;
}

.about-dialog__repo-label {
  @apply text-sm text-gray-500;
}

.about-dialog__repo-link {
  @apply flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700 hover:underline;
}
</style>
