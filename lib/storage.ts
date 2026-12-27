import { createStore, del, entries, get, set, type UseStore } from "idb-keyval";
import type { MindMapTopic } from "./types";

const CUSTOM_API_KEY_STORAGE = "ai_mapping_v2_deepseek_api_key";
const DRAWER_WIDTH_STORAGE = "ai_mapping_v2_drawer_width";
const FALLBACK_TOPICS_KEY = "ai_mapping_v2_topics_fallback";

let topicStore: UseStore | null = null;

function getTopicStore(): UseStore | null {
  if (typeof window === "undefined") return null;
  if (!("indexedDB" in window)) return null;
  if (!topicStore) {
    topicStore = createStore("ai-mapping-v2-db", "topics");
  }
  return topicStore;
}

export async function loadAllTopics(): Promise<Record<string, MindMapTopic>> {
  if (typeof window === "undefined") return {};
  const store = getTopicStore();
  if (store) {
    try {
      const allEntries = await entries<string, MindMapTopic>(store);
      const result: Record<string, MindMapTopic> = {};
      for (const [key, value] of allEntries) {
        if (value && typeof value === "object" && value.id) {
          result[key] = value;
        }
      }
      return result;
    } catch {
      // Fall back to localStorage below
    }
  }
  try {
    const raw = window.localStorage.getItem(FALLBACK_TOPICS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, MindMapTopic>;
  } catch {
    return {};
  }
}

export async function loadTopicById(id: string): Promise<MindMapTopic | null> {
  if (typeof window === "undefined") return null;
  const store = getTopicStore();
  if (store) {
    try {
      const found = await get<MindMapTopic>(id, store);
      return found ?? null;
    } catch {
      // Fall back below
    }
  }
  const all = await loadAllTopics();
  return all[id] ?? null;
}

export async function saveTopic(topic: MindMapTopic): Promise<void> {
  if (typeof window === "undefined") return;
  const store = getTopicStore();
  if (store) {
    try {
      await set(topic.id, topic, store);
      return;
    } catch {
      // Fall back below
    }
  }
  try {
    const all = await loadAllTopics();
    all[topic.id] = topic;
    window.localStorage.setItem(FALLBACK_TOPICS_KEY, JSON.stringify(all));
  } catch {
    // Ignore quota errors
  }
}

export async function removeTopic(topicId: string): Promise<void> {
  if (typeof window === "undefined") return;
  const store = getTopicStore();
  if (store) {
    try {
      await del(topicId, store);
      return;
    } catch {
      // Fall back below
    }
  }
  try {
    const all = await loadAllTopics();
    delete all[topicId];
    window.localStorage.setItem(FALLBACK_TOPICS_KEY, JSON.stringify(all));
  } catch {
    // Ignore errors
  }
}

export function loadCustomApiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(CUSTOM_API_KEY_STORAGE) || "";
  } catch {
    return "";
  }
}

export function saveCustomApiKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = key.trim();
    if (!trimmed) {
      window.localStorage.removeItem(CUSTOM_API_KEY_STORAGE);
    } else {
      window.localStorage.setItem(CUSTOM_API_KEY_STORAGE, trimmed);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadDrawerWidth(): number {
  if (typeof window === "undefined") return 520;
  try {
    const raw = window.localStorage.getItem(DRAWER_WIDTH_STORAGE);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed >= 380 && parsed <= 760) {
      return parsed;
    }
  } catch {
    // Ignore
  }
  return 520;
}

export function saveDrawerWidth(width: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DRAWER_WIDTH_STORAGE, String(Math.round(width)));
  } catch {
    // Ignore
  }
}
