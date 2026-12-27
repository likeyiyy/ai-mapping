"use client";

import React, { useEffect, useState } from "react";
import { Check, Eye, EyeOff, KeyRound, ShieldCheck, X } from "lucide-react";
import { useMindMapStore } from "@/lib/store";

function SettingsModalContent({
  hasServerKey,
  customApiKey,
  onSaveKey,
  onClose,
}: {
  hasServerKey: boolean;
  customApiKey: string;
  onSaveKey: (key: string) => void;
  onClose: () => void;
}) {
  const [draftKey, setDraftKey] = useState(customApiKey);
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveKey(draftKey);
    setSavedNotice(true);
    setTimeout(() => {
      onClose();
    }, 320);
  };

  const handleClear = () => {
    setDraftKey("");
    onSaveKey("");
    setSavedNotice(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="模型与 API 设置"
    >
      <div
        className="w-full max-w-[460px] rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900">
                DeepSeek API 设置
              </h2>
              <p className="text-xs text-slate-500">
                可选配置个人密钥覆盖服务端默认凭证
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="关闭设置"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 px-5 py-4">
          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-[13px]">
            <div className="flex items-center gap-2 text-slate-700">
              <ShieldCheck
                className={
                  hasServerKey
                    ? "h-4 w-4 text-emerald-600"
                    : "h-4 w-4 text-amber-500"
                }
              />
              <span>服务端默认密钥</span>
            </div>
            <span
              className={
                hasServerKey
                  ? "rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
                  : "rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700"
              }
            >
              {hasServerKey ? "已就绪" : "未配置"}
            </span>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="custom-deepseek-key"
              className="block text-[13px] font-medium text-slate-700"
            >
              自定义 DeepSeek API Key（可选）
            </label>
            <div className="relative">
              <input
                id="custom-deepseek-key"
                type={showKey ? "text" : "password"}
                value={draftKey}
                onChange={(e) => setDraftKey(e.target.value)}
                placeholder="sk-...（留空则使用服务端默认密钥）"
                autoComplete="off"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 font-mono text-[13px] text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label={showKey ? "隐藏密钥" : "显示密钥"}
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              密钥仅保存在当前浏览器 localStorage，请求时通过请求头转发给 DeepSeek 官方接口，服务端不落盘、不打印。
            </p>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600">
            <div className="font-medium text-slate-700">数据持久化说明</div>
            <p className="mt-1 leading-relaxed">
              所有主题、节点树与布局偏好均自动保存在浏览器本地 IndexedDB，无需外部数据库，支持随时导出 JSON 或 Markdown 大纲。
            </p>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div>
              {customApiKey ? (
                <button
                  type="button"
                  onClick={handleClear}
                  className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                >
                  清除自定义密钥
                </button>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-50"
              >
                取消
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-indigo-700"
              >
                {savedNotice ? <Check className="h-3.5 w-3.5" /> : null}
                <span>{savedNotice ? "已保存" : "保存设置"}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function SettingsModal() {
  const settingsOpen = useMindMapStore((s) => s.settingsOpen);
  const setSettingsOpen = useMindMapStore((s) => s.setSettingsOpen);
  const hasServerKey = useMindMapStore((s) => s.hasServerKey);
  const customApiKey = useMindMapStore((s) => s.customApiKey);
  const setCustomApiKey = useMindMapStore((s) => s.setCustomApiKey);

  if (!settingsOpen) return null;

  return (
    <SettingsModalContent
      hasServerKey={hasServerKey}
      customApiKey={customApiKey}
      onSaveKey={setCustomApiKey}
      onClose={() => setSettingsOpen(false)}
    />
  );
}
