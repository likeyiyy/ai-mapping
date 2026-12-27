"use client";

import React, { memo } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from "@xyflow/react";
import { Quote } from "lucide-react";

export interface MindFlowEdgeData extends Record<string, unknown> {
  isOnActivePath: boolean;
  quoteText?: string;
}

export type MindFlowEdge = Edge<MindFlowEdgeData, "mindEdge">;

function MindMapEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<MindFlowEdge>) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const isOnActivePath = Boolean(data?.isOnActivePath);
  const quoteText = data?.quoteText?.trim();
  const displayQuote =
    quoteText && quoteText.length > 18
      ? `${quoteText.slice(0, 17)}…`
      : quoteText;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: isOnActivePath ? "#4f46e5" : "#cbd5e1",
          strokeWidth: isOnActivePath ? 2.2 : 1.5,
          transition: "stroke 160ms ease, stroke-width 160ms ease",
        }}
      />
      {quoteText ? (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: "all",
            }}
            className="nodrag nopan group"
          >
            <div
              data-testid={`edge-quote-label-${id}`}
              className={[
                "inline-flex max-w-[168px] items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium shadow-sm transition-colors",
                isOnActivePath
                  ? "border-amber-300 bg-amber-50 text-amber-900"
                  : "border-slate-200 bg-white/95 text-slate-600 hover:border-amber-300 hover:bg-amber-50/90 hover:text-amber-900",
              ].join(" ")}
            >
              <Quote className="h-2.5 w-2.5 shrink-0 text-amber-600" />
              <span className="truncate">{displayQuote}</span>
            </div>
            {/* Hover popover showing full quote text */}
            {quoteText.length > 18 ? (
              <div className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 hidden w-64 -translate-x-1/2 rounded-lg border border-slate-200 bg-slate-900 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-white shadow-lg group-hover:block">
                {quoteText}
              </div>
            ) : null}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

export const MindMapEdge = memo(MindMapEdgeComponent);
