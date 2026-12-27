import dagre from "@dagrejs/dagre";
import type { LayoutDirection, MindNode } from "./types";

export const MIND_NODE_WIDTH = 296;

export interface LayoutNodePosition {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ComputedMindLayout {
  visibleIds: string[];
  positions: Record<string, LayoutNodePosition>;
  edges: Array<{ source: string; target: string }>;
}

/**
 * 依据卡片实际渲染内容准确估算高度，避免 Dagre 排布重叠。
 * 当 React Flow 回传实测高度时优先取较大值。
 */
export function estimateNodeHeight(node: MindNode): number {
  let height = 94; // 顶部内边距 + 标题单行 + 底部元信息行 + 底部内边距

  // 标题超过 14 个字符可能折行
  if (node.title.length > 14) {
    height += 20;
  }

  // 划词微徽章占高度
  if (node.quoteAnchor?.text) {
    height += 28;
  }

  // 摘要文本按约 20 字/行估算（最多显示 2 行）
  const summaryText = node.summary || (node.status === "streaming" ? "正在思考并生成内容..." : "");
  if (summaryText) {
    const lines = Math.min(2, Math.max(1, Math.ceil(summaryText.length / 22)));
    height += lines * 18 + 8;
  }

  return height;
}

export function computeMindMapLayout(
  nodes: Record<string, MindNode>,
  rootNodeId: string | null,
  direction: LayoutDirection,
  measuredHeights: Record<string, number> = {}
): ComputedMindLayout {
  if (!rootNodeId || !nodes[rootNodeId]) {
    return { visibleIds: [], positions: {}, edges: [] };
  }

  const visibleIds: string[] = [];
  const edges: Array<{ source: string; target: string }> = [];
  const visited = new Set<string>();

  function collect(nodeId: string) {
    if (visited.has(nodeId)) return;
    const node = nodes[nodeId];
    if (!node) return;
    visited.add(nodeId);
    visibleIds.push(nodeId);

    if (node.collapsed) return;

    for (const childId of node.childrenIds) {
      if (nodes[childId] && !visited.has(childId)) {
        edges.push({ source: nodeId, target: childId });
        collect(childId);
      }
    }
  }

  collect(rootNodeId);

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: direction,
    nodesep: direction === "LR" ? 36 : 44,
    ranksep: direction === "LR" ? 124 : 92,
    edgesep: 24,
    marginx: 40,
    marginy: 40,
  });

  const dims: Record<string, { width: number; height: number }> = {};

  for (const id of visibleIds) {
    const node = nodes[id];
    const estimated = estimateNodeHeight(node);
    const measured = measuredHeights[id];
    const height =
      typeof measured === "number" && measured > 60
        ? Math.max(estimated, Math.ceil(measured))
        : estimated;
    dims[id] = { width: MIND_NODE_WIDTH, height };
    g.setNode(id, { width: MIND_NODE_WIDTH, height });
  }

  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  const positions: Record<string, LayoutNodePosition> = {};
  for (const id of visibleIds) {
    const positioned = g.node(id);
    const { width, height } = dims[id];
    if (positioned) {
      positions[id] = {
        x: Math.round(positioned.x - width / 2),
        y: Math.round(positioned.y - height / 2),
        width,
        height,
      };
    } else {
      positions[id] = { x: 0, y: 0, width, height };
    }
  }

  return { visibleIds, positions, edges };
}
