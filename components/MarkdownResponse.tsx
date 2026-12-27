"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import {
  BookOpen,
  Check,
  Copy,
  GitFork,
  MessageSquarePlus,
  Sparkles,
} from "lucide-react";
import {
  createQuoteHighlightPlugin,
  type HighlightAnchorInput,
} from "@/lib/highlight-plugin";
import type { MindNode, QuoteAction } from "@/lib/types";

export interface TextSelectionPayload {
  text: string;
  prefix?: string;
  suffix?: string;
  sourceNodeId: string;
}

interface MarkdownResponseProps {
  nodeId: string;
  content: string;
  childBranches: MindNode[];
  onSelectBranch: (branchId: string) => void;
  onQuoteAction: (action: QuoteAction, payload: TextSelectionPayload) => void;
}

interface FloatingToolbarState {
  nodeId: string;
  text: string;
  prefix?: string;
  suffix?: string;
  left: number;
  top: number;
  placement: "above" | "below";
}

interface BranchPickerState {
  nodeId: string;
  branchIds: string[];
  left: number;
  top: number;
}

function CodeBlockPre({
  children,
  ...props
}: React.HTMLAttributes<HTMLPreElement>) {
  const preRef = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  const language = useMemo(() => {
    const child = React.Children.toArray(children)[0];
    if (React.isValidElement<{ className?: string }>(child)) {
      const cls = child.props.className || "";
      const match = cls.match(/language-([a-zA-Z0-9_-]+)/);
      if (match) return match[1];
    }
    return "code";
  }, [children]);

  const handleCopy = async () => {
    const text = preRef.current?.innerText || "";
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard may be restricted in non-HTTPS context
    }
  };

  return (
    <div className="group/code relative my-3.5 overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50/90">
      <div className="flex items-center justify-between border-b border-slate-200/75 bg-slate-100/70 px-3 py-1.5 text-[11px] font-medium text-slate-500">
        <span className="font-mono uppercase tracking-wide">{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-slate-500 transition-colors hover:bg-white hover:text-slate-800"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-600" />
              <span className="text-emerald-700">已复制</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>复制</span>
            </>
          )}
        </button>
      </div>
      <pre
        ref={preRef}
        {...props}
        className="m-0 overflow-x-auto bg-transparent p-3.5 font-mono text-[12.5px] leading-relaxed text-slate-800"
      >
        {children}
      </pre>
    </div>
  );
}

