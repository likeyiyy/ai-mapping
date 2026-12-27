import {
  getDeepSeekBaseUrl,
  normalizeModelId,
  resolveDeepSeekApiKey,
} from "@/lib/deepseek";
import type { ChatStreamEvent } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SYSTEM_PROMPT = [
  "你是 AI Mapping 思维导图探索助手。",
  "请用清晰、结构化、重点突出的 Markdown 回答用户问题，善用小标题、条目和具体示例，便于用户在思维导图中继续划词深挖与分叉讨论。",
  "默认使用与用户提问一致的语言回答。",
].join("");

interface IncomingMessage {
  role?: unknown;
  content?: unknown;
}

function sanitizeMessages(
  raw: unknown
): Array<{ role: "system" | "user" | "assistant"; content: string }> {
  if (!Array.isArray(raw)) return [];
  const cleaned: Array<{ role: "system" | "user" | "assistant"; content: string }> = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const msg = item as IncomingMessage;
    if (
      (msg.role === "system" || msg.role === "user" || msg.role === "assistant") &&
      typeof msg.content === "string" &&
      msg.content.trim().length > 0
    ) {
      // Strictly strip any extra fields (especially reasoning_content)
      cleaned.push({ role: msg.role, content: msg.content });
    }
  }

  return cleaned;
}

function encodeEvent(event: ChatStreamEvent): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(event) + "\n");
}

export async function POST(request: Request) {
  const apiKey = resolveDeepSeekApiKey(request);
  if (!apiKey) {
    return Response.json(
      {
        error:
          "未配置 DeepSeek API Key。请在环境变量配置 DEEPSEEK_API_KEY，或在左侧「设置」中填写个人 API Key。",
      },
      { status: 401 }
    );
  }

  let body: { messages?: unknown; model?: string };
  try {
    body = (await request.json()) as { messages?: unknown; model?: string };
  } catch {
    return Response.json({ error: "请求体不是合法的 JSON。" }, { status: 400 });
  }

  const userMessages = sanitizeMessages(body.messages);
  if (userMessages.length === 0) {
    return Response.json({ error: "消息列表不能为空。" }, { status: 400 });
  }

  const model = normalizeModelId(body.model);
  const messages =
    userMessages[0]?.role === "system"
      ? userMessages
      : [{ role: "system" as const, content: SYSTEM_PROMPT }, ...userMessages];

  const baseUrl = getDeepSeekBaseUrl();

  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      // Do NOT cap max_tokens so deepseek-flash / deepseek-v4-pro reasoning never starves content
      body: JSON.stringify({
        model,
        messages,
        stream: true,
      }),
      signal: request.signal,
    });
  } catch (err) {
    if (request.signal.aborted) {
      return new Response(null, { status: 499 });
    }
    const msg = err instanceof Error ? err.message : "上游 DeepSeek 服务连接失败";
    return Response.json({ error: msg }, { status: 502 });
  }

  if (!upstream.ok || !upstream.body) {
    let errorDetail = `DeepSeek 请求失败 (HTTP ${upstream.status})`;
    try {
      const text = await upstream.text();
      if (text) {
        try {
          const parsed = JSON.parse(text) as { error?: { message?: string }; message?: string };
          errorDetail = parsed.error?.message || parsed.message || errorDetail;
        } catch {
          errorDetail = `${errorDetail}: ${text.slice(0, 200)}`;
        }
      }
    } catch {
      // ignore body read failure
    }
    return Response.json(
      { error: errorDetail },
      { status: upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502 }
    );
  }

  const upstreamBody = upstream.body;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstreamBody.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let closed = false;

      const safeEnqueue = (event: ChatStreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encodeEvent(event));
        } catch {
          closed = true;
        }
      };

      const safeClose = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      try {
        while (true) {
          if (request.signal.aborted) {
            await reader.cancel().catch(() => undefined);
            safeClose();
            return;
          }

          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || !line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload) continue;
            if (payload === "[DONE]") {
              safeEnqueue({ type: "done" });
              safeClose();
              return;
            }

            try {
              const json = JSON.parse(payload) as {
                choices?: Array<{
                  delta?: {
                    content?: string | null;
                    reasoning_content?: string | null;
                  };
                }>;
                error?: { message?: string };
              };

              if (json.error?.message) {
                safeEnqueue({ type: "error", message: json.error.message });
                safeClose();
                return;
              }

              const delta = json.choices?.[0]?.delta;
              if (!delta) continue;

              if (typeof delta.reasoning_content === "string" && delta.reasoning_content.length > 0) {
                safeEnqueue({ type: "reasoning", text: delta.reasoning_content });
              }
              if (typeof delta.content === "string" && delta.content.length > 0) {
                safeEnqueue({ type: "content", text: delta.content });
              }
            } catch {
              // Ignore malformed partial JSON frames
            }
          }
        }

        // Flush remaining decoder bytes
        const tail = decoder.decode();
        if (tail.trim().startsWith("data:")) {
          const payload = tail.trim().slice(5).trim();
          if (payload && payload !== "[DONE]") {
            try {
              const json = JSON.parse(payload) as {
                choices?: Array<{
                  delta?: { content?: string | null; reasoning_content?: string | null };
                }>;
              };
              const delta = json.choices?.[0]?.delta;
              if (delta?.reasoning_content) {
                safeEnqueue({ type: "reasoning", text: delta.reasoning_content });
              }
              if (delta?.content) {
                safeEnqueue({ type: "content", text: delta.content });
              }
            } catch {
              // ignore
            }
          }
        }

        safeEnqueue({ type: "done" });
        safeClose();
      } catch (err) {
        if (!request.signal.aborted) {
          const message = err instanceof Error ? err.message : "流式读取中断";
          safeEnqueue({ type: "error", message });
        }
        safeClose();
      }
    },
    cancel() {
      upstreamBody.cancel().catch(() => undefined);
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
