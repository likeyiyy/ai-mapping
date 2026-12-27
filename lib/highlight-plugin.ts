import type { QuoteAction } from "./types";

export interface HighlightAnchorInput {
  branchId: string;
  branchTitle: string;
  text: string;
  prefix?: string;
  suffix?: string;
  action: QuoteAction;
}

interface HastText {
  type: "text";
  value: string;
}

interface HastElement {
  type: "element";
  tagName: string;
  properties?: Record<string, unknown>;
  children: HastNode[];
}

interface HastRoot {
  type: "root";
  children: HastNode[];
}

type HastNode = HastText | HastElement | { type: string; children?: HastNode[] };

interface TextSegment {
  node: HastText;
  parent: HastElement | HastRoot;
  start: number;
  end: number;
}

interface MatchedRange {
  start: number;
  end: number;
  branchIds: string[];
  quoteText: string;
}

const SKIP_TAGS = new Set(["pre", "script", "style", "mark"]);
const BLOCK_TAGS = new Set([
  "p",
  "div",
  "li",
  "blockquote",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "tr",
  "td",
  "th",
]);

function normalizeWithMap(input: string): {
  norm: string;
  toOrigStart: number[];
  toOrigEnd: number[];
} {
  let norm = "";
  const toOrigStart: number[] = [];
  const toOrigEnd: number[] = [];
  let i = 0;

  while (i < input.length) {
    if (/\s/.test(input[i])) {
      const wsStart = i;
      while (i < input.length && /\s/.test(input[i])) {
        i++;
      }
      if (norm.length > 0) {
        norm += " ";
        toOrigStart.push(wsStart);
        toOrigEnd.push(i);
      }
    } else {
      norm += input[i];
      toOrigStart.push(i);
      toOrigEnd.push(i + 1);
      i++;
    }
  }

  return { norm, toOrigStart, toOrigEnd };
}

