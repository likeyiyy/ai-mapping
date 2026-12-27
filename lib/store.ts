"use client";

import { create } from "zustand";
import {
  buildChatMessages,
  getDescendantIds,
  makeFallbackSummary,
  makeFallbackTitle,
} from "./context-builder";
import { DEEPSEEK_MODELS, DEFAULT_MODEL_ID } from "./deepseek";
import { createId } from "./export-import";
import {
  loadAllTopics,
  loadCustomApiKey,
  loadDrawerWidth,
  removeTopic,
  saveCustomApiKey,
  saveDrawerWidth,
  saveTopic,
} from "./storage";
import type {
  BranchMode,
  ChatStreamEvent,
  DeepSeekModelId,
  LayoutDirection,
  MindMapTopic,
  MindNode,
  ModelInfo,
  QuoteAnchor,
} from "./types";

// Keep non-serializable AbortControllers outside Zustand state
const activeControllers = new Map<string, AbortController>();

export type DrawerViewMode = "node" | "thread";

interface BranchInput {
  topicId: string;
  targetNodeId: string;
  mode: BranchMode;
  prompt: string;
  model?: DeepSeekModelId;
  quoteAnchor?: QuoteAnchor;
}

interface MindMapStore {
  topics: Record<string, MindMapTopic>;
  hydrated: boolean;
  hydrating: boolean;

  models: ModelInfo[];
  hasServerKey: boolean;
  modelsLoaded: boolean;
  customApiKey: string;

  sidebarOpen: boolean;
  drawerOpen: boolean;
  drawerWidth: number;
  drawerViewMode: DrawerViewMode;
  settingsOpen: boolean;

  pendingFocusNodeId: string | null;
  focusTriggerSeq: number;

  // Lifecycle
  hydrate: () => Promise<void>;
  fetchModels: () => Promise<void>;
  setCustomApiKey: (key: string) => void;

  // UI controls
  setSidebarOpen: (open: boolean) => void;
  setDrawerOpen: (open: boolean) => void;
  setDrawerWidth: (width: number) => void;
  setDrawerViewMode: (mode: DrawerViewMode) => void;
  setSettingsOpen: (open: boolean) => void;
  requestFocusNode: (nodeId: string) => void;
  clearPendingFocus: () => void;

  // Topic & Node actions
  createTopicAndStart: (prompt: string, model?: DeepSeekModelId) => Promise<string>;
  branchFromNode: (input: BranchInput) => Promise<string | null>;
  streamNodeResponse: (topicId: string, nodeId: string) => Promise<void>;
  stopStreaming: (nodeId: string) => void;
  retryNode: (topicId: string, nodeId: string) => Promise<void>;

  selectNode: (
    topicId: string,
    nodeId: string,
    opts?: { focusCanvas?: boolean; openDrawer?: boolean }
  ) => void;
  toggleCollapse: (topicId: string, nodeId: string) => void;
  setLayoutDirection: (topicId: string, direction: LayoutDirection) => void;
  setTopicDefaultModel: (topicId: string, model: DeepSeekModelId) => void;
  renameTopic: (topicId: string, title: string) => void;
  deleteTopic: (topicId: string) => Promise<void>;
  deleteNode: (topicId: string, nodeId: string) => void;
  importTopic: (topic: MindMapTopic) => Promise<string>;
}

function persistTopicSnapshot(topic: MindMapTopic | undefined) {
  if (!topic) return;
  void saveTopic(topic);
}

