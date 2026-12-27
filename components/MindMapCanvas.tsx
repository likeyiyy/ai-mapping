"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeChange,
  type NodeTypes,
  type EdgeTypes,
} from "@xyflow/react";
import {
  ArrowDownUp,
  ArrowLeftRight,
  Crosshair,
  Download,
  FileJson,
  FileText,
  LayoutGrid,
  Map as MapIcon,
  Maximize2,
  PanelLeftOpen,
  PanelRightOpen,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { countDescendants, getPathToNode } from "@/lib/context-builder";
import {
  exportTopicToJson,
  exportTopicToMarkdown,
  sanitizeFilename,
  triggerFileDownload,
} from "@/lib/export-import";
import { computeMindMapLayout, MIND_NODE_WIDTH } from "@/lib/layout";
import { useMindMapStore } from "@/lib/store";
import type { MindMapTopic } from "@/lib/types";
import { MindMapEdge, type MindFlowEdge } from "./MindMapEdge";
import { MindMapNode, type MindFlowNode, type MindFlowNodeData } from "./MindMapNode";

const nodeTypes: NodeTypes = {
  mindNode: MindMapNode,
};

const edgeTypes: EdgeTypes = {
  mindEdge: MindMapEdge,
};

interface CanvasInnerProps {
  topic: MindMapTopic;
}

function MindMapCanvasInner({ topic }: CanvasInnerProps) {
  const reactFlow = useReactFlow<MindFlowNode, MindFlowEdge>();

  const sidebarOpen = useMindMapStore((s) => s.sidebarOpen);
  const setSidebarOpen = useMindMapStore((s) => s.setSidebarOpen);
  const drawerOpen = useMindMapStore((s) => s.drawerOpen);
  const setDrawerOpen = useMindMapStore((s) => s.setDrawerOpen);
  const selectNode = useMindMapStore((s) => s.selectNode);
  const toggleCollapse = useMindMapStore((s) => s.toggleCollapse);
  const setLayoutDirection = useMindMapStore((s) => s.setLayoutDirection);
  const pendingFocusNodeId = useMindMapStore((s) => s.pendingFocusNodeId);
  const focusTriggerSeq = useMindMapStore((s) => s.focusTriggerSeq);
  const clearPendingFocus = useMindMapStore((s) => s.clearPendingFocus);

  const [measuredHeights, setMeasuredHeights] = useState<Record<string, number>>({});
  const [showMiniMap, setShowMiniMap] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const hasInitialFitRef = useRef<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [exportMenuOpen]);

  const activePathIds = useMemo(() => {
    const path = getPathToNode(topic.nodes, topic.selectedNodeId);
    return new Set(path.map((n) => n.id));
  }, [topic.nodes, topic.selectedNodeId]);

  const searchMatches = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return [];
    return Object.values(topic.nodes).filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.prompt.toLowerCase().includes(q) ||
        n.response.toLowerCase().includes(q) ||
        (n.quoteAnchor?.text.toLowerCase().includes(q) ?? false)
    );
  }, [topic.nodes, searchText]);

  const searchMatchSet = useMemo(
    () => new Set(searchMatches.map((n) => n.id)),
    [searchMatches]
  );

  const layout = useMemo(
    () =>
      computeMindMapLayout(
        topic.nodes,
        topic.rootNodeId,
        topic.layoutDirection,
        measuredHeights
      ),
    [topic.nodes, topic.rootNodeId, topic.layoutDirection, measuredHeights]
  );

  const handleToggleCollapse = useCallback(
    (nodeId: string) => {
      toggleCollapse(topic.id, nodeId);
    },
    [toggleCollapse, topic.id]
  );

  const flowNodes: MindFlowNode[] = useMemo(() => {
    return layout.visibleIds.map((id) => {
      const node = topic.nodes[id];
      const pos = layout.positions[id] || {
        x: 0,
        y: 0,
        width: MIND_NODE_WIDTH,
        height: 120,
      };
      return {
        id,
        type: "mindNode",
        position: { x: pos.x, y: pos.y },
        selected: topic.selectedNodeId === id,
        draggable: false,
        data: {
          node,
          isRoot: topic.rootNodeId === id,
          isSelected: topic.selectedNodeId === id,
          isOnActivePath: activePathIds.has(id),
          isSearchMatch: searchMatchSet.has(id),
          descendantCount: countDescendants(topic.nodes, id),
          direction: topic.layoutDirection,
          onToggleCollapse: handleToggleCollapse,
        },
      };
    });
  }, [
    layout,
    topic.nodes,
    topic.selectedNodeId,
    topic.rootNodeId,
    topic.layoutDirection,
    activePathIds,
    searchMatchSet,
    handleToggleCollapse,
  ]);

  const flowEdges: MindFlowEdge[] = useMemo(() => {
    return layout.edges.map(({ source, target }) => {
      const targetNode = topic.nodes[target];
      const onPath = activePathIds.has(source) && activePathIds.has(target);
      return {
        id: `${source}__${target}`,
        source,
        target,
        type: "mindEdge",
        animated: targetNode?.status === "streaming",
        zIndex: onPath ? 10 : 1,
        data: {
          isOnActivePath: onPath,
          quoteText: targetNode?.quoteAnchor?.text,
        },
      };
    });
  }, [layout.edges, topic.nodes, activePathIds]);

  const handleNodesChange = useCallback((changes: NodeChange<MindFlowNode>[]) => {
    const updates: Record<string, number> = {};
    let hasUpdate = false;
    for (const change of changes) {
      if (change.type === "dimensions" && change.dimensions?.height) {
        const h = Math.ceil(change.dimensions.height);
        if (h > 40) {
          updates[change.id] = h;
          hasUpdate = true;
        }
      }
    }
    if (hasUpdate) {
      setMeasuredHeights((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [id, h] of Object.entries(updates)) {
          if (Math.abs((prev[id] ?? 0) - h) >= 4) {
            next[id] = h;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  }, []);

  // Initial fitView when switching topics
  useEffect(() => {
    if (hasInitialFitRef.current === topic.id) return;
    if (flowNodes.length === 0) return;
    hasInitialFitRef.current = topic.id;
    const timer = setTimeout(() => {
      reactFlow.fitView({ padding: 0.24, maxZoom: 1.05, duration: 280 });
    }, 60);
    return () => clearTimeout(timer);
  }, [topic.id, flowNodes.length, reactFlow]);

  // Center on explicitly focused node (e.g. breadcrumb, quote mark jump, new branch)
  useEffect(() => {
    if (!pendingFocusNodeId) return;
    const pos = layout.positions[pendingFocusNodeId];
    if (!pos) return;

    const timer = setTimeout(() => {
      const currentZoom = reactFlow.getZoom();
      const targetZoom = Math.min(1.05, Math.max(0.85, currentZoom || 0.95));
      reactFlow.setCenter(pos.x + pos.width / 2, pos.y + pos.height / 2, {
        zoom: targetZoom,
        duration: 320,
      });
      clearPendingFocus();
    }, 50);

    return () => clearTimeout(timer);
  }, [pendingFocusNodeId, focusTriggerSeq, layout.positions, reactFlow, clearPendingFocus]);

  const handleFocusSelected = () => {
    const id = topic.selectedNodeId || topic.rootNodeId;
    if (!id) return;
    const pos = layout.positions[id];
    if (!pos) return;
    reactFlow.setCenter(pos.x + pos.width / 2, pos.y + pos.height / 2, {
      zoom: 0.95,
      duration: 280,
    });
  };

  const handleAutoRelayout = () => {
    setMeasuredHeights({});
    setTimeout(() => {
      reactFlow.fitView({ padding: 0.22, maxZoom: 1.05, duration: 280 });
    }, 60);
  };

  const handleToggleLayoutDirection = () => {
    const nextDir = topic.layoutDirection === "LR" ? "TB" : "LR";
    setLayoutDirection(topic.id, nextDir);
    setTimeout(() => {
      reactFlow.fitView({ padding: 0.22, maxZoom: 1.05, duration: 300 });
    }, 70);
  };

  const handleExportJson = () => {
    const json = exportTopicToJson(topic);
    triggerFileDownload(
      json,
      `${sanitizeFilename(topic.title)}.json`,
      "application/json;charset=utf-8"
    );
    setExportMenuOpen(false);
  };

  const handleExportMarkdown = () => {
    const md = exportTopicToMarkdown(topic);
    triggerFileDownload(
      md,
      `${sanitizeFilename(topic.title)}.md`,
      "text/markdown;charset=utf-8"
    );
    setExportMenuOpen(false);
  };

  const totalNodes = Object.keys(topic.nodes).length;

  return (
    <div className="relative h-full w-full flex-1 bg-canvas">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={handleNodesChange}
        onNodeClick={(_event, node) => {
          selectNode(topic.id, node.id, { openDrawer: true });
        }}
        minZoom={0.2}
        maxZoom={1.8}
        fitViewOptions={{ padding: 0.24, maxZoom: 1.05 }}
        nodesConnectable={false}
        nodesDraggable={false}
        elementsSelectable
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.2}
          color="#d5d5cf"
        />

        {/* Top-Left Header Bar */}
        <Panel position="top-left" className="!m-3.5 flex items-center gap-2">
          {!sidebarOpen ? (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 text-slate-600 shadow-sm backdrop-blur-sm transition-colors hover:bg-slate-50 hover:text-slate-900"
              aria-label="展开侧边栏"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          ) : null}

          <div className="flex h-9 items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white/95 px-3 shadow-sm backdrop-blur-sm">
            <h1 className="max-w-[260px] truncate text-[13.5px] font-semibold text-slate-900">
              {topic.title}
            </h1>
            <span className="h-3.5 w-px bg-slate-200" />
            <span className="text-xs tabular-nums text-slate-500">
              {totalNodes} 节点
            </span>
          </div>
        </Panel>

        {/* Top-Right Utilities: Search, Export, Drawer Toggle */}
        <Panel position="top-right" className="!m-3.5 flex items-center gap-2">
          {/* Node Search */}
          <div className="relative">
            {searchOpen ? (
              <div className="flex h-9 items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-2.5 shadow-sm">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="搜索导图节点..."
                  autoFocus
                  className="w-40 bg-transparent text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSearchText("");
                    setSearchOpen(false);
                  }}
                  className="rounded p-0.5 text-slate-400 hover:text-slate-600"
                  aria-label="关闭节点搜索"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 px-3 text-[13px] font-medium text-slate-600 shadow-sm backdrop-blur-sm transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                <Search className="h-3.5 w-3.5" />
                <span>查找节点</span>
              </button>
            )}

            {searchOpen && searchText.trim() ? (
              <div className="absolute right-0 top-11 z-40 max-h-72 w-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                {searchMatches.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-slate-400">
                    无匹配节点
                  </div>
                ) : (
                  searchMatches.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => {
                        selectNode(topic.id, node.id, {
                          focusCanvas: true,
                          openDrawer: true,
                        });
                        setSearchOpen(false);
                      }}
                      className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-indigo-50/70"
                    >
                      <span className="truncate text-[13px] font-medium text-slate-900">
                        {node.title}
                      </span>
                      <span className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                        {node.summary || node.prompt}
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </div>

          {/* Export Dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              data-testid="export-menu-button"
              className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 px-3 text-[13px] font-medium text-slate-600 shadow-sm backdrop-blur-sm transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <Download className="h-3.5 w-3.5" />
              <span>导出</span>
            </button>
            {exportMenuOpen ? (
              <div className="absolute right-0 top-11 z-40 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                <button
                  type="button"
                  onClick={handleExportJson}
                  data-testid="export-json-button"
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-slate-700 transition-colors hover:bg-slate-100"
                >
                  <FileJson className="h-4 w-4 text-indigo-600" />
                  <div>
                    <div className="font-medium">导出 JSON</div>
                    <div className="text-[11px] text-slate-400">
                      完整节点树，支持再导入
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  data-testid="export-md-button"
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-slate-700 transition-colors hover:bg-slate-100"
                >
                  <FileText className="h-4 w-4 text-emerald-600" />
                  <div>
                    <div className="font-medium">导出 Markdown</div>
                    <div className="text-[11px] text-slate-400">
                      层级思维大纲文档
                    </div>
                  </div>
                </button>
              </div>
            ) : null}
          </div>

          {/* Open Drawer Button when closed */}
          {!drawerOpen ? (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 text-[13px] font-medium text-indigo-700 shadow-sm transition-colors hover:bg-indigo-100"
            >
              <PanelRightOpen className="h-4 w-4" />
              <span>展开详情</span>
            </button>
          ) : null}
        </Panel>

        {/* Bottom-Left Canvas Toolbar */}
        <Panel position="bottom-left" className="!m-3.5">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 p-1 shadow-sm backdrop-blur-sm">
            <button
              type="button"
              onClick={() => reactFlow.zoomOut({ duration: 180 })}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              aria-label="缩小画布"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => reactFlow.zoomIn({ duration: 180 })}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              aria-label="放大画布"
            >
              <ZoomIn className="h-4 w-4" />
            </button>

            <span className="mx-0.5 h-4 w-px bg-slate-200" />

            <button
              type="button"
              onClick={() =>
                reactFlow.fitView({ padding: 0.22, maxZoom: 1.05, duration: 280 })
              }
              className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              aria-label="居中全图"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>全图</span>
            </button>

            <button
              type="button"
              onClick={handleFocusSelected}
              className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              aria-label="定位当前节点"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>定位</span>
            </button>

            <button
              type="button"
              onClick={handleAutoRelayout}
              className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              aria-label="一键重排"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>重排</span>
            </button>

            <span className="mx-0.5 h-4 w-px bg-slate-200" />

            <button
              type="button"
              onClick={handleToggleLayoutDirection}
              data-testid="layout-direction-toggle"
              className="flex h-8 items-center gap-1.5 rounded-lg bg-slate-100/80 px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-indigo-50 hover:text-indigo-700"
              aria-label="切换思维导图方向"
            >
              {topic.layoutDirection === "LR" ? (
                <>
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>横向导图</span>
                </>
              ) : (
                <>
                  <ArrowDownUp className="h-3.5 w-3.5" />
                  <span>纵向树</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowMiniMap((v) => !v)}
              className={[
                "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
                showMiniMap
                  ? "bg-indigo-50 text-indigo-600"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-800",
              ].join(" ")}
              aria-label={showMiniMap ? "隐藏小地图" : "显示小地图"}
            >
              <MapIcon className="h-4 w-4" />
            </button>
          </div>
        </Panel>

        {showMiniMap ? (
          <MiniMap
            position="bottom-right"
            pannable
            zoomable
            nodeColor={(n) => {
              const d = n.data as MindFlowNodeData | undefined;
              if (d?.isSelected) return "#4f46e5";
              if (d?.isOnActivePath) return "#818cf8";
              return "#cbd5e1";
            }}
            maskColor="rgba(241, 245, 249, 0.7)"
            style={{ width: 164, height: 108, margin: 14 }}
          />
        ) : null}
      </ReactFlow>
    </div>
  );
}

export function MindMapCanvas({ topic }: { topic: MindMapTopic }) {
  return (
    <ReactFlowProvider>
      <MindMapCanvasInner topic={topic} />
    </ReactFlowProvider>
  );
}
