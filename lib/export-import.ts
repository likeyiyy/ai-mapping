import { getActionLabel } from "./context-builder";
import { normalizeModelId } from "./deepseek";
import type { ExportEnvelope, MindMapTopic, MindNode } from "./types";

export function createId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

export function exportTopicToJson(topic: MindMapTopic): string {
  const envelope: ExportEnvelope = {
    version: 2,
    exportedAt: new Date().toISOString(),
    topic,
  };
  return JSON.stringify(envelope, null, 2);
}

export function exportTopicToMarkdown(topic: MindMapTopic): string {
  const lines: string[] = [];
  lines.push(`# ${topic.title}`);
  lines.push("");
  lines.push(
    `> 导出自 AI Mapping v2 · 节点数：${Object.keys(topic.nodes).length} · 布局：${topic.layoutDirection}`
  );
  lines.push("");

  const visited = new Set<string>();

  function walk(nodeId: string, depth: number) {
    if (visited.has(nodeId)) return;
    const node = topic.nodes[nodeId];
    if (!node) return;
    visited.add(nodeId);

    const headingLevel = Math.min(depth + 2, 6);
    const prefix = "#".repeat(headingLevel);
    lines.push(`${prefix} ${node.title}`);
    lines.push("");

    if (node.quoteAnchor) {
      lines.push(
        `> **划词锚点（${getActionLabel(node.quoteAnchor.action)}）**：${node.quoteAnchor.text}`
      );
      lines.push("");
    }

    lines.push(`**提问**：${node.prompt}`);
    lines.push("");

    if (node.summary) {
      lines.push(`*要点：${node.summary}*`);
      lines.push("");
    }

    if (node.response.trim()) {
      lines.push(node.response.trim());
      lines.push("");
    }

    for (const childId of node.childrenIds) {
      walk(childId, depth + 1);
    }
  }

  if (topic.rootNodeId && topic.nodes[topic.rootNodeId]) {
    walk(topic.rootNodeId, 0);
  } else {
    for (const id of Object.keys(topic.nodes)) {
      walk(id, 0);
    }
  }

  return lines.join("\n").trim() + "\n";
}

export function parseImportedTopicJson(
  rawText: string,
  existingTopicIds: Set<string>
): MindMapTopic {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("JSON 格式无效，请检查文件内容。");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("导入数据不是有效的主题对象。");
  }

  const candidate =
    "topic" in parsed && parsed.topic && typeof parsed.topic === "object"
      ? (parsed.topic as Partial<MindMapTopic>)
      : (parsed as Partial<MindMapTopic>);

  if (!candidate.nodes || typeof candidate.nodes !== "object") {
    throw new Error("缺少 nodes 节点树字段，无法导入。");
  }

  const rawNodes = candidate.nodes as Record<string, Partial<MindNode>>;
  const nodeIds = Object.keys(rawNodes);
  if (nodeIds.length === 0) {
    throw new Error("节点树为空，无法导入。");
  }

  const now = Date.now();
  const normalizedNodes: Record<string, MindNode> = {};

  for (const id of nodeIds) {
    const raw = rawNodes[id];
    if (!raw || typeof raw !== "object") continue;
    normalizedNodes[id] = {
      id: typeof raw.id === "string" ? raw.id : id,
      parentId: typeof raw.parentId === "string" ? raw.parentId : null,
      childrenIds: Array.isArray(raw.childrenIds)
        ? raw.childrenIds.filter((c): c is string => typeof c === "string")
        : [],
      title: typeof raw.title === "string" && raw.title.trim() ? raw.title : "未命名节点",
      summary: typeof raw.summary === "string" ? raw.summary : "",
      prompt: typeof raw.prompt === "string" ? raw.prompt : "",
      quoteAnchor:
        raw.quoteAnchor &&
        typeof raw.quoteAnchor === "object" &&
        typeof raw.quoteAnchor.text === "string"
          ? {
              text: raw.quoteAnchor.text,
              prefix:
                typeof raw.quoteAnchor.prefix === "string"
                  ? raw.quoteAnchor.prefix
                  : undefined,
              suffix:
                typeof raw.quoteAnchor.suffix === "string"
                  ? raw.quoteAnchor.suffix
                  : undefined,
              sourceNodeId:
                typeof raw.quoteAnchor.sourceNodeId === "string"
                  ? raw.quoteAnchor.sourceNodeId
                  : raw.parentId || "",
              action:
                raw.quoteAnchor.action === "deep_dive" ||
                raw.quoteAnchor.action === "explain" ||
                raw.quoteAnchor.action === "custom"
                  ? raw.quoteAnchor.action
                  : "custom",
            }
          : undefined,
      response: typeof raw.response === "string" ? raw.response : "",
      reasoning: typeof raw.reasoning === "string" ? raw.reasoning : undefined,
      model: normalizeModelId(raw.model),
      status:
        raw.status === "done" ||
        raw.status === "error" ||
        raw.status === "stopped"
          ? raw.status
          : "done",
      errorMessage:
        typeof raw.errorMessage === "string" ? raw.errorMessage : undefined,
      collapsed: Boolean(raw.collapsed),
      createdAt: typeof raw.createdAt === "number" ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : now,
    };
  }

  // Ensure childrenIds only point to existing nodes
  for (const node of Object.values(normalizedNodes)) {
    node.childrenIds = node.childrenIds.filter((cid) => Boolean(normalizedNodes[cid]));
    if (node.parentId && !normalizedNodes[node.parentId]) {
      node.parentId = null;
    }
  }

  const rootNodeId =
    candidate.rootNodeId && normalizedNodes[candidate.rootNodeId]
      ? candidate.rootNodeId
      : Object.values(normalizedNodes).find((n) => n.parentId === null)?.id ||
        Object.keys(normalizedNodes)[0];

  const desiredId =
    typeof candidate.id === "string" &&
    candidate.id.trim() &&
    !existingTopicIds.has(candidate.id)
      ? candidate.id
      : createId("topic");

  return {
    id: desiredId,
    title:
      typeof candidate.title === "string" && candidate.title.trim()
        ? candidate.title.trim()
        : normalizedNodes[rootNodeId]?.title || "导入的主题",
    rootNodeId,
    nodes: normalizedNodes,
    selectedNodeId:
      candidate.selectedNodeId && normalizedNodes[candidate.selectedNodeId]
        ? candidate.selectedNodeId
        : rootNodeId,
    layoutDirection: candidate.layoutDirection === "TB" ? "TB" : "LR",
    defaultModel: normalizeModelId(candidate.defaultModel),
    createdAt: typeof candidate.createdAt === "number" ? candidate.createdAt : now,
    updatedAt: now,
  };
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return cleaned || "ai-mapping-topic";
}
