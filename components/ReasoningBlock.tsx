"use client";

import React, { useState } from "react";
import { Brain, ChevronDown, ChevronRight, Loader2 } from "lucide-react";

interface ReasoningBlockProps {
  nodeId: string;
  reasoning?: string;
  isStreaming: boolean;
  hasContent: boolean;
}

export function ReasoningBlock({
  nodeId,
  reasoning,
  isStreaming,
  hasContent,
}: ReasoningBlockProps) {
  const [manualToggle, setManualToggle] = useState<{
    nodeId: string;
    expanded: boolean;
  } | null>(null);

  if (!reasoning || reasoning.trim().length === 0) {
    return null;
  }

  const isThinkingNow = isStreaming && !hasContent;
  const expanded =
    manualToggle?.nodeId === nodeId ? manualToggle.expanded : isThinkingNow;

  return (
    <div
      data-testid="reasoning-block"
      className="mb-4 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/75"
    >
      <button
        type="button"
        onClick={() => setManualToggle({ nodeId, expanded: !expanded })}
        data-testid="reasoning-toggle"
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100/70"
      >
        <div className="flex items-center gap-2">
          {isThinkingNow ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
          ) : (
            <Brain className="h-3.5 w-3.5 text-slate-500" />
          )}
          <span className={isThinkingNow ? "text-indigo-700" : "text-slate-700"}>
            {isThinkingNow ? "DeepSeek 正在思考..." : "思考过程"}
          </span>
          <span className="tabular-nums text-[11px] text-slate-400">
            {reasoning.length} 字
          </span>
        </div>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        )}
      </button>

      {expanded ? (
        <div
          data-testid="reasoning-content"
          className="max-h-64 overflow-y-auto border-t border-slate-200/70 bg-white/60 px-3.5 py-3 text-[12.5px] leading-relaxed text-slate-500 whitespace-pre-wrap"
        >
          {reasoning}
        </div>
      ) : null}
    </div>
  );
}