export const useMindMapStore = create<MindMapStore>((set, get) => ({
  topics: {},
  hydrated: false,
  hydrating: false,

  models: DEEPSEEK_MODELS,
  hasServerKey: true,
  modelsLoaded: false,
  customApiKey: "",

  sidebarOpen: true,
  drawerOpen: true,
  drawerWidth: 520,
  drawerViewMode: "node",
  settingsOpen: false,

  pendingFocusNodeId: null,
  focusTriggerSeq: 0,

  hydrate: async () => {
    if (get().hydrated || get().hydrating) return;
    set({ hydrating: true });
    try {
      const [topics, customApiKey, drawerWidth] = await Promise.all([
        loadAllTopics(),
        Promise.resolve(loadCustomApiKey()),
        Promise.resolve(loadDrawerWidth()),
      ]);
      // Recover any stale "streaming" nodes from a previous interrupted tab
      const cleaned: Record<string, MindMapTopic> = {};
      for (const [id, topic] of Object.entries(topics)) {
        let modified = false;
        const nodes: Record<string, MindNode> = {};
        for (const [nid, node] of Object.entries(topic.nodes)) {
          if (node.status === "streaming") {
            modified = true;
            nodes[nid] = {
              ...node,
              status: node.response.trim() ? "done" : "stopped",
            };
          } else {
            nodes[nid] = node;
          }
        }
        cleaned[id] = modified ? { ...topic, nodes } : topic;
        if (modified) {
          void saveTopic(cleaned[id]);
        }
      }
      set({
        topics: cleaned,
        customApiKey,
        drawerWidth,
        hydrated: true,
        hydrating: false,
      });
    } catch {
      set({ hydrated: true, hydrating: false });
    }
  },

  fetchModels: async () => {
    if (get().modelsLoaded) return;
    try {
      const res = await fetch("/api/models", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        models?: ModelInfo[];
        hasServerKey?: boolean;
      };
      set({
        models:
          Array.isArray(data.models) && data.models.length > 0
            ? data.models
            : DEEPSEEK_MODELS,
        hasServerKey: Boolean(data.hasServerKey),
        modelsLoaded: true,
      });
    } catch {
      set({ modelsLoaded: true });
    }
  },

  setCustomApiKey: (key: string) => {
    const trimmed = key.trim();
    saveCustomApiKey(trimmed);
    set({ customApiKey: trimmed });
  },

  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setDrawerOpen: (open) => set({ drawerOpen: open }),
  setDrawerWidth: (width) => {
    const clamped = Math.max(380, Math.min(760, Math.round(width)));
    saveDrawerWidth(clamped);
    set({ drawerWidth: clamped });
  },
  setDrawerViewMode: (mode) => set({ drawerViewMode: mode }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),

  requestFocusNode: (nodeId) =>
    set((state) => ({
      pendingFocusNodeId: nodeId,
      focusTriggerSeq: state.focusTriggerSeq + 1,
    })),

  clearPendingFocus: () => set({ pendingFocusNodeId: null }),

  createTopicAndStart: async (prompt, model = DEFAULT_MODEL_ID) => {
    const cleanPrompt = prompt.trim();
    const now = Date.now();
    const topicId = createId("topic");
    const rootNodeId = createId("node");
    const initialTitle = makeFallbackTitle(cleanPrompt);

    const rootNode: MindNode = {
      id: rootNodeId,
      parentId: null,
      childrenIds: [],
      title: initialTitle,
      summary: "",
      prompt: cleanPrompt,
      response: "",
      reasoning: "",
      model,
      status: "streaming",
      collapsed: false,
      createdAt: now,
      updatedAt: now,
    };

    const topic: MindMapTopic = {
      id: topicId,
      title: initialTitle,
      rootNodeId,
      nodes: { [rootNodeId]: rootNode },
      selectedNodeId: rootNodeId,
      layoutDirection: "LR",
      defaultModel: model,
      createdAt: now,
      updatedAt: now,
    };

    set((state) => ({
      topics: { ...state.topics, [topicId]: topic },
      drawerOpen: true,
      drawerViewMode: "node",
      pendingFocusNodeId: rootNodeId,
      focusTriggerSeq: state.focusTriggerSeq + 1,
    }));

    await saveTopic(topic);
    void get().streamNodeResponse(topicId, rootNodeId);
    return topicId;
  },

  branchFromNode: async ({
    topicId,
    targetNodeId,
    mode,
    prompt,
    model,
    quoteAnchor,
  }) => {
    const topic = get().topics[topicId];
    if (!topic) return null;
    const targetNode = topic.nodes[targetNodeId];
    if (!targetNode) return null;

    // Sibling mode attaches under targetNode.parentId; fallback to child if target is root
    const effectiveParentId =
      mode === "sibling" && targetNode.parentId ? targetNode.parentId : targetNodeId;
    const parentNode = topic.nodes[effectiveParentId];
    if (!parentNode) return null;

    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) return null;

    const now = Date.now();
    const newNodeId = createId("node");
    const chosenModel = model || topic.defaultModel || DEFAULT_MODEL_ID;
    const initialTitle = makeFallbackTitle(cleanPrompt, quoteAnchor?.text);

    const newNode: MindNode = {
      id: newNodeId,
      parentId: effectiveParentId,
      childrenIds: [],
      title: initialTitle,
      summary: "",
      prompt: cleanPrompt,
      quoteAnchor: mode === "child" ? quoteAnchor : undefined,
      response: "",
      reasoning: "",
      model: chosenModel,
      status: "streaming",
      collapsed: false,
      createdAt: now,
      updatedAt: now,
    };

    const updatedParent: MindNode = {
      ...parentNode,
      collapsed: false, // Auto-expand parent when adding a child branch
      childrenIds: [...parentNode.childrenIds, newNodeId],
      updatedAt: now,
    };

    const updatedTopic: MindMapTopic = {
      ...topic,
      nodes: {
        ...topic.nodes,
        [effectiveParentId]: updatedParent,
        [newNodeId]: newNode,
      },
      selectedNodeId: newNodeId,
      defaultModel: chosenModel,
      updatedAt: now,
    };

    set((state) => ({
      topics: { ...state.topics, [topicId]: updatedTopic },
      drawerOpen: true,
      pendingFocusNodeId: newNodeId,
      focusTriggerSeq: state.focusTriggerSeq + 1,
    }));

    persistTopicSnapshot(updatedTopic);
    void get().streamNodeResponse(topicId, newNodeId);
    return newNodeId;
  },

  streamNodeResponse: async (topicId, nodeId) => {
    const existingController = activeControllers.get(nodeId);
    if (existingController) {
      existingController.abort();
      activeControllers.delete(nodeId);
    }

    const topic = get().topics[topicId];
    const node = topic?.nodes[nodeId];
    if (!topic || !node) return;

    const controller = new AbortController();
    activeControllers.set(nodeId, controller);

    const messages = buildChatMessages(topic.nodes, nodeId);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const customKey = get().customApiKey.trim();
    if (customKey) {
      headers["x-deepseek-api-key"] = customKey;
    }

    let accReasoning = "";
    let accContent = "";
    let lastFlush = 0;

    const flushProgress = (force = false) => {
      const now = Date.now();
      if (!force && now - lastFlush < 40) return;
      lastFlush = now;

      set((state) => {
        const curTopic = state.topics[topicId];
        const curNode = curTopic?.nodes[nodeId];
        if (!curTopic || !curNode) return state;

        const nextNode: MindNode = {
          ...curNode,
          reasoning: accReasoning,
          response: accContent,
          updatedAt: now,
        };
        return {
          topics: {
            ...state.topics,
            [topicId]: {
              ...curTopic,
              nodes: { ...curTopic.nodes, [nodeId]: nextNode },
              updatedAt: now,
            },
          },
        };
      });
    };

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: node.model,
          messages,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        let errorMessage = `请求失败 (HTTP ${res.status})`;
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) errorMessage = errJson.error;
        } catch {
          // ignore
        }
        throw new Error(errorMessage);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          let event: ChatStreamEvent;
          try {
            event = JSON.parse(trimmed) as ChatStreamEvent;
          } catch {
            continue;
          }

          if (event.type === "reasoning" && event.text) {
            accReasoning += event.text;
            flushProgress(false);
          } else if (event.type === "content" && event.text) {
            accContent += event.text;
            flushProgress(false);
          } else if (event.type === "error") {
            throw new Error(event.message || "模型生成异常");
          }
        }
      }

      // Finalize completed node
      const doneAt = Date.now();
      const quickSummary = makeFallbackSummary(
        node.prompt,
        accContent,
        node.quoteAnchor?.text
      );

      set((state) => {
        const curTopic = state.topics[topicId];
        const curNode = curTopic?.nodes[nodeId];
        if (!curTopic || !curNode) return state;

        const completedNode: MindNode = {
          ...curNode,
          reasoning: accReasoning,
          response: accContent,
          summary: curNode.summary || quickSummary,
          status: "done",
          errorMessage: undefined,
          updatedAt: doneAt,
        };

        const updatedTopic: MindMapTopic = {
          ...curTopic,
          nodes: { ...curTopic.nodes, [nodeId]: completedNode },
          updatedAt: doneAt,
        };
        persistTopicSnapshot(updatedTopic);

        return {
          topics: { ...state.topics, [topicId]: updatedTopic },
        };
      });

      // Fire non-blocking summarize request
      if (accContent.trim().length > 0) {
        void (async () => {
          try {
            const sumHeaders: Record<string, string> = {
              "Content-Type": "application/json",
            };
            if (customKey) {
              sumHeaders["x-deepseek-api-key"] = customKey;
            }
            const sumRes = await fetch("/api/summarize", {
              method: "POST",
              headers: sumHeaders,
              body: JSON.stringify({
                prompt: node.prompt,
                response: accContent,
                quoteText: node.quoteAnchor?.text,
              }),
            });
            if (!sumRes.ok) return;
            const sumData = (await sumRes.json()) as {
              title?: string;
              summary?: string;
            };
            if (!sumData.title && !sumData.summary) return;

            set((state) => {
              const curTopic = state.topics[topicId];
              const curNode = curTopic?.nodes[nodeId];
              if (!curTopic || !curNode) return state;

              const nextTitle = sumData.title?.trim() || curNode.title;
              const nextSummary = sumData.summary?.trim() || curNode.summary;
              const isRoot = curTopic.rootNodeId === nodeId;
              const shouldUpdateTopicTitle =
                isRoot && curTopic.title === curNode.title;

              const updatedTopic: MindMapTopic = {
                ...curTopic,
                title: shouldUpdateTopicTitle ? nextTitle : curTopic.title,
                nodes: {
                  ...curTopic.nodes,
                  [nodeId]: {
                    ...curNode,
                    title: nextTitle,
                    summary: nextSummary,
                    updatedAt: Date.now(),
                  },
                },
                updatedAt: Date.now(),
              };
              persistTopicSnapshot(updatedTopic);

              return {
                topics: { ...state.topics, [topicId]: updatedTopic },
              };
            });
          } catch {
            // Silent degradation: fallback title/summary already applied
          }
        })();
      }
    } catch (err) {
      const isAbort =
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === "AbortError");
      const now = Date.now();
      const message = err instanceof Error ? err.message : "生成失败，请重试";

      set((state) => {
        const curTopic = state.topics[topicId];
        const curNode = curTopic?.nodes[nodeId];
        if (!curTopic || !curNode) return state;

        const updatedNode: MindNode = {
          ...curNode,
          reasoning: accReasoning || curNode.reasoning,
          response: accContent || curNode.response,
          summary:
            accContent.trim().length > 0
              ? makeFallbackSummary(curNode.prompt, accContent, curNode.quoteAnchor?.text)
              : curNode.summary,
          status: isAbort ? "stopped" : "error",
          errorMessage: isAbort ? undefined : message,
          updatedAt: now,
        };

        const updatedTopic: MindMapTopic = {
          ...curTopic,
          nodes: { ...curTopic.nodes, [nodeId]: updatedNode },
          updatedAt: now,
        };
        persistTopicSnapshot(updatedTopic);

        return {
          topics: { ...state.topics, [topicId]: updatedTopic },
        };
      });
    } finally {
      if (activeControllers.get(nodeId) === controller) {
        activeControllers.delete(nodeId);
      }
    }
  },

  stopStreaming: (nodeId) => {
    const controller = activeControllers.get(nodeId);
    if (controller) {
      controller.abort();
      activeControllers.delete(nodeId);
    }
  },

  retryNode: async (topicId, nodeId) => {
    const topic = get().topics[topicId];
    const node = topic?.nodes[nodeId];
    if (!topic || !node) return;

    const now = Date.now();
    const resetNode: MindNode = {
      ...node,
      response: "",
      reasoning: "",
      status: "streaming",
      errorMessage: undefined,
      updatedAt: now,
    };

    const updatedTopic: MindMapTopic = {
      ...topic,
      nodes: { ...topic.nodes, [nodeId]: resetNode },
      updatedAt: now,
    };

    set((state) => ({
      topics: { ...state.topics, [topicId]: updatedTopic },
    }));
    persistTopicSnapshot(updatedTopic);

    await get().streamNodeResponse(topicId, nodeId);
  },

  selectNode: (topicId, nodeId, opts = {}) => {
    const { focusCanvas = false, openDrawer = true } = opts;
    set((state) => {
      const topic = state.topics[topicId];
      if (!topic || !topic.nodes[nodeId]) return state;

      // Auto-expand any collapsed ancestors so the selected node is visible
      const nodes = { ...topic.nodes };
      let cursor = nodes[nodeId].parentId;
      let expanded = false;
      while (cursor && nodes[cursor]) {
        if (nodes[cursor].collapsed) {
          nodes[cursor] = { ...nodes[cursor], collapsed: false };
          expanded = true;
        }
        cursor = nodes[cursor].parentId;
      }

      const updatedTopic: MindMapTopic = {
        ...topic,
        nodes: expanded ? nodes : topic.nodes,
        selectedNodeId: nodeId,
      };
      persistTopicSnapshot(updatedTopic);

      return {
        topics: { ...state.topics, [topicId]: updatedTopic },
        drawerOpen: openDrawer ? true : state.drawerOpen,
        pendingFocusNodeId: focusCanvas ? nodeId : state.pendingFocusNodeId,
        focusTriggerSeq: focusCanvas
          ? state.focusTriggerSeq + 1
          : state.focusTriggerSeq,
      };
    });
  },

  toggleCollapse: (topicId, nodeId) => {
    set((state) => {
      const topic = state.topics[topicId];
      const node = topic?.nodes[nodeId];
      if (!topic || !node || node.childrenIds.length === 0) return state;

      const nextCollapsed = !node.collapsed;
      const updatedNode: MindNode = {
        ...node,
        collapsed: nextCollapsed,
        updatedAt: Date.now(),
      };

      // If currently selected node becomes hidden under the collapsed node, select the collapsed node
      let nextSelected = topic.selectedNodeId;
      if (nextCollapsed && topic.selectedNodeId && topic.selectedNodeId !== nodeId) {
        const descendants = new Set(getDescendantIds(topic.nodes, nodeId));
        if (descendants.has(topic.selectedNodeId)) {
          nextSelected = nodeId;
        }
      }

      const updatedTopic: MindMapTopic = {
        ...topic,
        selectedNodeId: nextSelected,
        nodes: { ...topic.nodes, [nodeId]: updatedNode },
        updatedAt: Date.now(),
      };
      persistTopicSnapshot(updatedTopic);

      return {
        topics: { ...state.topics, [topicId]: updatedTopic },
      };
    });
  },

  setLayoutDirection: (topicId, direction) => {
    set((state) => {
      const topic = state.topics[topicId];
      if (!topic || topic.layoutDirection === direction) return state;
      const updatedTopic: MindMapTopic = {
        ...topic,
        layoutDirection: direction,
        updatedAt: Date.now(),
      };
      persistTopicSnapshot(updatedTopic);
      return {
        topics: { ...state.topics, [topicId]: updatedTopic },
      };
    });
  },

  setTopicDefaultModel: (topicId, model) => {
    set((state) => {
      const topic = state.topics[topicId];
      if (!topic || topic.defaultModel === model) return state;
      const updatedTopic: MindMapTopic = {
        ...topic,
        defaultModel: model,
        updatedAt: Date.now(),
      };
      persistTopicSnapshot(updatedTopic);
      return {
        topics: { ...state.topics, [topicId]: updatedTopic },
      };
    });
  },

  renameTopic: (topicId, title) => {
    const clean = title.trim();
    if (!clean) return;
    set((state) => {
      const topic = state.topics[topicId];
      if (!topic) return state;
      const updatedTopic: MindMapTopic = {
        ...topic,
        title: clean,
        updatedAt: Date.now(),
      };
      persistTopicSnapshot(updatedTopic);
      return {
        topics: { ...state.topics, [topicId]: updatedTopic },
      };
    });
  },

  deleteTopic: async (topicId) => {
    const topic = get().topics[topicId];
    if (topic) {
      for (const nid of Object.keys(topic.nodes)) {
        const ctrl = activeControllers.get(nid);
        if (ctrl) {
          ctrl.abort();
          activeControllers.delete(nid);
        }
      }
    }
    set((state) => {
      const next = { ...state.topics };
      delete next[topicId];
      return { topics: next };
    });
    await removeTopic(topicId);
  },

  deleteNode: (topicId, nodeId) => {
    const topic = get().topics[topicId];
    if (!topic) return;
    const node = topic.nodes[nodeId];
    if (!node || !node.parentId) return; // Cannot delete root node directly

    const toDelete = getDescendantIds(topic.nodes, nodeId);
    for (const id of toDelete) {
      const ctrl = activeControllers.get(id);
      if (ctrl) {
        ctrl.abort();
        activeControllers.delete(id);
      }
    }

    const deleteSet = new Set(toDelete);
    const nextNodes: Record<string, MindNode> = {};
    for (const [id, n] of Object.entries(topic.nodes)) {
      if (deleteSet.has(id)) continue;
      if (id === node.parentId) {
        nextNodes[id] = {
          ...n,
          childrenIds: n.childrenIds.filter((cid) => cid !== nodeId),
          updatedAt: Date.now(),
        };
      } else {
        nextNodes[id] = n;
      }
    }

    const nextSelected =
      topic.selectedNodeId && deleteSet.has(topic.selectedNodeId)
        ? node.parentId
        : topic.selectedNodeId;

    const updatedTopic: MindMapTopic = {
      ...topic,
      nodes: nextNodes,
      selectedNodeId: nextSelected,
      updatedAt: Date.now(),
    };

    set((state) => ({
      topics: { ...state.topics, [topicId]: updatedTopic },
    }));
    persistTopicSnapshot(updatedTopic);
  },

  importTopic: async (topic) => {
    set((state) => ({
      topics: { ...state.topics, [topic.id]: topic },
    }));
    await saveTopic(topic);
    return topic.id;
  },
}));
