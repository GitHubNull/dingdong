<template>
  <div class="cli-settings">
    <div class="page-toolbar">
      <span class="scope-note">{{ t('settings.cliPage.scopeNote') }}</span>
      <div class="toolbar-actions">
        <GButton size="sm" variant="secondary" :disabled="!dirty || saving" @click="resetDraft">
          {{ t('settings.scope.undo') }}
        </GButton>
        <GButton size="sm" variant="primary" :loading="saving" :disabled="!dirty" @click="handleSave">
          {{ t('settings.scope.save') }}
        </GButton>
      </div>
    </div>

    <p v-if="loading" class="page-loading">{{ t('settings.page.loading') }}</p>

    <template v-else-if="view">
      <section class="card">
        <header class="card-title">{{ t('settings.cliPage.statusTitle') }}</header>
        <div class="status-line">
          <GBadge :variant="statusVariant" size="sm">{{ statusText }}</GBadge>
          <span class="field-label">{{ t('settings.cliPage.listenAddress') }}</span>
          <code class="status-address">{{ listenAddress }}</code>
        </div>
        <p v-if="view.runtime.error" class="error" role="alert">{{ view.runtime.error }}</p>
        <p class="field-hint">{{ buildHint }}</p>
        <p class="field-hint">{{ sourceHint }}</p>
        <p v-if="view.runtime.envOverride" class="field-hint field-hint--warn">
          {{ t('settings.cliPage.envOverrideHint') }}
        </p>
      </section>

      <section class="card">
        <div class="form-field">
          <div class="switch-row">
            <span class="field-label">{{ t('settings.cliPage.enabled') }}</span>
            <GSwitch v-model="enabled" size="small" />
          </div>
          <span class="field-hint">{{ t('settings.cliPage.enabledHint') }}</span>
        </div>

        <div class="form-field">
          <span class="field-label">{{ t('settings.cliPage.listenHost') }}</span>
          <GInput
            v-model="listenHost"
            size="sm"
            :placeholder="t('settings.cliPage.listenHostPlaceholder')"
          />
          <span class="field-hint">{{ t('settings.cliPage.listenHostHint') }}</span>
        </div>

        <div class="form-field">
          <div class="field-row">
            <span class="field-label">{{ t('settings.cliPage.listenPort') }}</span>
            <GNumberInput
              v-model="listenPort"
              class="port-input"
              size="small"
              :min="1"
              :max="65535"
              :precision="0"
            />
          </div>
          <span class="field-hint">{{ t('settings.cliPage.listenPortHint') }}</span>
        </div>
      </section>

      <section class="card">
        <header class="card-title">{{ t('settings.cliPage.remoteTitle') }}</header>
        <div class="form-field">
          <div class="switch-row">
            <span class="field-label">{{ t('settings.cliPage.remoteEnabled') }}</span>
            <GSwitch
              :model-value="remoteEnabled"
              size="small"
              @update:model-value="handleRemoteToggle"
            />
          </div>
          <span v-if="remoteError" class="error" role="alert">{{ remoteError }}</span>
          <span class="field-hint">{{ t('settings.cliPage.remoteHint') }}</span>
        </div>

        <div class="form-field">
          <span class="field-label">{{ t('settings.cliPage.token') }}</span>
          <div class="token-row">
            <code class="token-value">{{ tokenDisplay }}</code>
            <div class="token-actions">
              <GButton
                size="sm"
                variant="secondary"
                :disabled="!view.tokenSet || copying"
                :loading="copying"
                @click="copyStoredToken"
              >
                {{ t('settings.cliPage.copyToken') }}
              </GButton>
              <GButton
                size="sm"
                variant="secondary"
                :disabled="generating"
                @click="requestGenerateToken"
              >
                {{ view.tokenSet ? t('settings.cliPage.resetToken') : t('settings.cliPage.generateToken') }}
              </GButton>
            </div>
          </div>
          <div v-if="newToken" class="new-token">
            <div class="new-token-head">
              <span class="new-token-title">{{ t('settings.cliPage.newTokenTitle') }}</span>
              <GButton size="sm" variant="primary" @click="copyNewToken">
                {{ t('settings.cliPage.copyToken') }}
              </GButton>
            </div>
            <code class="new-token-value">{{ newToken }}</code>
            <span class="field-hint field-hint--warn">{{ t('settings.cliPage.newTokenHint') }}</span>
          </div>
          <span class="field-hint">{{ t('settings.cliPage.tokenHint') }}</span>
          <span class="field-hint">{{ t('settings.cliPage.tokenSecurityHint') }}</span>
        </div>
      </section>

      <section class="card">
        <header class="card-title">{{ t('settings.cliPage.usageTitle') }}</header>
        <pre class="code-block">{{ t('settings.cliPage.usageLocal') }}</pre>
        <pre class="code-block">{{ t('settings.cliPage.usageRemote') }}</pre>
        <p class="field-hint">{{ t('settings.cliPage.usageHint') }}</p>
      </section>
    </template>

    <GConfirm
      v-model="showGenerateConfirm"
      :title="t('settings.cliPage.generateConfirmTitle')"
      :content="t('settings.cliPage.generateConfirmMessage')"
      type="warning"
      :confirm-text="t('settings.cliPage.generateConfirm')"
      @confirm="confirmGenerateToken"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GBadge from 'dingdong-ui/components/display/GBadge.vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'