function normalizePhrase(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

function scoreContext(
  haystack: string,
  matchStart: number,
  matchEnd: number,
  prefix?: string,
  suffix?: string
): number {
  let score = 0;
  const normPrefix = prefix ? normalizePhrase(prefix) : "";
  const normSuffix = suffix ? normalizePhrase(suffix) : "";

  if (normPrefix) {
    const before = haystack.slice(Math.max(0, matchStart - normPrefix.length - 8), matchStart);
    if (before.endsWith(normPrefix)) {
      score += normPrefix.length * 3;
    } else {
      // Partial tail overlap
      const checkLen = Math.min(12, normPrefix.length);
      if (checkLen >= 2 && before.includes(normPrefix.slice(-checkLen))) {
        score += checkLen;
      }
    }
  }

  if (normSuffix) {
    const after = haystack.slice(matchEnd, Math.min(haystack.length, matchEnd + normSuffix.length + 8));
    if (after.startsWith(normSuffix)) {
      score += normSuffix.length * 3;
    } else {
      const checkLen = Math.min(12, normSuffix.length);
      if (checkLen >= 2 && after.includes(normSuffix.slice(0, checkLen))) {
        score += checkLen;
      }
    }
  }

  return score;
}

function findBestMatch(
  fullText: string,
  normData: ReturnType<typeof normalizeWithMap>,
  anchor: HighlightAnchorInput
): { start: number; end: number } | null {
  const needle = normalizePhrase(anchor.text);
  if (!needle) return null;

  const { norm, toOrigStart, toOrigEnd } = normData;
  const occurrences: Array<{ nStart: number; nEnd: number; score: number }> = [];
  let searchFrom = 0;

  while (searchFrom < norm.length) {
    const idx = norm.indexOf(needle, searchFrom);
    if (idx === -1) break;
    const nEnd = idx + needle.length;
    const score = scoreContext(norm, idx, nEnd, anchor.prefix, anchor.suffix);
    occurrences.push({ nStart: idx, nEnd, score });
    searchFrom = idx + 1;
  }

  if (occurrences.length === 0) {
    // Try direct raw match just in case
    const rawIdx = fullText.indexOf(anchor.text.trim());
    if (rawIdx !== -1) {
      return { start: rawIdx, end: rawIdx + anchor.text.trim().length };
    }
    return null;
  }

  occurrences.sort((a, b) => b.score - a.score || a.nStart - b.nStart);
  const best = occurrences[0];
  const origStart = toOrigStart[best.nStart];
  const origEnd = toOrigEnd[best.nEnd - 1];
  if (origStart === undefined || origEnd === undefined || origEnd <= origStart) {
    return null;
  }

  return { start: origStart, end: origEnd };
}

/**
 * 纯声明式 Rehype 插件：在 HAST 层把子节点对应的划词片段安全切分为 <mark>，
 * 彻底避免 Range.surroundContents 破坏 React 19 虚拟 DOM。
 */
export function createQuoteHighlightPlugin(anchors: HighlightAnchorInput[]) {
  return function quoteHighlightPlugin() {
    return (tree: HastRoot) => {
      if (!anchors || anchors.length === 0) return;

      const segments: TextSegment[] = [];
      let fullText = "";

      function collectText(node: HastNode, parent: HastElement | HastRoot | null) {
        if (node.type === "text" && parent && "value" in node) {
          const textNode = node as HastText;
          if (textNode.value.length > 0) {
            const start = fullText.length;
            fullText += textNode.value;
            segments.push({
              node: textNode,
              parent,
              start,
              end: fullText.length,
            });
          }
          return;
        }

        if (node.type === "element") {
          const el = node as HastElement;
          if (SKIP_TAGS.has(el.tagName)) return;
          const isBlock = BLOCK_TAGS.has(el.tagName);
          if (isBlock && fullText.length > 0 && !fullText.endsWith("\n")) {
            fullText += "\n";
          }
          for (const child of el.children || []) {
            collectText(child, el);
          }
          if (isBlock && fullText.length > 0 && !fullText.endsWith("\n")) {
            fullText += "\n";
          }
          return;
        }

        if ("children" in node && Array.isArray(node.children)) {
          const container = (node.type === "root" ? node : parent) as HastElement | HastRoot | null;
          for (const child of node.children) {
            collectText(child, container);
          }
        }
      }

      collectText(tree, null);
      if (!fullText || segments.length === 0) return;

      const normData = normalizeWithMap(fullText);

      // Map exact [start, end] to merged branchIds
      const rangeMap = new Map<string, MatchedRange>();
      for (const anchor of anchors) {
        const match = findBestMatch(fullText, normData, anchor);
        if (!match) continue;
        const key = `${match.start}:${match.end}`;
        const existing = rangeMap.get(key);
        if (existing) {
          if (!existing.branchIds.includes(anchor.branchId)) {
            existing.branchIds.push(anchor.branchId);
          }
        } else {
          rangeMap.set(key, {
            start: match.start,
            end: match.end,
            branchIds: [anchor.branchId],
            quoteText: anchor.text,
          });
        }
      }

      // Keep non-overlapping ranges (prefer earlier, then longer)
      const sorted = Array.from(rangeMap.values()).sort(
        (a, b) => a.start - b.start || b.end - a.end
      );
      const accepted: MatchedRange[] = [];
      let cursor = 0;
      for (const range of sorted) {
        if (range.start >= cursor) {
          accepted.push(range);
          cursor = range.end;
        }
      }

      if (accepted.length === 0) return;

      // Replace text nodes cleanly inside their parent children array
      const replacements = new Map<HastText, { parent: HastElement | HastRoot; nodes: HastNode[] }>();

      for (const seg of segments) {
        const overlapping = accepted.filter(
          (r) => r.start < seg.end && r.end > seg.start
        );
        if (overlapping.length === 0) continue;

        const outNodes: HastNode[] = [];
        let localPos = seg.start;

        for (const r of overlapping) {
          const sliceStart = Math.max(seg.start, r.start);
          const sliceEnd = Math.min(seg.end, r.end);

          if (sliceStart > localPos) {
            outNodes.push({
              type: "text",
              value: seg.node.value.slice(localPos - seg.start, sliceStart - seg.start),
            });
          }

          if (sliceEnd > sliceStart) {
            const isRangeEnd = sliceEnd >= r.end;
            outNodes.push({
              type: "element",
              tagName: "mark",
              properties: {
                "data-branch-ids": r.branchIds.join(","),
                "data-quote-text": r.quoteText,
                "data-quote-end": isRangeEnd ? "true" : "false",
              },
              children: [
                {
                  type: "text",
                  value: seg.node.value.slice(sliceStart - seg.start, sliceEnd - seg.start),
                },
              ],
            });
          }

          localPos = sliceEnd;
        }

        if (localPos < seg.end) {
          outNodes.push({
            type: "text",
            value: seg.node.value.slice(localPos - seg.start),
          });
        }

        replacements.set(seg.node, { parent: seg.parent, nodes: outNodes });
      }

      // Apply replacements per parent in reverse child order
      const byParent = new Map<HastElement | HastRoot, Array<{ target: HastText; nodes: HastNode[] }>>();
      for (const [target, info] of replacements.entries()) {
        const list = byParent.get(info.parent) || [];
        list.push({ target, nodes: info.nodes });
        byParent.set(info.parent, list);
      }

      for (const [parent, items] of byParent.entries()) {
        if (!Array.isArray(parent.children)) continue;
        const indexed = items
          .map((item) => ({
            index: parent.children.indexOf(item.target),
            nodes: item.nodes,
          }))
          .filter((entry) => entry.index !== -1)
          .sort((a, b) => b.index - a.index);

        for (const entry of indexed) {
          parent.children.splice(entry.index, 1, ...entry.nodes);
        }
      }
    };
  };
}
