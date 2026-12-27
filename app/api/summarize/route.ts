import { NextResponse } from "next/server";
import { makeFallbackSummary, makeFallbackTitle } from "@/lib/context-builder";
import { getDeepSeekBaseUrl, resolveDeepSeekApiKey } from "@/lib/deepseek";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function extractJsonObject(raw: string): { title?: string; summary?: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Strip ```json ... ``` fence if present
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    const parsed = JSON.parse(candidate) as { title?: unknown; summary?: unknown };
    return {
      title: typeof parsed.title === "string" ? parsed.title : undefined,
      summary: typeof parsed.summary === "string" ? parsed.summary : undefined,
    };
  } catch {
    // Try extracting the outermost {...}
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        const parsed = JSON.parse(candidate.slice(start, end + 1)) as {
          title?: unknown;
          summary?: unknown;
        };
        return {
          title: typeof parsed.title === "string" ? parsed.title : undefined,
          summary: typeof parsed.summary === "string" ? parsed.summary : undefined,
        };
      } catch {
        return null;
      }
    }
    return null;
  }
}

function cleanTitle(raw: string | undefined, fallback: string): string {
  const text = (raw || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/^[「“"'《【\[]+|[」”"'》】\]。！？,.!?]+$/g, "")
    .trim();
  if (!text) return fallback;
  return text.length > 16 ? `${text.slice(0, 15)}…` : text;
}

function cleanSummary(raw: string | undefined, fallback: string): string {
  const text = (raw || "").replace(/\s+/g, " ").trim();
  if (!text) return fallback;
  return text.length > 60 ? `${text.slice(0, 58)}…` : text;
}

export async function POST(request: Request) {
  let body: { prompt?: string; response?: string; quoteText?: string };
  try {
    body = (await request.json()) as {
      prompt?: string;
      response?: string;
      quoteText?: string;
    };
  } catch {
    return NextResponse.json({ title: "新节点", summary: "", fallback: true });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const response = typeof body.response === "string" ? body.response.trim() : "";
  const quoteText = typeof body.quoteText === "string" ? body.quoteText.trim() : "";

  const fallbackTitle = makeFallbackTitle(prompt, quoteText);
  const fallbackSummary = makeFallbackSummary(prompt, response, quoteText);

  const apiKey = resolveDeepSeekApiKey(request);
  if (!apiKey || !response) {
    return NextResponse.json({
      title: fallbackTitle,
      summary: fallbackSummary,
      fallback: true,
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    const baseUrl = getDeepSeekBaseUrl();
    const snippet = response.length > 1800 ? response.slice(0, 1800) + "…" : response;

    const userContent = [
      quoteText ? `划词片段：${quoteText}` : "",
      `用户提问：${prompt}`,
      `AI 回复：\n${snippet}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "deepseek-flash",
        stream: false,
        messages: [
          {
            role: "system",
            content:
              '你是思维导图节点摘要器。请根据给定问答提炼：1) title：不超过16个字的精炼短标题（无引号和句号）；2) summary：1-2句要点摘要（不超过60个字）。只返回严格 JSON：{"title":"...","summary":"..."}，不要输出其他任何解释文字。',
          },
          { role: "user", content: userContent },
        ],
      }),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!res.ok) {
      return NextResponse.json({
        title: fallbackTitle,
        summary: fallbackSummary,
        fallback: true,
      });
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const content = data.choices?.[0]?.message?.content || "";
    const parsed = extractJsonObject(content);

    if (!parsed || (!parsed.title && !parsed.summary)) {
      return NextResponse.json({
        title: fallbackTitle,
        summary: fallbackSummary,
        fallback: true,
      });
    }

    return NextResponse.json({
      title: cleanTitle(parsed.title, fallbackTitle),
      summary: cleanSummary(parsed.summary, fallbackSummary),
      fallback: false,
    });
  } catch {
    clearTimeout(timer);
    return NextResponse.json({
      title: fallbackTitle,
      summary: fallbackSummary,
      fallback: true,
    });
  }
}
