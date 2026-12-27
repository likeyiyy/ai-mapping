"use client";

import React, { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  GitFork,
  Loader2,
  PauseCircle,
  Quote,
} from "lucide-react";
import { getModelShortName } from "@/lib/deepseek";
import type { LayoutDirection, MindNode } from "@/lib/types";

export interface MindFlowNodeData extends Record<string, unknown> {
  node: MindNode;
  isRoot: boolean;
  isSelected: boolean;
  isOnActivePath: boolean;
  isSearchMatch: boolean;
  descendantCount: number;
  direction: LayoutDirection;
  onToggleCollapse: (nodeId: string) => void;
}

export type MindFlowNode = Node<MindFlowNodeData, "mindNode">;

function MindMapNodeComponent({ data }: NodeProps<MindFlowNode>) {
  const {
    node,
    isRoot,
    isSelected,
    isOnActivePath,
    isSearchMatch,
    descendantCount,
    direction,
    onToggleCollapse,
  } = data;

  const targetPos = direction === "LR" ? Position.Left : Position.Top;
  const sourcePos = direction === "LR" ? Position.Right : Position.Bottom;
  const hasChildren = node.childrenIds.length > 0;
  const summaryDisplay =
    node.summary ||
    (node.status === "streaming"
      ? "正在深度思考与生成内容..."
      : node.status === "error"
      ? node.errorMessage || "生成失败，点击右侧抽屉可重试"
      : node.prompt);

  return (
    <div
      data-testid={`mind-node-${node.id}`}
      data-node-status={node.status}
      className={[
        "relative w-[296px] rounded-2xl border bg-white px-4 py-3 text-left transition-[border-color,box-shadow,opacity] duration-150",
        isSelected
          ? "border-indigo-500 ring-2 ring-indigo-500/20 shadow-[0_8px_24px_-8px_rgba(79,70,229,0.22)]"
          : isOnActivePath
          ? "border-indigo-300 shadow-[0_4px_14px_-6px_rgba(79,70,229,0.14)]"
          : "border-slate-200/95 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.06)] hover:border-slate-300",
        !isOnActivePath && !isSelected ? "opacity-85 hover:opacity-100" : "opacity-100",
        isSearchMatch ? "ring-2 ring-amber-400/70" : "",
      ].join(" ")}
    >
      <Handle type="target" position={targetPos} isConnectable={false} />
      <Handle type="source" position={sourcePos} isConnectable={false} />

      {/* Top Accent Indicator for Root / Selected */}
      {isSelected ? (
        <span className="pointer-events-none absolute inset-y-3 left-0 w-[3px] rounded-r-full bg-indigo-600" />
      ) : isRoot ? (
        <span className="pointer-events-none absolute inset-y-3 left-0 w-[3px] rounded-r-full bg-indigo-400/70" />
      ) : null}

      {/* Quote Anchor Micro Badge */}
      {node.quoteAnchor?.text ? (
        <div className="mb-1.5 inline-flex max-w-full items-center gap-1 rounded-md border border-amber-200/80 bg-amber-50/85 px-2 py-0.5 text-[11px] text-amber-800">
          <Quote className="h-3 w-3 shrink-0 text-amber-600" />
          <span className="truncate">{node.quoteAnchor.text}</span>
        </div>
      ) : null}

      {/* Title Row */}
      <div className="flex items-start justify-between gap-2">
        <h3 className="line-clamp-2 text-[14px] font-semibold leading-snug text-slate-900">
          {node.title}
        </h3>
        {node.status === "streaming" ? (
          <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-indigo-600" />
        ) : node.status === "error" ? (
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
        ) : node.status === "stopped" ? (
          <PauseCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
        ) : null}
      </div>

      {/* Summary */}
      <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-[1.55] text-slate-500">
        {summaryDisplay}
      </p>

      {/* Footer Meta Row */}
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
        <div className="flex items-center gap-1.5">
          {isRoot ? (
            <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">
              根主题
            </span>
          ) : null}
          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
            {getModelShortName(node.model)}
          </span>
        </div>

        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse(node.id);
            }}
            data-testid={`collapse-toggle-${node.id}`}
            className={[
              "nodrag nopan inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors",
              node.collapsed
                ? "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100",
            ].join(" ")}
            aria-label={node.collapsed ? "展开子分支" : "折叠子分支"}
          >
            <GitFork className="h-3 w-3" />
            <span>
              {node.collapsed
                ? `+${descendantCount}`
                : `${node.childrenIds.length}`}
            </span>
            {node.collapsed ? (
              <ChevronRight className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export const MindMapNode = memo(MindMapNodeComponent);
