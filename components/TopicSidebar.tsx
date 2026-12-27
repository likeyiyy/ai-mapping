"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  GitBranch,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { parseImportedTopicJson } from "@/lib/export-import";
import { useMindMapStore } from "@/lib/store";

interface TopicSidebarProps {
  activeTopicId?: string | null;
}

function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return "刚刚";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  const d = new Date(ts);
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function TopicSidebar({ activeTopicId }: TopicSidebarProps) {
  const router = useRouter();
  const topics = useMindMapStore((s) => s.topics);
  const sidebarOpen = useMindMapStore((s) => s.sidebarOpen);
  const setSidebarOpen = useMindMapStore((s) => s.setSidebarOpen);
  const renameTopic = useMindMapStore((s) => s.renameTopic);
  const deleteTopic = useMindMapStore((s) => s.deleteTopic);
  const importTopic = useMindMapStore((s) => s.importTopic);
  const setSettingsOpen = useMindMapStore((s) => s.setSettingsOpen);

  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const sortedTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(topics)
      .filter((t) => {
        if (!q) return true;
        if (t.title.toLowerCase().includes(q)) return true;
        return Object.values(t.nodes).some(
          (n) =>
            n.title.toLowerCase().includes(q) ||
            n.prompt.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [topics, query]);

  if (!sidebarOpen) return null;

  const startEdit = (id: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(id);
    setEditingTitle(title);
    setConfirmDeleteId(null);
  };

  const commitEdit = (id: string) => {
    if (editingTitle.trim()) {
      renameTopic(id, editingTitle.trim());
    }
    setEditingId(null);
  };

  const handleConfirmDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteTopic(id);
    setConfirmDeleteId(null);
    if (activeTopicId === id) {
      router.push("/");
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportedTopicJson(text, new Set(Object.keys(topics)));
      const newId = await importTopic(imported);
      router.push(`/chat/${newId}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "导入失败");
    }
  };

  return (
    <aside className="flex h-full w-[264px] shrink-0 flex-col border-r border-slate-200/80 bg-white">
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-100 px-3.5">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="flex items-center gap-2 rounded-lg px-1 py-1 text-left transition-colors hover:bg-slate-50"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <GitBranch className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <div className="text-[14px] font-semibold tracking-tight text-slate-900">
              AI Mapping
            </div>
            <div className="text-[11px] text-slate-400">分叉思维导图</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          aria-label="收起侧边栏"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Action + Search */}
      <div className="space-y-2.5 px-3 pb-2.5 pt-3">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          <span>新建探索主题</span>
        </button>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="筛选历史主题..."
            className="w-full rounded-lg border border-slate-200/90 bg-slate-50/70 py-1.5 pl-8 pr-7 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
              aria-label="清除搜索"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {importError ? (
        <div className="mx-3 mb-2 flex items-start justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs text-rose-700">
          <span>{importError}</span>
          <button
            type="button"
            onClick={() => setImportError(null)}
            className="shrink-0 text-rose-400 hover:text-rose-700"
            aria-label="关闭错误提示"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Topic List */}
      <div className="flex-1 overflow-y-auto px-2 py-1">
        <div className="px-2 pb-1.5 pt-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
          全部主题 ({sortedTopics.length})
        </div>
        {sortedTopics.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-slate-400">
            {query ? "未找到匹配的主题" : "暂无历史主题，开始你的第一次思维探索"}
          </div>
        ) : (
          <ul className="space-y-0.5">
            {sortedTopics.map((topic) => {
              const isActive = topic.id === activeTopicId;
              const nodeCount = Object.keys(topic.nodes).length;
              const isEditing = editingId === topic.id;
              const isDeleting = confirmDeleteId === topic.id;

              return (
                <li key={topic.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (!isEditing) router.push(`/chat/${topic.id}`);
                    }}
                    onKeyDown={(e) => {
                      if (!isEditing && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        router.push(`/chat/${topic.id}`);
                      }
                    }}
                    className={[
                      "group relative flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-left transition-colors",
                      isActive
                        ? "bg-indigo-50/90 text-indigo-950"
                        : "text-slate-700 hover:bg-slate-100/80",
                    ].join(" ")}
                  >
                    {isEditing ? (
                      <div
                        className="flex flex-1 items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitEdit(topic.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          autoFocus
                          className="w-full rounded-md border border-indigo-400 bg-white px-2 py-1 text-[13px] text-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitEdit(topic.id)}
                          className="rounded-md p-1 text-indigo-600 hover:bg-indigo-100"
                          aria-label="确认重命名"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-medium">
                            {topic.title}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] tabular-nums text-slate-400">
                            <span>{nodeCount} 个节点</span>
                            <span>·</span>
                            <span>{formatRelativeTime(topic.updatedAt)}</span>
                          </div>
                        </div>

                        {isDeleting ? (
                          <div
                            className="flex shrink-0 items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={(e) => handleConfirmDelete(topic.id, e)}
                              className="rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-rose-700"
                            >
                              删除
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-slate-200/70"
                            >
                              取消
                            </button>
                          </div>
                        ) : (
                          <div
                            className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={(e) => startEdit(topic.id, topic.title, e)}
                              className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                              aria-label="重命名主题"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(topic.id);
                              }}
                              className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-rose-600"
                              aria-label="删除主题"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Footer Utilities */}
      <div className="flex shrink-0 items-center justify-between gap-1.5 border-t border-slate-100 px-3 py-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportFile}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>导入 JSON</span>
        </button>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <Settings className="h-3.5 w-3.5" />
          <span>API 设置</span>
        </button>
      </div>
    </aside>
  );
}
