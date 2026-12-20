import type { PipelineGraph, PipelineNodeKind } from '@/services/api/pipelineTypes'

export interface PipelineNodeHit {
  graphId: string
  graphName: string
  nodeId: string
  nodeName: string
  kind: PipelineNodeKind
}

export const PIPELINE_SEARCH_LIMIT = 30

export function searchPipelineNodes(
  graphs: PipelineGraph[],
  query: string,
  kindLabel: (kind: PipelineNodeKind) => string
): PipelineNodeHit[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  const hits: PipelineNodeHit[] = []
  for (const graph of graphs) {
    const graphName = graph.name || graph.id
    const graphMatch = graphName.toLowerCase().includes(needle)
    for (const node of graph.nodes) {
      const fields = [node.name, node.comment ?? '', kindLabel(node.kind), node.kind]
      const matched = graphMatch || fields.some((text) => text.toLowerCase().includes(needle))
      if (!matched) continue
      hits.push({
        graphId: graph.id,
        graphName,
        nodeId: node.id,
        nodeName: node.name || kindLabel(node.kind),
        kind: node.kind
      })
      if (hits.length >= PIPELINE_SEARCH_LIMIT) return hits
    }
  }
  return hits
}
