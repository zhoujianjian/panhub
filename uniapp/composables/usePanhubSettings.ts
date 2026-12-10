import { ref, type Ref } from "vue";
import {
  DEFAULT_CONCURRENCY,
  DEFAULT_PLUGIN_TIMEOUT_MS,
  DEFAULT_PLUGINS,
  DEFAULT_TG_CHANNELS
} from "../config/defaults";
import { apiRequest } from "../utils/request";
import { getJson, setJson, STORAGE_KEYS } from "../utils/storage";
import type { RuntimeInfo, SearchSource, UserSettings } from "../types/settings";

let settingsSingleton: Ref<UserSettings> | null = null;
let runtimeSingleton: Ref<RuntimeInfo> | null = null;

function clampInt(v: any, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function defaultSettings(runtime?: RuntimeInfo): UserSettings {
  const availablePlugins = Array.isArray(runtime?.availablePlugins) ? runtime!.availablePlugins : [];
  const availableChannels = Array.isArray(runtime?.availableTgChannels) ? runtime!.availableTgChannels : [];
  return {
    // “默认全选”：优先使用服务端下发的 runtime 列表，避免前端默认清单过期导致“新增插件默认没勾上”
    enabledPlugins: availablePlugins.length ? [...availablePlugins] : [...DEFAULT_PLUGINS],
    enabledTgChannels: availableChannels.length ? [...availableChannels] : [...DEFAULT_TG_CHANNELS],
    concurrency: DEFAULT_CONCURRENCY,
    pluginTimeoutMs: DEFAULT_PLUGIN_TIMEOUT_MS,
    source: "all",
    refresh: false
  };
}

function defaultRuntime(): RuntimeInfo {
  return {
    availablePlugins: [...DEFAULT_PLUGINS],
    availableTgChannels: [...DEFAULT_TG_CHANNELS]
  };
}

function normalizeSource(v: any): SearchSource {
  return v === "plugin" || v === "tg" ? v : "all";
}

function normalizeStringArray(v: any): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x) => typeof x === "string")
    .map((x) => x.trim())
    .filter(Boolean);
}

function validateSettings(input: any, runtime: RuntimeInfo): UserSettings {
  const base = defaultSettings(runtime);
  const hasPluginsField = Array.isArray(input?.enabledPlugins);
  const hasChannelsField = Array.isArray(input?.enabledTgChannels);

  const enabledPluginsRaw = normalizeStringArray(input?.enabledPlugins);
  const enabledTgChannelsRaw = normalizeStringArray(input?.enabledTgChannels);

  const availablePlugins = Array.isArray(runtime.availablePlugins) ? runtime.availablePlugins : [];
  const availableChannels = Array.isArray(runtime.availableTgChannels) ? runtime.availableTgChannels : [];

  const enabledPlugins = hasPluginsField ? enabledPluginsRaw : base.enabledPlugins;
  const enabledTgChannels = hasChannelsField ? enabledTgChannelsRaw : base.enabledTgChannels;

  const filteredPlugins =
    availablePlugins.length > 0 ? enabledPlugins.filter((n) => availablePlugins.includes(n)) : enabledPlugins;

  const filteredChannels =
    availableChannels.length > 0
      ? enabledTgChannels.filter((n) => availableChannels.includes(n))
      : enabledTgChannels;

  const out: UserSettings = {
    // 注意：空数组代表“用户明确不选”，不要强行回填默认
    enabledPlugins: filteredPlugins,
    enabledTgChannels: filteredChannels,
    concurrency: clampInt(input?.concurrency, 1, 16, base.concurrency),
    pluginTimeoutMs: clampInt(input?.pluginTimeoutMs, 1000, 60000, base.pluginTimeoutMs),
    source: normalizeSource(input?.source),
    refresh: !!input?.refresh
  };

  // 允许用户只选 TG 或只选插件；但如果两者都空，会导致“没来源可搜”
  if (out.enabledPlugins.length === 0 && out.enabledTgChannels.length === 0) {
    out.enabledPlugins = [...base.enabledPlugins];
  }

  return out;
}

