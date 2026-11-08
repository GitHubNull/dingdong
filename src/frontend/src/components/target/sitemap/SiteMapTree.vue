<template>
  <ul class="site-map-tree" role="tree">
    <li v-for="node in nodes" :key="node.key" role="treeitem" :aria-expanded="node.children.length > 0 ? expanded : undefined">
      <div
        class="site-map-tree__row"
        :class="{ 'site-map-tree__row--selected': selectedKey === node.key }"
        :style="{ paddingLeft: `${8 + node.depth * 14}px` }"
        @click="handleRowClick(node)"
      >
        <button
          v-if="node.children.length > 0"
          type="button"
          class="site-map-tree__toggle"
          :aria-label="expanded ? t('target.siteMap.collapse') : t('target.siteMap.expand')"
          @click.stop="expanded = !expanded"
        >
          <RiArrowRightSLine v-if="!expanded" size="14" />
          <RiArrowDownSLine v-else size="14" />
        </button>
        <span v-else class="site-map-tree__toggle site-map-tree__toggle--placeholder" />
        <component :is="iconOf(node)" size="14" class="site-map-tree__icon" :class="`site-map-tree__icon--${node.kind}`" />
        <span class="site-map-tree__label" :title="node.label">{{ node.label }}</span>
        <span
          v-if="node.errorCount > 0"
          class="site-map-tree__count site-map-tree__count--error"
          :title="t('target.siteMap.errorCount', { count: node.errorCount })"
        >{{ node.errorCount }}</span>
        <span
          v-if="node.okCount > 0"
          class="site-map-tree__count site-map-tree__count--ok"
          :title="t('target.siteMap.okCount', { count: node.okCount })"
        >{{ node.okCount }}</span>
        <span class="site-map-tree__count" :title="t('target.siteMap.totalCount', { count: node.count })">{{ node.count }}</span>
      </div>
      <SiteMapTree
        v-if="node.children.length > 0"
        v-show="expanded"
        :nodes="node.children"
        :selected-key="selectedKey"
        @select="emit('select', $event)"
      />
    </li>
  </ul>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref } from 'vue'
import {
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiFileLine,
  RiFolderLine,
  RiGlobalLine
} from '@remixicon/vue'
import type { Component } from 'vue'
import type { SiteMapNode, SiteMapNodeKind } from './siteMapTree'

defineOptions({ name: 'SiteMapTree' })

const { t } = useI18n()

const props = defineProps<{
  nodes: SiteMapNode[]
  selectedKey?: string | null
}>()

const emit = defineEmits<{
  select: [node: SiteMapNode]
}>()

const expanded = ref(props.nodes[0]?.depth === 0)

const icons: Record<SiteMapNodeKind, Component> = {
  host: RiGlobalLine,
  dir: RiFolderLine,
  path: RiFileLine
}

const iconOf = (node: SiteMapNode): Component => icons[node.kind]

function handleRowClick(node: SiteMapNode) {
  if (node.children.length > 0) expanded.value = true
  emit('select', node)
}
</script>

<style scoped>
.site-map-tree {
  @apply m-0 list-none p-0;
}

.site-map-tree__row {
  @apply flex h-7 cursor-pointer items-center gap-1 pr-2 text-[13px] text-gray-700;
}

.site-map-tree__row:hover {
  @apply bg-gray-100;
}

.site-map-tree__row--selected,
.site-map-tree__row--selected:hover {
  @apply bg-blue-50 text-blue-700;
}

.site-map-tree__toggle {
  @apply flex h-4 w-4 shrink-0 items-center justify-center rounded text-gray-400 hover:text-gray-600;
}

.site-map-tree__toggle--placeholder {
  @apply cursor-default;
}

.site-map-tree__icon {
  @apply shrink-0 text-gray-400;
}

.site-map-tree__icon--host {
  @apply text-blue-500;
}

.site-map-tree__icon--dir {
  @apply text-amber-500;
}

.site-map-tree__row--selected .site-map-tree__icon {
  @apply text-blue-600;
}

.site-map-tree__label {
  @apply min-w-0 flex-1 truncate;
}

.site-map-tree__count {
  @apply shrink-0 rounded bg-gray-100 px-1 text-[11px] leading-4 text-gray-500;
}

.site-map-tree__count--ok {
  @apply bg-green-50 text-green-600;
}

.site-map-tree__count--error {
  @apply bg-red-50 text-red-600;
}
</style>
