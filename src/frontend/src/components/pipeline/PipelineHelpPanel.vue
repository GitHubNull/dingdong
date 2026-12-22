<template>
  <div class="help-panel">
    <div class="help-search">
      <GInput v-model="search" :placeholder="t('pipeline.help.searchPlaceholder')" />
      <button
        v-if="search"
        type="button"
        class="search-clear"
        :aria-label="t('pipeline.help.clearSearch')"
        @click="search = ''"
      >
        <DdClose size="14" />
      </button>
    </div>
    <div class="help-nav">
      <template v-for="category in categories" :key="category.id">
        <template v-if="category.docs.length">
          <div class="nav-category">{{ t(`pipeline.help.categories.${category.id}`) }}</div>
          <button
            v-for="doc in category.docs"
            :key="doc.id"
            type="button"
            class="nav-item"
            :class="{ 'nav-item--active': activeDoc?.id === doc.id }"
            @click="activeId = doc.id"
          >
            <span class="nav-title">{{ doc.title }}</span>
            <span class="nav-summary">{{ doc.summary }}</span>
          </button>
        </template>
      </template>
    </div>
    <div class="help-article">
      <template v-if="activeDoc">
        <div class="article-title">{{ activeDoc.title }}</div>
        <div class="article-summary">{{ activeDoc.summary }}</div>
        <template v-for="block in blocks" :key="block.key">
          <div v-if="block.type === 'heading'" class="article-h">{{ block.text }}</div>
          <p v-else-if="block.type === 'text'" class="article-p">{{ block.text }}</p>
          <ul v-else-if="block.type === 'list'" class="article-list">
            <li v-for="(item, i) in block.items" :key="i">{{ item }}</li>
          </ul>
          <pre v-else class="article-code">{{ block.text }}</pre>
        </template>
      </template>
      <div v-else class="help-empty">{{ t('pipeline.help.empty') }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdClose } from '@/components/ui/icon/ddCompatIcons'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import { pipelineStore } from '@/stores/pipeline'
import { HELP_CATEGORIES, helpDocsFor, parseHelpBody } from './helpDocs'

const { t, locale } = useI18n()
const search = ref('')
const activeId = ref('')

const docs = computed(() => helpDocsFor(locale.value))
const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  if (!query) return docs.value
  return docs.value.filter((doc) =>
    [doc.title, doc.summary, doc.body].some((field) => field.toLowerCase().includes(query))
  )
})
const categories = computed(() =>
  HELP_CATEGORIES.map((id) => ({
    id,
    docs: filtered.value.filter((doc) => doc.category === id)
  }))
)
const activeDoc = computed(() => {
  const list = filtered.value
  return list.find((doc) => doc.id === activeId.value) ?? list[0] ?? null
})
const blocks = computed(() =>
  (activeDoc.value ? parseHelpBody(activeDoc.value.body) : []).map((block, index) => ({
    ...block,
    key: index
  }))
)

function applyTopic(): void {
  const topic = pipelineStore.helpTopic.value
  if (!topic) return
  if (docs.value.some((doc) => doc.id === topic)) {
    activeId.value = topic
    search.value = ''
  }
}

watch(() => pipelineStore.helpRequest.value, () => applyTopic())
applyTopic()
</script>

<style scoped>
.help-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
}

.help-search {
  position: relative;
  padding: 10px 10px 8px;
  flex-shrink: 0;
}

.search-clear {
  position: absolute;
  right: 16px;
  top: calc(50% - 1px);
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: rgb(var(--c-gray-500));
  cursor: pointer;
}

.search-clear:hover {
  background: rgb(var(--c-gray-200));
  color: rgb(var(--c-gray-700));
}

.help-nav {
  max-height: 190px;
  overflow-y: auto;
  padding: 0 8px 8px;
  border-bottom: 1px solid rgb(var(--c-gray-200));
  flex-shrink: 0;
}

.nav-category {
  padding: 6px 4px 3px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: rgb(var(--c-gray-500));
}

.nav-item {
  display: flex;
  flex-direction: column;
  gap: 1px;
  width: 100%;
  padding: 5px 7px;
  border: none;
  border-radius: 5px;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.nav-item:hover {
  background: rgb(var(--c-gray-100));
}

.nav-item--active {
  background: rgb(var(--c-blue-50, 239 246 255));
}

.nav-title {
  font-size: 12px;
  font-weight: 600;
  color: rgb(var(--c-gray-900));
}

.nav-item--active .nav-title {
  color: rgb(var(--c-blue-700, 29 78 216));
}

.nav-summary {
  font-size: 11px;
  color: rgb(var(--c-gray-500));
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.help-article {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 12px 14px;
}

.article-title {
  font-size: 14px;
  font-weight: 700;
  color: rgb(var(--c-gray-900));
}

.article-summary {
  margin-top: 3px;
  font-size: 12px;
  line-height: 1.5;
  color: rgb(var(--c-gray-600));
}

.article-h {
  margin-top: 12px;
  font-size: 12px;
  font-weight: 700;
  color: rgb(var(--c-gray-800));
}

.article-p {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: rgb(var(--c-gray-700));
  white-space: pre-wrap;
  word-break: break-word;
}

.article-list {
  margin: 5px 0 0;
  padding-left: 16px;
  font-size: 12px;
  line-height: 1.6;
  color: rgb(var(--c-gray-700));
}

.article-list li {
  margin-top: 2px;
  word-break: break-word;
}

.article-code {
  margin: 6px 0 0;
  padding: 7px 8px;
  border-radius: 5px;
  background: rgb(var(--c-page));
  border: 1px solid rgb(var(--c-gray-200));
  font-size: 11px;
  font-family: var(--font-mono);
  white-space: pre-wrap;
  word-break: break-all;
  color: rgb(var(--c-gray-800));
}

.help-empty {
  padding: 24px 0;
  text-align: center;
  font-size: 12px;
  color: rgb(var(--c-gray-500));
}
</style>