export function usePanhubSettings() {
  if (!runtimeSingleton) runtimeSingleton = ref<RuntimeInfo>(defaultRuntime());
  if (!settingsSingleton) settingsSingleton = ref<UserSettings>(defaultSettings(runtimeSingleton.value));

  const runtime = runtimeSingleton;
  const settings = settingsSingleton;

  function loadAll(): void {
    const savedRuntime = getJson<RuntimeInfo>(STORAGE_KEYS.runtime, defaultRuntime());
    runtime.value = {
      availablePlugins: normalizeStringArray((savedRuntime as any)?.availablePlugins).length
        ? normalizeStringArray((savedRuntime as any)?.availablePlugins)
        : defaultRuntime().availablePlugins,
      availableTgChannels: normalizeStringArray((savedRuntime as any)?.availableTgChannels).length
        ? normalizeStringArray((savedRuntime as any)?.availableTgChannels)
        : defaultRuntime().availableTgChannels
    };

    const savedSettings = getJson<any>(STORAGE_KEYS.settings, null as any);
    settings.value = validateSettings(savedSettings, runtime.value);
  }

  function saveSettings(): void {
    setJson(STORAGE_KEYS.settings, settings.value);
  }

  function resetSettings(): void {
    // 恢复默认时也做“全选”，以 runtime 为准
    settings.value = defaultSettings(runtime.value);
    saveSettings();
  }

  function saveRuntime(): void {
    setJson(STORAGE_KEYS.runtime, runtime.value);
  }

  async function refreshRuntimeFromServer(apiBase: string): Promise<void> {
    if (!apiBase || !apiBase.trim()) return;

    const prevPlugins = Array.isArray(runtime.value.availablePlugins) ? [...runtime.value.availablePlugins] : [];
    const prevChannels = Array.isArray(runtime.value.availableTgChannels) ? [...runtime.value.availableTgChannels] : [];
    const prevAllPluginsSelected = sameSet(settings.value.enabledPlugins, prevPlugins) && prevPlugins.length > 0;
    const prevAllChannelsSelected = sameSet(settings.value.enabledTgChannels, prevChannels) && prevChannels.length > 0;

    const res = await apiRequest<any>({ apiBase, path: "health", method: "GET" });
    const d = res.data || {};
    const plugins = normalizeStringArray(d.plugins);
    const channels = normalizeStringArray(d.channels);

    const nextRuntime: RuntimeInfo = {
      availablePlugins: plugins.length ? plugins : runtime.value.availablePlugins,
      availableTgChannels: channels.length ? channels : runtime.value.availableTgChannels
    };
    runtime.value = nextRuntime;
    saveRuntime();

    // runtime 更新后：
    // 1) 如果用户之前是“全选”，则自动把新增项也加入（保持“默认全选”的体验）
    // 2) 重新校验 settings，过滤掉不存在的项
    if (prevAllPluginsSelected && nextRuntime.availablePlugins.length) {
      settings.value.enabledPlugins = [...nextRuntime.availablePlugins];
    }
    if (prevAllChannelsSelected && nextRuntime.availableTgChannels.length) {
      settings.value.enabledTgChannels = [...nextRuntime.availableTgChannels];
    }

    settings.value = validateSettings(settings.value, runtime.value);
    saveSettings();
  }

  // 初始化：首次调用时加载
  if (settings.value && runtime.value) {
    // no-op
  }

  return {
    settings,
    runtime,
    loadAll,
    saveSettings,
    resetSettings,
    refreshRuntimeFromServer
  };
}

function sameSet(a: string[], b: string[]): boolean {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  if (setA.size !== b.length) return false;
  for (const x of b) if (!setA.has(x)) return false;
  return true;
}