export function MarkdownResponse({
  nodeId,
  content,
  childBranches,
  onSelectBranch,
  onQuoteAction,
}: MarkdownResponseProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  const [toolbarState, setToolbarState] = useState<FloatingToolbarState | null>(null);
  const [branchPickerState, setBranchPickerState] = useState<BranchPickerState | null>(null);

  const toolbar = toolbarState?.nodeId === nodeId ? toolbarState : null;
  const branchPicker = branchPickerState?.nodeId === nodeId ? branchPickerState : null;

  const branchById = useMemo(() => {
    const map: Record<string, MindNode> = {};
    for (const child of childBranches) {
      map[child.id] = child;
    }
    return map;
  }, [childBranches]);

  const highlightAnchors: HighlightAnchorInput[] = useMemo(() => {
    return childBranches
      .filter((child) => child.quoteAnchor && child.quoteAnchor.text.trim().length > 0)
      .map((child) => ({
        branchId: child.id,
        branchTitle: child.title,
        text: child.quoteAnchor!.text,
        prefix: child.quoteAnchor!.prefix,
        suffix: child.quoteAnchor!.suffix,
        action: child.quoteAnchor!.action,
      }));
  }, [childBranches]);

  const rehypePlugins = useMemo(() => {
    if (highlightAnchors.length === 0) {
      return [rehypeHighlight];
    }
    // Run declarative HAST highlight BEFORE rehypeHighlight so inline formatting works cleanly
    return [createQuoteHighlightPlugin(highlightAnchors), rehypeHighlight];
  }, [highlightAnchors]);

  const dismissToolbar = useCallback(() => {
    setToolbarState(null);
  }, []);

  // Dismiss toolbar or branch picker on outside click / scroll / escape
  useEffect(() => {
    if (!toolbar && !branchPicker) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (toolbar && toolbarRef.current && !toolbarRef.current.contains(target)) {
        // Let selection logic in mouseup re-evaluate if inside container
        if (!containerRef.current?.contains(target)) {
          setToolbarState(null);
        }
      }
      if (branchPicker && pickerRef.current && !pickerRef.current.contains(target)) {
        setBranchPickerState(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setToolbarState(null);
        setBranchPickerState(null);
      }
    };

    const handleScroll = () => {
      setToolbarState(null);
      setBranchPickerState(null);
    };

    document.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [toolbar, branchPicker]);

  const inspectSelection = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      setToolbarState(null);
      return;
    }

    const range = selection.getRangeAt(0);
    if (
      !container.contains(range.startContainer) ||
      !container.contains(range.endContainer)
    ) {
      setToolbarState(null);
      return;
    }

    const selectedText = selection.toString().replace(/\s+/g, " ").trim();
    if (selectedText.length < 1) {
      setToolbarState(null);
      return;
    }

    // Read-only context extraction via cloned ranges (zero DOM mutation)
    let prefix = "";
    let suffix = "";
    try {
      const beforeRange = document.createRange();
      beforeRange.selectNodeContents(container);
      beforeRange.setEnd(range.startContainer, range.startOffset);
      prefix = beforeRange.toString().replace(/\s+/g, " ").slice(-32);

      const afterRange = document.createRange();
      afterRange.selectNodeContents(container);
      afterRange.setStart(range.endContainer, range.endOffset);
      suffix = afterRange.toString().replace(/\s+/g, " ").slice(0, 32);
    } catch {
      // Fallback without prefix/suffix
    }

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setToolbarState(null);
      return;
    }

    const toolbarWidth = 320;
    const toolbarHeight = 40;
    const margin = 12;

    const centerX = rect.left + rect.width / 2;
    const clampedLeft = Math.max(
      margin + toolbarWidth / 2,
      Math.min(window.innerWidth - margin - toolbarWidth / 2, centerX)
    );

    const canPlaceAbove = rect.top >= toolbarHeight + 18;
    const top = canPlaceAbove ? rect.top - 10 : rect.bottom + 10;

    setToolbarState({
      nodeId,
      text: selectedText,
      prefix: prefix || undefined,
      suffix: suffix || undefined,
      left: clampedLeft,
      top,
      placement: canPlaceAbove ? "above" : "below",
    });
  }, [nodeId]);

  const handleToolbarAction = (action: QuoteAction) => {
    if (!toolbar) return;
    const payload: TextSelectionPayload = {
      text: toolbar.text,
      prefix: toolbar.prefix,
      suffix: toolbar.suffix,
      sourceNodeId: nodeId,
    };
    window.getSelection()?.removeAllRanges();
    dismissToolbar();
    onQuoteAction(action, payload);
  };

  const components: Components = useMemo(() => {
    return {
      pre: ({ children, ...props }) => <CodeBlockPre {...props}>{children}</CodeBlockPre>,
      a: ({ href, children, ...props }) => (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-indigo-600 hover:text-indigo-700"
          {...props}
        >
          {children}
        </a>
      ),
      mark: (rawProps) => {
        const props = rawProps as React.HTMLAttributes<HTMLElement> & {
          "data-branch-ids"?: string;
          "data-quote-end"?: string;
          "data-quote-text"?: string;
        };
        const idsRaw = props["data-branch-ids"];
        const isEnd = props["data-quote-end"] === "true";

        if (!idsRaw) {
          return <mark {...props}>{props.children}</mark>;
        }

        const branchIds = idsRaw.split(",").filter(Boolean);

        const handleMarkClick = (e: React.MouseEvent<HTMLElement>) => {
          // Do not trigger jump if user is dragging a text selection
          const sel = window.getSelection();
          if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
            return;
          }
          e.stopPropagation();

          if (branchIds.length === 1) {
            onSelectBranch(branchIds[0]);
            return;
          }

          const rect = e.currentTarget.getBoundingClientRect();
          const left = Math.max(
            120,
            Math.min(window.innerWidth - 140, rect.left + rect.width / 2)
          );
          const top = Math.max(72, rect.top - 8);
          setBranchPickerState({ nodeId, branchIds, left, top });
        };

        return (
          <mark
            data-testid="quote-highlight-mark"
            data-branch-ids={idsRaw}
            onClick={handleMarkClick}
            className="quote-branch-mark"
          >
            {props.children}
            {isEnd ? (
              <span
                aria-hidden="true"
                className="ml-0.5 inline-flex translate-y-[-1px] items-center gap-0.5 rounded bg-amber-200/90 px-1 py-0 text-[10px] font-semibold leading-[15px] text-amber-900 select-none"
              >
                <GitFork className="h-2.5 w-2.5" />
                {branchIds.length > 1 ? <span>{branchIds.length}</span> : null}
              </span>
            ) : null}
          </mark>
        );
      },
    };
  }, [nodeId, onSelectBranch]);

  return (
    <>
      <div
        ref={containerRef}
        data-testid={`markdown-response-${nodeId}`}
        onMouseUp={() => {
          // Defer one microtask so browser finishes finalizing Selection
          setTimeout(inspectSelection, 0);
        }}
        onKeyUp={() => {
          setTimeout(inspectSelection, 0);
        }}
        className="mind-prose select-text break-words"
      >
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={rehypePlugins}
          components={components}
        >
          {content}
        </ReactMarkdown>
      </div>

      {/* Floating Highlight-to-Branch Toolbar */}
      {toolbar && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={toolbarRef}
              data-testid="selection-toolbar"
              style={{
                position: "fixed",
                left: toolbar.left,
                top: toolbar.top,
                transform:
                  toolbar.placement === "above"
                    ? "translate(-50%, -100%)"
                    : "translate(-50%, 0%)",
              }}
              className="z-50 flex items-center gap-1 whitespace-nowrap rounded-xl border border-slate-700/80 bg-slate-900 px-1.5 py-1.5 text-white shadow-xl"
            >
              <button
                type="button"
                data-testid="selection-action-deep-dive"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleToolbarAction("deep_dive")}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-indigo-600"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                <span>继续深挖</span>
              </button>
              <span className="h-3.5 w-px shrink-0 bg-slate-700" />
              <button
                type="button"
                data-testid="selection-action-explain"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleToolbarAction("explain")}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-slate-700"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span>举例解释</span>
              </button>
              <span className="h-3.5 w-px shrink-0 bg-slate-700" />
              <button
                type="button"
                data-testid="selection-action-custom"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleToolbarAction("custom")}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-slate-700"
              >
                <MessageSquarePlus className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                <span>提问分叉</span>
              </button>
            </div>,
            document.body
          )
        : null}

      {/* Multi-branch Picker Popover when multiple branches share the same quote */}
      {branchPicker && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={pickerRef}
              data-testid="multi-branch-picker"
              style={{
                position: "fixed",
                left: branchPicker.left,
                top: branchPicker.top,
                transform: "translate(-50%, -100%)",
              }}
              className="z-50 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
            >
              <div className="px-2 py-1 text-[11px] font-medium text-slate-400">
                从此划词派生的分支 ({branchPicker.branchIds.length})
              </div>
              <div className="space-y-0.5">
                {branchPicker.branchIds.map((id) => {
                  const branch = branchById[id];
                  if (!branch) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setBranchPickerState(null);
                        onSelectBranch(id);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-slate-700 transition-colors hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      <GitFork className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                      <span className="truncate font-medium">{branch.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
