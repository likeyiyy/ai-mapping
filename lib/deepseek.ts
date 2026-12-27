import type { DeepSeekModelId, ModelInfo } from "./types";

export const DEEPSEEK_MODELS: ModelInfo[] = [
  {
    id: "deepseek-flash",
    name: "DeepSeek Flash",
    shortName: "Flash",
    description: "响应迅速，适合流畅探索、多轮追问与快速分叉",
    recommended: true,
  },
  {
    id: "deepseek-v4-pro",
    name: "DeepSeek V4 Pro",
    shortName: "V4 Pro",
    description: "深度推理思考，适合复杂问题拆解与严谨分析",
  },
];

export const DEFAULT_MODEL_ID: DeepSeekModelId = "deepseek-flash";

const ALLOWED_MODEL_SET = new Set<string>(DEEPSEEK_MODELS.map((m) => m.id));

export function normalizeModelId(input?: string | null): DeepSeekModelId {
  if (input && ALLOWED_MODEL_SET.has(input)) {
    return input as DeepSeekModelId;
  }
  return DEFAULT_MODEL_ID;
}

export function getModelShortName(model: string): string {
  const found = DEEPSEEK_MODELS.find((m) => m.id === model);
  return found ? found.shortName : model;
}

export function getDeepSeekBaseUrl(): string {
  const raw = process.env.DEEPSEEK_BASE_URL?.trim();
  const base = raw && raw.length > 0 ? raw : "https://api.deepseek.com";
  return base.replace(/\/+$/, "");
}

export function hasServerDeepSeekKey(): boolean {
  return Boolean(process.env.DEEPSEEK_API_KEY?.trim());
}

export function resolveDeepSeekApiKey(request: Request): string {
  const userKey = request.headers.get("x-deepseek-api-key")?.trim();
  if (userKey) {
    return userKey;
  }
  return process.env.DEEPSEEK_API_KEY?.trim() || "";
}