import { useCliSettings } from './useCliSettings'

const { t } = useI18n()
const {
  view,
  loading,
  saving,
  generating,
  copying,
  enabled,
  listenHost,
  listenPort,
  remoteEnabled,
  remoteError,
  newToken,
  showGenerateConfirm,
  dirty,
  statusText,
  statusVariant,
  listenAddress,
  buildHint,
  sourceHint,
  tokenDisplay,
  resetDraft,
  handleRemoteToggle,
  handleSave,
  copyStoredToken,
  copyNewToken,
  requestGenerateToken,
  confirmGenerateToken
} = useCliSettings()
</script>

<style scoped>
.cli-settings {
  @apply flex flex-col gap-3;
}
.page-toolbar {
  @apply flex flex-wrap items-center justify-between gap-2;
}
.scope-note {
  @apply text-xs text-gray-500;
}
.toolbar-actions {
  @apply flex items-center gap-2;
}
.page-loading {
  @apply text-xs text-gray-500;
}
.card {
  @apply flex flex-col gap-4 rounded-lg border border-gray-200 bg-white px-4 py-4;
}
.card-title {
  @apply text-sm font-semibold text-gray-800;
}
.status-line {
  @apply flex flex-wrap items-center gap-2 text-xs text-gray-600;
}
.status-address {
  @apply rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs text-gray-700;
}
.form-field {
  @apply flex flex-col gap-1.5;
}
.switch-row {
  @apply flex items-center justify-between gap-3;
}
.field-row {
  @apply flex items-center justify-between gap-3;
}
.field-label {
  @apply text-sm font-medium text-gray-700;
}
.field-hint {
  @apply text-xs text-gray-500;
}
.field-hint--warn {
  @apply text-amber-700;
}
.error {
  @apply text-xs text-red-600;
}
.port-input {
  @apply w-32 shrink-0;
}
.token-row {
  @apply flex flex-wrap items-center justify-between gap-2;
}
.token-actions {
  @apply flex items-center gap-2;
}
.token-value {
  @apply min-w-0 flex-1 break-all rounded bg-gray-100 px-2 py-1 font-mono text-xs text-gray-700;
}
.new-token {
  @apply flex flex-col gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2;
}
.new-token-head {
  @apply flex items-center justify-between gap-2;
}
.new-token-title {
  @apply text-xs font-semibold text-amber-800;
}
.new-token-value {
  @apply break-all rounded bg-white px-2 py-1 font-mono text-xs text-gray-800;
}
.code-block {
  @apply overflow-x-auto rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 font-mono text-xs leading-5 text-gray-700;
}
</style>
