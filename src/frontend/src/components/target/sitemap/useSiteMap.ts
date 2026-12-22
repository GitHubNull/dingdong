import { computed, ref } from 'vue'
import { apiService, type SiteMapRequest } from '@/services/api'
import { toast } from '@/composables/useToast'
import { buildSiteMapTree, type SiteMapNode } from './siteMapTree'
import { useI18n } from 'vue-i18n'
import { targetViewStore } from '@/stores/targetView'

export function useSiteMap(
) {
  const { t } = useI18n()
  const loading = ref(false)
  const tree = ref<SiteMapNode[]>([])
  const selectedNode = ref<SiteMapNode | null>(null)
  const nodeRequests = ref<SiteMapRequest[]>([])
  const nodeRequestsLoading = ref(false)

  const isEmpty = computed(() => !loading.value && tree.value.length === 0)

  async function loadSiteMap() {
    loading.value = true
    try {
      const hosts = await apiService.listSiteMap()
      tree.value = buildSiteMapTree(hosts)
      // 恢复上次选中的节点（跨模块切换/刷新后按 key 重新定位并重载请求列表）
      const key = selectedNode.value?.key ?? targetViewStore.siteMapSelectedKey.value
      const node = key ? findNode(tree.value, key) : null
      if (node) {
        await selectNode(node)
      } else {
        selectedNode.value = null
        nodeRequests.value = []
        targetViewStore.siteMapSelectedKey.value = null
      }
    } catch (error) {
      toast.error(t('target.siteMap.loadFail', { msg: messageOf(error) }))
    } finally {
      loading.value = false
    }
  }

  async function selectNode(node: SiteMapNode) {
    selectedNode.value = node
    targetViewStore.siteMapSelectedKey.value = node.key
    nodeRequestsLoading.value = true
    nodeRequests.value = []
    try {
      nodeRequests.value = await apiService.listSiteMapRequests(node.host, node.pathPrefix ?? undefined)
    } catch (error) {
      toast.error(t('target.siteMap.nodeLoadFail', { msg: messageOf(error) }))
    } finally {
      nodeRequestsLoading.value = false
    }
  }

  return {
    loading,
    tree,
    isEmpty,
    selectedNode,
    nodeRequests,
    nodeRequestsLoading,
    loadSiteMap,
    selectNode
  }
}

function findNode(nodes: SiteMapNode[], key: string): SiteMapNode | null {
  for (const node of nodes) {
    if (node.key === key) return node
    const found = findNode(node.children, key)
    if (found) return found
  }
  return null
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
