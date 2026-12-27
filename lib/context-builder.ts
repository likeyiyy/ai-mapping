import type { MindNode, QuoteAction, QuoteAnchor } from "./types";

export interface CleanChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export function getPathToNode(
  nodes: Record<string, MindNode>,
  nodeId: string | null
): MindNode[] {
  if (!nodeId || !nodes[nodeId]) return [];
  const path: MindNode[] = [];
  const visited = new Set<string>();
  let current: MindNode | undefined = nodes[nodeId];

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    path.push(current);
    current = current.parentId ? nodes[current.parentId] : undefined;
  }

  return path.reverse();
}

export function getActionLabel(action: QuoteAction): string {
  switch (action) {
    case "deep_dive":
      return "继续深挖";
    case "explain":
      return "举例解释";
    case "custom":
      return "提问分叉";
  }
}

export function buildPromptForQuoteAction(
  action: QuoteAction,
  quoteText: string,
  customQuestion?: string
): string {
  const cleanQuote = quoteText.trim();
  if (action === "deep_dive") {
    return `请围绕「${cleanQuote}」继续深入剖析：展开背后的核心原理、关键细节与延伸思考。`;
  }
  if (action === "explain") {
    return `请结合上文，用通俗清晰的语言和具体例子解释「${cleanQuote}」。`;
  }
  return (customQuestion || "").trim() || `请进一步说明「${cleanQuote}」。`;
}

function formatUserTurnContent(
  prompt: string,
  quoteAnchor?: QuoteAnchor
): string {
  if (!quoteAnchor || !quoteAnchor.text.trim()) {
    return prompt;
  }
  const quote = quoteAnchor.text.trim();
  if (quoteAnchor.action === "custom") {
    return `【针对上一轮回复中的划词片段】\n> ${quote}\n\n我的问题是：${prompt}\n\n请紧扣该划词片段展开回答，同时保持与前文主线的连贯性。`;
  }
  return `【针对上一轮回复中的划词片段】\n> ${quote}\n\n${prompt}`;
}

/**
 * 构建发送给 DeepSeek 的历史消息列表。
 * 严格只包含 { role, content }，绝不回传 reasoning_content。
 */
export function buildChatMessages(
  nodes: Record<string, MindNode>,
  targetNodeId: string
): CleanChatMessage[] {
  const path = getPathToNode(nodes, targetNodeId);
  const messages: CleanChatMessage[] = [];

  for (let i = 0; i < path.length; i++) {
    const node = path[i];
    const isTarget = i === path.length - 1;
    messages.push({
      role: "user",
      content: formatUserTurnContent(node.prompt, node.quoteAnchor),
    });

    // 目标节点本身尚未生成完成，只传其 user 提问；所有祖先节点传完整问答
    if (!isTarget && node.response.trim().length > 0) {
      messages.push({
        role: "assistant",
        content: node.response,
      });
    }
  }

  return messages;
}

export function makeFallbackTitle(prompt: string, quoteText?: string): string {
  const base = (quoteText?.trim() || prompt.trim())
    .replace(/\s+/g, " ")
    .replace(/^[「“"'【\[]+|[」”"'】\]]+$/g, "");
  if (!base) return "新节点";
  return base.length > 16 ? `${base.slice(0, 15)}…` : base;
}

export function makeFallbackSummary(
  prompt: string,
  response: string,
  quoteText?: string
): string {
  const cleaned = response
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*`_\[\]\(\)]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const source = cleaned || quoteText?.trim() || prompt.trim();
  if (!source) return "";
  return source.length > 60 ? `${source.slice(0, 58)}…` : source;
}

export function countDescendants(
  nodes: Record<string, MindNode>,
  nodeId: string
): number {
  const node = nodes[nodeId];
  if (!node) return 0;
  let total = 0;
  const stack = [...node.childrenIds];
  const visited = new Set<string>([nodeId]);
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (visited.has(id) || !nodes[id]) continue;
    visited.add(id);
    total += 1;
    for (const childId of nodes[id].childrenIds) {
      stack.push(childId);
    }
  }
  return total;
}

export function getDescendantIds(
  nodes: Record<string, MindNode>,
  nodeId: string
): string[] {
  const result: string[] = [];
  const stack = [nodeId];
  const visited = new Set<string>();
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (visited.has(id) || !nodes[id]) continue;
    visited.add(id);
    result.push(id);
    for (const childId of nodes[id].childrenIds) {
      stack.push(childId);
    }
  }
  return result;
}
