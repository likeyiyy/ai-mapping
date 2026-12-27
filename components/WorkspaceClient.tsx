"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { GitBranch, Loader2, PanelLeftOpen, Plus } from "lucide-react";
import { useMindMapStore } from "@/lib/store";
import { MindMapCanvas } from "./MindMapCanvas";
import { NodeDrawer } from "./NodeDrawer";
import { SettingsModal } from "./SettingsModal";
import { TopicSidebar } from "./TopicSidebar";

interface WorkspaceClientProps {
  topicId: string;
}

export function WorkspaceClient({ topicId }: WorkspaceClientProps) {
  const router = useRouter();
  const hydrate = useMindMapStore((s) => s.hydrate);
  const fetchModels = useMindMapStore((s) => s.fetchModels);
  const hydrated = useMindMapStore((s) => s.hydrated);
  const topic = useMindMapStore((s) => s.topics[topicId]);
  const sidebarOpen = useMindMapStore((s) => s.sidebarOpen);
  const setSidebarOpen = useMindMapStore((s) => s.setSidebarOpen);

  useEffect(() => {
    void hydrate();
    void fetchModels();
  }, [hydrate, fetchModels]);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-canvas">
      <TopicSidebar activeTopicId={topicId} />

      {!hydrated ? (
        <main className="flex flex-1 flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          <p className="text-sm">正在从本地 IndexedDB 加载思维导图...</p>
        </main>
      ) : !topic ? (
        <main className="relative flex flex-1 flex-col items-center justify-center px-6 text-center">
          {!sidebarOpen ? (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="absolute left-4 top-4 flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-sm hover:bg-slate-50"
            >
              <PanelLeftOpen className="h-4 w-4" />
              <span>主题列表</span>
            </button>
          ) : null}

          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <GitBranch className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-semibold text-slate-900">
            未在本地找到该主题
          </h1>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
            该思维导图可能已被删除，或保存在其他浏览器的本地 IndexedDB 中。你可以立即创建一个新主题，或从左侧导入 JSON 文件恢复。
          </p>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>返回首页新建主题</span>
          </button>
        </main>
      ) : (
        <div className="flex min-w-0 flex-1 overflow-hidden">
          <MindMapCanvas topic={topic} />
          <NodeDrawer topic={topic} />
        </div>
      )}

      <SettingsModal />
    </div>
  );
}
