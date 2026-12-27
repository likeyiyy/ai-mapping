export type DeepSeekModelId = "deepseek-flash" | "deepseek-v4-pro";

export type LayoutDirection = "LR" | "TB";

export type BranchMode = "child" | "sibling";

export type QuoteAction = "deep_dive" | "explain" | "custom";

export interface QuoteAnchor {
  text: string;
  prefix?: string;
  suffix?: string;
  sourceNodeId: string;
  action: QuoteAction;
}

export type NodeStatus = "streaming" | "done" | "error" | "stopped";

export interface MindNode {
  id: string;
  parentId: string | null;
  childrenIds: string[];
  title: string;
  summary: string;
  prompt: string;
  quoteAnchor?: QuoteAnchor;
  response: string;
  reasoning?: string;
  model: DeepSeekModelId;
  status: NodeStatus;
  errorMessage?: string;
  collapsed?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface MindMapTopic {
  id: string;
  title: string;
  rootNodeId: string | null;
  nodes: Record<string, MindNode>;
  selectedNodeId: string | null;
  layoutDirection: LayoutDirection;
  defaultModel: DeepSeekModelId;
  createdAt: number;
  updatedAt: number;
}

export interface ModelInfo {
  id: DeepSeekModelId;
  name: string;
  shortName: string;
  description: string;
  recommended?: boolean;
}

export interface ChatStreamEvent {
  type: "reasoning" | "content" | "done" | "error";
  text?: string;
  message?: string;
}

export interface ExportEnvelope {
  version: 2;
  exportedAt: string;
  topic: MindMapTopic;
}
