"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  ChevronRight,
  CornerDownRight,
  GitBranch,
  GitFork,
  Loader2,
  PanelRightClose,
  Quote,
  RotateCcw,
  Send,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  buildPromptForQuoteAction,
  getActionLabel,
  getPathToNode,
} from "@/lib/context-builder";
import { getModelShortName } from "@/lib/deepseek";
import { useMindMapStore } from "@/lib/store";
import type {
  BranchMode,
  DeepSeekModelId,
  MindMapTopic,
  MindNode,
  QuoteAction,
  QuoteAnchor,
} from "@/lib/types";
import {
  MarkdownResponse,
  type TextSelectionPayload,
} from "./MarkdownResponse";
import { ReasoningBlock } from "./ReasoningBlock";

interface NodeDrawerProps {
  topic: MindMapTopic;
}

export function NodeDrawer({ topic }: NodeDrawerProps) {
  const drawerOpen = useMindMapStore((s) => s.drawerOpen);
  const setDrawerOpen = useMindMapStore((s) => s.setDrawerOpen);
  const drawerWidth = useMindMapStore((s) => s.drawerWidth);
  const setDrawerWidth = useMindMapStore((s) => s.setDrawerWidth);
  const drawerViewMode = useMindMapStore((s) => s.drawerViewMode);
  const setDrawerViewMode = useMindMapStore((s) => s.setDrawerViewMode);
  const models = useMindMapStore((s) => s.models);

  const selectNode = useMindMapStore((s) => s.selectNode);
  const branchFromNode = useMindMapStore((s) => s.branchFromNode);
  const stopStreaming = useMindMapStore((s) => s.stopStreaming);
  const retryNode = useMindMapStore((s) => s.retryNode);
  const deleteNode = useMindMapStore((s) => s.deleteNode);
  const setTopicDefaultModel = useMindMapStore((s) => s.setTopicDefaultModel);

  const [input, setInput] = useState("");
  const [branchMode, setBranchMode] = useState<BranchMode>("child");
  const [quoteDraft, setQuoteDraft] = useState<{
    targetNodeId: string;
    anchor: QuoteAnchor;
  } | null>(null);
  const [confirmDeleteNodeId, setConfirmDeleteNodeId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);

  const selectedModel = topic.defaultModel;

  const selectedNode: MindNode | null =
    (topic.selectedNodeId && topic.nodes[topic.selectedNodeId]) ||
    (topic.rootNodeId && topic.nodes[topic.rootNodeId]) ||
    null;

  const activeQuoteDraft =
    quoteDraft && selectedNode && quoteDraft.targetNodeId === selectedNode.id
      ? quoteDraft
      : null;
  const confirmDeleteNode =
    Boolean(selectedNode) && confirmDeleteNodeId === selectedNode?.id;

  const path = useMemo(
    () => getPathToNode(topic.nodes, selectedNode?.id ?? null),
    [topic.nodes, selectedNode?.id]
  );

  const childBranches = useMemo(() => {
    if (!selectedNode) return [];
    return selectedNode.childrenIds
      .map((cid) => topic.nodes[cid])
      .filter((n): n is MindNode => Boolean(n));
  }, [selectedNode, topic.nodes]);

  const parentNode =
    selectedNode?.parentId ? topic.nodes[selectedNode.parentId] : null;

  // Auto-resize textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(160, Math.max(44, el.scrollHeight))}px`;
  }, [input]);

  // Left-edge drag resize
  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = drawerWidth;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = startX - moveEvent.clientX;
      setDrawerWidth(startWidth + delta);
    };

    const onMouseUp = () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  if (!drawerOpen || !selectedNode) return null;

  const isRoot = selectedNode.parentId === null;
  const isStreaming = selectedNode.status === "streaming";

  const handleQuoteAction = (
    action: QuoteAction,
    payload: TextSelectionPayload
  ) => {
    const anchor: QuoteAnchor = {
      text: payload.text,
      prefix: payload.prefix,
      suffix: payload.suffix,
      sourceNodeId: payload.sourceNodeId,
      action,
    };

    if (action === "custom") {
      setQuoteDraft({ targetNodeId: payload.sourceNodeId, anchor });
      setBranchMode("child");
      setTimeout(() => {
        textareaRef.current?.focus();
      }, 20);
      return;
    }

    const prompt = buildPromptForQuoteAction(action, payload.text);
    void branchFromNode({
      topicId: topic.id,
      targetNodeId: payload.sourceNodeId,
      mode: "child",
      prompt,
      model: selectedModel,
      quoteAnchor: anchor,
    });
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = input.trim();
    if (!text) return;

    const effectiveTargetId = activeQuoteDraft
      ? activeQuoteDraft.targetNodeId
      : selectedNode.id;
    const effectiveMode: BranchMode = activeQuoteDraft
      ? "child"
      : isRoot
      ? "child"
      : branchMode;
    const anchor = activeQuoteDraft?.anchor;

    setInput("");
    setQuoteDraft(null);

    await branchFromNode({
      topicId: topic.id,
      targetNodeId: effectiveTargetId,
      mode: effectiveMode,
      prompt: text,
      model: selectedModel,
      quoteAnchor: anchor,
    });
  };

  const handleSelectBranch = (branchId: string) => {
    selectNode(topic.id, branchId, { focusCanvas: true, openDrawer: true });
    setDrawerViewMode("node");
  };

  const handleModelChange = (model: DeepSeekModelId) => {
    setTopicDefaultModel(topic.id, model);
  };

  return (
    <aside
      data-testid="node-drawer"
      style={{ width: `${drawerWidth}px` }}
      className="relative flex h-full shrink-0 flex-col border-l border-slate-200/90 bg-white shadow-[-6px_0_24px_-16px_rgba(15,23,42,0.12)]"
    >
      {/* Left Drag Resize Handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="调整抽屉宽度"
        data-testid="drawer-resize-handle"
        onMouseDown={handleResizeStart}
        className="group absolute inset-y-0 -left-1.5 z-30 flex w-3 cursor-col-resize items-center justify-center"
      >
        <div className="h-full w-[2px] bg-transparent transition-colors group-hover:bg-indigo-400/70" />
      </div>

      {/* Header: Breadcrumb + View Mode + Close */}
      <div className="shrink-0 border-b border-slate-100 bg-white px-5 pb-3 pt-3.5">
        {/* Breadcrumb Row */}
        <div className="flex items-center justify-between gap-2">
          <nav
            aria-label="节点路径导航"
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-xs text-slate-500"
          >
            {path.map((item, idx) => {
              const isCurrent = item.id === selectedNode.id;
              return (
                <React.Fragment key={item.id}>
                  {idx > 0 ? (
                    <ChevronRight className="h-3 w-3 shrink-0 text-slate-300" />
                  ) : null}
                  <button
                    type="button"
                    onClick={() =>
                      selectNode(topic.id, item.id, {
                        focusCanvas: true,
                        openDrawer: true,
                      })
                    }
                    className={[
                      "max-w-[132px] shrink-0 truncate rounded-md px-1.5 py-0.5 transition-colors",
                      isCurrent
                        ? "bg-indigo-50 font-medium text-indigo-700"
                        : "hover:bg-slate-100 hover:text-slate-800",
                    ].join(" ")}
                  >
                    {item.title}
                  </button>
                </React.Fragment>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1">
            {!isRoot ? (
              confirmDeleteNode ? (
                <div className="flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      deleteNode(topic.id, selectedNode.id);
                      setConfirmDeleteNodeId(null);
                    }}
                    className="font-medium text-rose-700 hover:underline"
                  >
                    确认删子树
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteNodeId(null)}
                    className="text-slate-400 hover:text-slate-700"
                    aria-label="取消删除"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteNodeId(selectedNode.id)}
                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-rose-600"
                  aria-label="删除当前分支"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )
            ) : null}

            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              aria-label="收起详情抽屉"
            >
              <PanelRightClose className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* View Mode Switcher + Node Title */}
        <div className="mt-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[16px] font-semibold text-slate-900">
              {selectedNode.title}
            </h2>
          </div>

          <div className="inline-flex shrink-0 rounded-lg bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setDrawerViewMode("node")}
              data-testid="drawer-tab-node"
              className={[
                "rounded-md px-2.5 py-1 font-medium transition-colors",
                drawerViewMode === "node"
                  ? "bg-white text-indigo-700 shadow-sm"
                  : "text-slate-500 hover:text-slate-800",
              ].join(" ")}
            >
              当前节点
            </button>
            <button
              type="button"
              onClick={() => setDrawerViewMode("thread")}
              data-testid="drawer-tab-thread"
              className={[
                "rounded-md px-2.5 py-1 font-medium transition-colors",
                drawerViewMode === "thread"
                  ? "bg-white text-indigo-700 shadow-sm"
                  : "text-slate-500 hover:text-slate-800",
              ].join(" ")}
            >
              主线对话 ({path.length})
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Content Body */}
      <div
        ref={scrollBodyRef}
        className="flex-1 overflow-y-auto px-5 py-4"
      >
        {drawerViewMode === "node" ? (
          <div>
            {/* Quote Origin Card */}
            {selectedNode.quoteAnchor ? (
              <div
                data-testid="quote-origin-card"
                className="mb-4 rounded-xl border border-amber-200/80 bg-amber-50/65 p-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 font-medium text-amber-800">
                    <Quote className="h-3.5 w-3.5 text-amber-600" />
                    <span>
                      源自父节点划词 ·{" "}
                      {getActionLabel(selectedNode.quoteAnchor.action)}
                    </span>
                  </div>
                  {parentNode ? (
                    <button
                      type="button"
                      onClick={() =>
                        selectNode(topic.id, parentNode.id, {
                          focusCanvas: true,
                          openDrawer: true,
                        })
                      }
                      className="inline-flex items-center gap-0.5 text-xs font-medium text-amber-700 transition-colors hover:text-amber-900"
                    >
                      <span>回到「{parentNode.title}」</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
                <p className="mt-1.5 border-l-2 border-amber-400/70 pl-2.5 text-[13px] leading-relaxed text-amber-950/90">
                  {selectedNode.quoteAnchor.text}
                </p>
              </div>
            ) : null}

            {/* User Prompt */}
            <div className="mb-4 rounded-xl bg-slate-50 px-4 py-3">
              <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>提问</span>
                <span className="rounded bg-white px-1.5 py-0.5 text-slate-500">
                  {getModelShortName(selectedNode.model)}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-slate-800">
                {selectedNode.prompt}
              </p>
            </div>

            {/* DeepSeek Reasoning */}
            <ReasoningBlock
              nodeId={selectedNode.id}
              reasoning={selectedNode.reasoning}
              isStreaming={isStreaming}
              hasContent={selectedNode.response.trim().length > 0}
            />

            {/* AI Response Body */}
            <div className="relative">
              {selectedNode.response.trim().length > 0 ? (
                <>
                  <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span>AI 回复</span>
                    <span className="text-slate-400">
                      划选正文任意文字即可继续深挖或提问分叉
                    </span>
                  </div>
                  <MarkdownResponse
                    nodeId={selectedNode.id}
                    content={selectedNode.response}
                    childBranches={childBranches}
                    onSelectBranch={handleSelectBranch}
                    onQuoteAction={handleQuoteAction}
                  />
                </>
              ) : isStreaming ? (
                <div className="flex items-center gap-2.5 py-6 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  <span>
                    {selectedNode.reasoning
                      ? "思考完成，正在组织回复..."
                      : "正在连接 DeepSeek 生成内容..."}
                  </span>
                </div>
              ) : null}

              {/* Streaming Cursor */}
              {isStreaming && selectedNode.response.trim().length > 0 ? (
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-indigo-600">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>生成中...</span>
                </div>
              ) : null}

              {/* Error State */}
              {selectedNode.status === "error" ? (
                <div className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-800">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                    <div>
                      <div className="font-medium">生成出现异常</div>
                      <div className="mt-0.5 text-xs text-rose-700/90">
                        {selectedNode.errorMessage || "请检查 API Key 或网络连接后重试。"}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void retryNode(topic.id, selectedNode.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 shadow-sm ring-1 ring-rose-200 hover:bg-rose-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>重试</span>
                  </button>
                </div>
              ) : null}

              {/* Stopped State */}
              {selectedNode.status === "stopped" ? (
                <div className="mt-4 flex items-center justify-between rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-800">
                  <span>已手动停止生成</span>
                  <button
                    type="button"
                    onClick={() => void retryNode(topic.id, selectedNode.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-medium text-amber-800 ring-1 ring-amber-200 hover:bg-amber-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>重新生成</span>
                  </button>
                </div>
              ) : null}
            </div>

            {/* Derived Child Branches Quick Strip */}
            {childBranches.length > 0 ? (
              <div
                data-testid="derived-branches-list"
                className="mt-6 border-t border-slate-100 pt-4"
              >
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <GitFork className="h-3.5 w-3.5 text-indigo-500" />
                  <span>衍生分支 ({childBranches.length})</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {childBranches.map((child) => (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => handleSelectBranch(child.id)}
                      className="group inline-flex max-w-full items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 py-1.5 text-left text-xs transition-colors hover:border-indigo-300 hover:bg-indigo-50/70"
                    >
                      {child.quoteAnchor ? (
                        <Quote className="h-3 w-3 shrink-0 text-amber-600" />
                      ) : (
                        <CornerDownRight className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-indigo-500" />
                      )}
                      <span className="truncate font-medium text-slate-700 group-hover:text-indigo-800">
                        {child.title}
                      </span>
                      {child.quoteAnchor ? (
                        <span className="max-w-[110px] truncate rounded bg-amber-100/80 px-1.5 py-0.5 text-[10.5px] text-amber-800">
                          {child.quoteAnchor.text}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          /* Thread View: Root -> Current Node */
          <div className="space-y-5">
            {path.map((item, idx) => {
              const isCurrent = item.id === selectedNode.id;
              const itemChildren = item.childrenIds
                .map((cid) => topic.nodes[cid])
                .filter((n): n is MindNode => Boolean(n));

              return (
                <div
                  key={item.id}
                  className={[
                    "rounded-2xl border p-4 transition-colors",
                    isCurrent
                      ? "border-indigo-200 bg-indigo-50/20"
                      : "border-slate-200/80 bg-white",
                  ].join(" ")}
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        selectNode(topic.id, item.id, {
                          focusCanvas: true,
                          openDrawer: true,
                        })
                      }
                      className="flex min-w-0 items-center gap-2 text-left"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold tabular-nums text-slate-600">
                        {idx + 1}
                      </span>
                      <span className="truncate text-[13.5px] font-semibold text-slate-900 hover:text-indigo-700">
                        {item.title}
                      </span>
                    </button>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">
                      {getModelShortName(item.model)}
                    </span>
                  </div>

                  {item.quoteAnchor ? (
                    <div className="mb-2.5 flex items-center gap-1.5 rounded-lg bg-amber-50/80 px-2.5 py-1.5 text-xs text-amber-900">
                      <Quote className="h-3 w-3 shrink-0 text-amber-600" />
                      <span className="truncate">{item.quoteAnchor.text}</span>
                    </div>
                  ) : null}

                  <div className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-[13px] text-slate-700">
                    {item.prompt}
                  </div>

                  <ReasoningBlock
                    nodeId={item.id}
                    reasoning={item.reasoning}
                    isStreaming={item.status === "streaming"}
                    hasContent={item.response.trim().length > 0}
                  />

                  {item.response.trim().length > 0 ? (
                    <MarkdownResponse
                      nodeId={item.id}
                      content={item.response}
                      childBranches={itemChildren}
                      onSelectBranch={handleSelectBranch}
                      onQuoteAction={handleQuoteAction}
                    />
                  ) : item.status === "streaming" ? (
                    <div className="flex items-center gap-2 py-3 text-xs text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                      <span>生成中...</span>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Fixed Bottom Composer */}
      <form
        onSubmit={handleSubmit}
        className="shrink-0 border-t border-slate-200/80 bg-white px-4 pb-4 pt-3"
      >
        {/* Pending Custom Quote Draft Bar */}
        {activeQuoteDraft ? (
          <div
            data-testid="pending-quote-bar"
            className="mb-2.5 flex items-start justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-900"
          >
            <div className="flex min-w-0 items-start gap-1.5">
              <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <div className="min-w-0">
                <div className="font-medium text-amber-800">针对划词提问分叉</div>
                <div className="mt-0.5 line-clamp-2 text-amber-950/90">
                  {activeQuoteDraft.anchor.text}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setQuoteDraft(null)}
              className="shrink-0 rounded p-0.5 text-amber-600 hover:bg-amber-100 hover:text-amber-900"
              aria-label="取消划词引用"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {/* Mode + Model Bar */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11.5px]">
            <button
              type="button"
              onClick={() => setBranchMode("child")}
              data-testid="branch-mode-child"
              className={[
                "inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors",
                branchMode === "child" || isRoot || Boolean(activeQuoteDraft)
                  ? "bg-white text-indigo-700 shadow-sm"
                  : "text-slate-500 hover:text-slate-800",
              ].join(" ")}
            >
              <GitFork className="h-3 w-3" />
              <span>从此节点分叉</span>
            </button>
            <button
              type="button"
              disabled={isRoot || Boolean(activeQuoteDraft)}
              onClick={() => setBranchMode("sibling")}
              data-testid="branch-mode-sibling"
              className={[
                "inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors",
                branchMode === "sibling" && !isRoot && !activeQuoteDraft
                  ? "bg-white text-indigo-700 shadow-sm"
                  : isRoot || activeQuoteDraft
                  ? "cursor-not-allowed text-slate-300"
                  : "text-slate-500 hover:text-slate-800",
              ].join(" ")}
            >
              <GitBranch className="h-3 w-3" />
              <span>同级另起分支</span>
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11.5px]">
            {models.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleModelChange(m.id)}
                className={[
                  "rounded-md px-2 py-0.5 font-medium transition-colors",
                  selectedModel === m.id
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800",
                ].join(" ")}
              >
                {m.shortName}
              </button>
            ))}
          </div>
        </div>

        {/* Input Box */}
        <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-2 transition-colors focus-within:border-indigo-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-500/10">
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            data-testid="drawer-prompt-input"
            placeholder={
              activeQuoteDraft
                ? "输入针对上述划词片段的问题..."
                : branchMode === "sibling" && !isRoot
                ? `基于「${parentNode?.title || "父节点"}」另起一个同级探索分支...`
                : `围绕「${selectedNode.title}」继续追问并长出子分支...`
            }
            className="max-h-40 min-h-[42px] flex-1 resize-none bg-transparent px-2 py-1.5 text-[13.5px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />

          {isStreaming && !input.trim() ? (
            <button
              type="button"
              onClick={() => stopStreaming(selectedNode.id)}
              data-testid="drawer-stop-button"
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-medium text-white transition-colors hover:bg-rose-700"
            >
              <Square className="h-3 w-3 fill-current" />
              <span>停止</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              data-testid="drawer-send-button"
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
            >
              <Send className="h-3.5 w-3.5" />
              <span>发送</span>
            </button>
          )}
        </div>
      </form>
    </aside>
  );
}
