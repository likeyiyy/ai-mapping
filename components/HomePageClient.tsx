"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  GitBranch,
  Highlighter,
  Loader2,
  PanelLeftOpen,
  Settings,
  Sparkles,
} from "lucide-react";
import { DEFAULT_MODEL_ID } from "@/lib/deepseek";
import { useMindMapStore } from "@/lib/store";
import type { DeepSeekModelId } from "@/lib/types";
import { SettingsModal } from "./SettingsModal";
import { TopicSidebar } from "./TopicSidebar";

const EXAMPLE_TOPICS = [
  {
    tag: "技术架构",
    title: "大型前端应用的状态管理演进",
    prompt:
      "帮我系统梳理现代大型 React 应用状态管理的演进路线：从 Redux、Zustand 到 Server State（TanStack Query）与本地优先存储（IndexedDB），给出选型原则与典型场景。",
  },
  {
    tag: "AI 原理",
    title: "RAG 与 Long Context 的边界取舍",
    prompt:
      "对比分析 RAG（检索增强生成）与超长上下文（Long Context）在企业知识库问答中的优劣、成本结构与混合架构设计。",
  },
  {
    tag: "产品策略",
    title: "B 端 AI 工作台的交互设计范式",
    prompt:
      "为什么纯聊天框并不适合复杂的知识探索？请拆解「画布 + 抽屉 + 划词追问」类空间化 AI 交互的核心优势与设计要点。",
  },
  {
    tag: "工程实践",
    title: "分布式系统中的幂等与重试设计",
    prompt:
      "系统讲解分布式系统中实现接口幂等性的核心方案（Token、状态机、唯一索引、去重表）以及与指数退避重试协同时的常见陷阱。",
  },
];

export function HomePageClient() {
  const router = useRouter();
  const hydrate = useMindMapStore((s) => s.hydrate);
  const fetchModels = useMindMapStore((s) => s.fetchModels);
  const topics = useMindMapStore((s) => s.topics);
  const models = useMindMapStore((s) => s.models);
  const sidebarOpen = useMindMapStore((s) => s.sidebarOpen);
  const setSidebarOpen = useMindMapStore((s) => s.setSidebarOpen);
  const setSettingsOpen = useMindMapStore((s) => s.setSettingsOpen);
  const createTopicAndStart = useMindMapStore((s) => s.createTopicAndStart);

  const [prompt, setPrompt] = useState("");
  const [selectedModel, setSelectedModel] =
    useState<DeepSeekModelId>(DEFAULT_MODEL_ID);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void hydrate();
    void fetchModels();
  }, [hydrate, fetchModels]);

  const recentTopics = useMemo(
    () =>
      Object.values(topics)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 6),
    [topics]
  );

  const startExploration = async (text: string) => {
    const clean = text.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    try {
      const topicId = await createTopicAndStart(clean, selectedModel);
      router.push(`/chat/${topicId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void startExploration(prompt);
  };

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-canvas">
      <TopicSidebar activeTopicId={null} />

      <main className="relative flex flex-1 flex-col overflow-y-auto">
        {/* Top Utility Strip */}
        <header className="flex h-14 shrink-0 items-center justify-between px-5">
          <div>
            {!sidebarOpen ? (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="flex h-9 items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-3 text-[13px] font-medium text-slate-600 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                <PanelLeftOpen className="h-4 w-4" />
                <span>主题列表</span>
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3 text-[13px] font-medium text-slate-600 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>API 设置</span>
          </button>
        </header>

        {/* Centered Hero */}
        <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col justify-center px-6 pb-12 pt-4">
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-indigo-50/80 px-3 py-1 text-xs font-medium text-indigo-700">
              <GitBranch className="h-3.5 w-3.5" />
              <span>AI Mapping v2 · 思维导图式分叉探索</span>
            </div>
            <h1 className="mt-4 text-[30px] font-semibold tracking-tight text-slate-900 sm:text-[34px]">
              把深度对话长成一张思维导图
            </h1>
            <p className="mx-auto mt-2.5 max-w-[540px] text-[14.5px] leading-relaxed text-slate-500">
              围绕一个核心主题向 DeepSeek 提问，在任意节点自由分叉，划选正文关键句即可一键深挖、举例解释或继续追问。
            </p>
          </div>

          {/* Main Composer Card */}
          <form
            onSubmit={handleSubmit}
            className="mt-7 rounded-2xl border border-slate-200/95 bg-white p-3.5 shadow-[0_12px_36px_-18px_rgba(15,23,42,0.14)] transition-colors focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-500/10"
          >
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void startExploration(prompt);
                }
              }}
              data-testid="home-prompt-input"
              placeholder="输入你想深度探索的主题或问题，例如：拆解 Agent 记忆系统的设计方案..."
              className="w-full resize-none bg-transparent px-1.5 py-1 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              {/* Model Picker */}
              <div className="flex items-center gap-1.5">
                {models.map((m) => {
                  const active = selectedModel === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedModel(m.id)}
                      data-testid={`home-model-${m.id}`}
                      className={[
                        "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                          : "border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50",
                      ].join(" ")}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{m.name}</span>
                      {m.recommended ? (
                        <span className="rounded bg-indigo-100/90 px-1 py-0.2 text-[10px] text-indigo-700">
                          推荐
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={!prompt.trim() || submitting}
                data-testid="home-start-button"
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-[13.5px] font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <span>开始探索</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Feature Hint Pills */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5 text-indigo-500" />
              1 节点 = 1 轮完整问答，自动排版零重叠
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Highlighter className="h-3.5 w-3.5 text-amber-500" />
              回复正文划词即分叉，原文高亮双向回跳
            </span>
          </div>

          {/* Starter Examples */}
          <div className="mt-8">
            <div className="mb-2.5 text-xs font-medium text-slate-400">
              示例主题 · 点击一键开聊
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {EXAMPLE_TOPICS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  disabled={submitting}
                  onClick={() => void startExploration(item.prompt)}
                  className="group flex flex-col rounded-xl border border-slate-200/80 bg-white/90 p-3.5 text-left transition-colors hover:border-indigo-300 hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500 group-hover:bg-indigo-50 group-hover:text-indigo-700">
                      {item.tag}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-300 transition-colors group-hover:text-indigo-600" />
                  </div>
                  <div className="mt-2 text-[13.5px] font-semibold text-slate-800">
                    {item.title}
                  </div>
                  <div className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                    {item.prompt}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Recent Topics */}
          {recentTopics.length > 0 ? (
            <div className="mt-8">
              <div className="mb-2.5 text-xs font-medium text-slate-400">
                继续最近的思维导图
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {recentTopics.map((topic) => (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => router.push(`/chat/${topic.id}`)}
                    className="flex flex-col rounded-xl border border-slate-200/80 bg-white/80 px-3.5 py-2.5 text-left transition-colors hover:border-indigo-300 hover:bg-white"
                  >
                    <span className="truncate text-[13px] font-medium text-slate-800">
                      {topic.title}
                    </span>
                    <span className="mt-1 text-[11px] tabular-nums text-slate-400">
                      {Object.keys(topic.nodes).length} 个节点 ·{" "}
                      {topic.layoutDirection === "LR" ? "横向导图" : "纵向树"}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </main>

      <SettingsModal />
    </div>
  );
}
