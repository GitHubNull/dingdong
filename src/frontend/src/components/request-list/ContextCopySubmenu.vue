<!--
  右键菜单复制子菜单（行菜单完整模式与正文查看器精简模式共用）：
  hover 展开的左侧跟随子面板；各类复制项与原始报文下载。
-->
<template>
  <div class="relative group">
    <div class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100">
      <div class="flex items-center gap-3">
        <RiFileCopyLine size="14" />
        {{ t('request.contextMenu.copyAs') }}
      </div>
      <RiArrowRightSLine size="14" />
    </div>

    <div class="absolute left-full top-0 ml-1 min-w-[150px] rounded-lg border border-gray-200 bg-white py-2 opacity-0 invisible shadow-lg transition-all group-hover:visible group-hover:opacity-100">
      <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="emit('pick', 'url')">
        <RiFileCopyLine size="14" />
        URL
      </div>
      <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="emit('pick', 'curl')">
        <RiFileCopyLine size="14" />
        {{ t('request.contextMenu.curl') }}
      </div>
      <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="emit('pick', 'json')">
        <RiFileCopyLine size="14" />
        {{ t('request.contextMenu.json') }}
      </div>
      <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="emit('pick', 'python')">
        <RiFileCopyLine size="14" />
        {{ t('request.contextMenu.python') }}
      </div>
      <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="emit('pick', 'rawHttp')">
        <RiFileCopyLine size="14" />
        {{ t('request.contextMenu.rawHttp') }}
      </div>
      <div class="my-1 h-px bg-gray-200"></div>
      <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="emit('pick', 'downloadRaw')">
        <RiDownloadLine size="14" />
        {{ t('request.contextMenu.downloadRaw') }}
      </div>
      <div class="flex items-center gap-3 px-4 py-1 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100" @click="emit('pick', 'fullRequest')">
        <RiFileCopyLine size="14" />
        {{ t('request.contextMenu.fullRequest') }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RiArrowRightSLine, RiDownloadLine, RiFileCopyLine } from '@remixicon/vue'

const { t } = useI18n()

const emit = defineEmits<{
  pick: [action: 'url' | 'curl' | 'json' | 'python' | 'rawHttp' | 'downloadRaw' | 'fullRequest']
}>()
</script>
