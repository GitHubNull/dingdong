<!--
  运行配置页签：模式三选 + 角色矩阵 + ID 载荷。
  配置存于 authzTestStore.runConfig，测试页「发送请求」直接读取。
-->
<template>
  <div class="run-config-tab">
    <section class="card">
      <h4 class="card-title">{{ t('authz.mode.title') }}</h4>
      <div class="mode-options">
        <label
          v-for="option in modeOptions"
          :key="option.value"
          class="mode-option"
          :class="{ on: runConfig.mode === option.value }"
        >
          <input v-model="runConfig.mode" type="radio" :value="option.value" class="mode-radio" />
          <div class="mode-text">
            <span class="mode-name">{{ option.label }}</span>
            <span class="mode-hint">{{ option.hint }}</span>
          </div>
        </label>
      </div>
    </section>

    <section class="card">
      <h4 class="card-title">{{ t('authz.role.title') }}</h4>
      <AuthzRoleMatrix
        v-model:session-ids="runConfig.sessionIds"
        v-model:baseline-id="runConfig.baselineSessionId"
        v-model:anonymous="runConfig.includeAnonymous"
      />
    </section>

    <section v-if="runConfig.mode === 'idReplace'" class="card">
      <h4 class="card-title">{{ t('authz.payload.title') }}</h4>
      <AuthzPayloadEditor v-model:payload="runConfig.payload" />
    </section>

    <p class="config-hint">{{ t('authz.test.sendHint') }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AuthzRoleMatrix from '@/components/authz/AuthzRoleMatrix.vue'
import AuthzPayloadEditor from '@/components/authz/AuthzPayloadEditor.vue'
import { authzTestStore } from '@/stores/authzTest'

const { t } = useI18n()
const runConfig = authzTestStore.runConfig

const modeOptions = computed(() => [
  { value: 'horizontal' as const, label: t('authz.mode.horizontal'), hint: t('authz.mode.horizontalHint') },
  { value: 'vertical' as const, label: t('authz.mode.vertical'), hint: t('authz.mode.verticalHint') },
  { value: 'idReplace' as const, label: t('authz.mode.idReplace'), hint: t('authz.mode.idReplaceHint') }
])
</script>

<style scoped>
.run-config-tab {
  @apply flex h-full min-h-0 flex-col gap-2 overflow-y-auto p-3;
  background: rgb(var(--c-page));
}

.card {
  @apply shrink-0 rounded-lg border border-gray-200 bg-white p-3;
}

.card-title {
  @apply mb-2 text-xs font-semibold text-gray-700;
}

.mode-options {
  @apply flex flex-col gap-1.5;
}

.mode-option {
  @apply flex cursor-pointer items-start gap-2 rounded border border-gray-200 px-2 py-1.5;
}

.mode-option.on {
  @apply border-blue-400 bg-blue-50/50;
}

.mode-radio {
  @apply mt-0.5;
}

.mode-text {
  @apply flex min-w-0 flex-col;
}

.mode-name {
  @apply text-xs font-medium text-gray-700;
}

.mode-hint {
  @apply text-[10px] text-gray-400;
}

.config-hint {
  @apply shrink-0 px-1 text-[10px] text-gray-400;
}
</style>
