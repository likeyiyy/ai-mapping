import { NextResponse } from "next/server";
import {
  DEEPSEEK_MODELS,
  DEFAULT_MODEL_ID,
  hasServerDeepSeekKey,
} from "@/lib/deepseek";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    models: DEEPSEEK_MODELS,
    defaultModel: DEFAULT_MODEL_ID,
    hasServerKey: hasServerDeepSeekKey(),
  });
}
