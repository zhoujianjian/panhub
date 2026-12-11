import type { MergedLinks, GenericResponse, SearchResponse } from "~/server/core/types/models";
import { ALL_PLUGIN_NAMES, PLUGIN_SPEED_ORDER } from "~/config/plugins";
import { extractMergedFromResponse } from "~/utils/extractMergedFromResponse";
import { mergeMergedByType } from "~/utils/mergeMergedByType";

const devLog = (...args: any[]) => {
  if (import.meta.dev) console.log(...args);
};
const devWarn = (...args: any[]) => {
  if (import.meta.dev) console.warn(...args);
};
const devError = (...args: any[]) => {
  if (import.meta.dev) console.error(...args);
};

/* ---------- 本地结果缓存（stale-while-revalidate）----------
 * 同一个词再搜时先用上次结果瞬时渲染，再后台刷新合并：
 * 用户体感 0ms 出结果，代价是最多 30 分钟的数据延迟（链接失效概率很低）。
 */
const SEARCH_CACHE_KEY = "panhub.searchCache.v1";
const SEARCH_CACHE_TTL_MS = 30 * 60 * 1000;
const SEARCH_CACHE_MAX_KEYS = 12;

type SearchCacheEntry = { at: number; merged: MergedLinks };
type SearchCache = Record<string, SearchCacheEntry>;

function readSearchCacheAll(): SearchCache {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(SEARCH_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as SearchCache) : {};
  } catch {
    return {};
  }
}

function readSearchCache(keyword: string): MergedLinks | null {
  const all = readSearchCacheAll();
  const hit = all[keyword];
  if (!hit || !hit.merged) return null;
  if (Date.now() - hit.at > SEARCH_CACHE_TTL_MS) {
    delete all[keyword];
    writeSearchCacheAll(all);
    return null;
  }
  return Object.keys(hit.merged).length > 0 ? hit.merged : null;
}

function writeSearchCacheAll(all: SearchCache): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(SEARCH_CACHE_KEY, JSON.stringify(all));
  } catch {
    // 配额满时清掉缓存，不影响搜索
    try {
      localStorage.removeItem(SEARCH_CACHE_KEY);
    } catch {}
  }
}

function writeSearchCache(keyword: string, merged: MergedLinks): void {
  if (!keyword || Object.keys(merged).length === 0) return;
  const all = readSearchCacheAll();
  all[keyword] = { at: Date.now(), merged };
  // 只保留最近的 N 个关键词
  const keys = Object.keys(all);
  if (keys.length > SEARCH_CACHE_MAX_KEYS) {
    keys
      .sort((a, b) => (all[a]?.at || 0) - (all[b]?.at || 0))
      .slice(0, keys.length - SEARCH_CACHE_MAX_KEYS)
      .forEach((k) => delete all[k]);
  }
  writeSearchCacheAll(all);
}

/** 按源的历史响应速度排序：快的先发，慢的不占槽位 */
function sortPluginsBySpeed(names: string[]): string[] {
  const rank = new Map<string, number>();
  PLUGIN_SPEED_ORDER.forEach((n, i) => rank.set(n, i));
  return [...names].sort(
    (a, b) => (rank.get(a) ?? 500) - (rank.get(b) ?? 500)
  );
}

export interface SearchOptions {
  apiBase: string;
  keyword: string;
  settings: {
    enabledPlugins: string[];
    enabledTgChannels: string[];
    concurrency: number;
    pluginTimeoutMs: number;
  };
  /** 当搜索接口返回 401 时回调（密码门） */
  onAuthRequired?: () => void;
}

export interface SearchState {
  loading: boolean;
  deepLoading: boolean;
  paused: boolean;
  error: string;
  searched: boolean;
  elapsedMs: number;
  /** 第一批结果出现的时间（缓存命中为 0）—— 用户真正感知的「快慢」 */
  firstResultMs: number;
  total: number;
  merged: MergedLinks;
}

export function useSearch() {
  const state = ref<SearchState>({
    loading: false,
    deepLoading: false,
    paused: false,
    error: "",
    searched: false,
    elapsedMs: 0,
    firstResultMs: 0,
    total: 0,
    merged: {},
  });

  const setLoading = (v: boolean) => {
    state.value.loading = v;
  };
  const setDeepLoading = (v: boolean) => {
    state.value.deepLoading = v;
  };
  const setPaused = (v: boolean) => {
    state.value.paused = v;
  };
  const setError = (v: string) => {
    state.value.error = v;
  };
  const setSearched = (v: boolean) => {
    state.value.searched = v;
  };
  const setElapsedMs = (v: number) => {
    state.value.elapsedMs = v;
  };
  const setFirstResultMs = (v: number) => {
    state.value.firstResultMs = v;
  };
  const setTotal = (v: number) => {
    state.value.total = v;
  };
  const setMerged = (v: MergedLinks) => {
    state.value.merged = v;
  };

  let searchSeq = 0;
  /** 本轮搜索的开始时刻，用于在结果陆续回来时实时刷新「用时」 */
  let searchStartAt = 0;
  const activeControllers: AbortController[] = [];
  /** 暂停时已完成的任务数，供 continueSearch 从断点续跑 */
  let pausedAtTaskIndex = 0;
  /** 当前并搜已完成数，暂停时用于记录断点 */
  let parallelCompletedCount = 0;
  /** 是否已记录「首批结果」时间（缓存命中时视为 0ms 立即命中） */
  let firstResultRecorded = false;

  // 取消所有进行中的请求
  function cancelActiveRequests(): void {
    for (const controller of activeControllers) {
      try {
        controller.abort();
      } catch {}
    }
    activeControllers.length = 0;
  }

  // 暂停搜索
  function pauseSearch(): void {
    if (state.value.loading || state.value.deepLoading) {
      setPaused(true);
      pausedAtTaskIndex = parallelCompletedCount;
      cancelActiveRequests();
    }
  }

  // 继续搜索（从暂停处继续，与 performParallelSearch 同一套任务流）
  async function continueSearch(options: SearchOptions): Promise<void> {
    if (!state.value.paused || !state.value.searched) return;

    setPaused(false);
    setDeepLoading(true);

    const startFrom = pausedAtTaskIndex;
    try {
      // 续跑时带上已展示的结果，避免从头合并丢数据
      const finalMerged = await performParallelSearch(
        options,
        searchSeq,
        startFrom,
        state.value.merged || {}
      );
      writeSearchCache(options.keyword, finalMerged);
    } catch (error) {
      // 忽略错误
    } finally {
      pausedAtTaskIndex = 0;
      setDeepLoading(false);
      setLoading(false);
    }
  }
  /** 创建带 AbortController 的搜索任务（插件或 TG 批次） */
  function createSearchTask(
    apiBase: string,
    keyword: string,
    conc: number,
    pluginTimeoutMs: number,
    params: { src: "plugin" | "tg"; plugins?: string; channels?: string },
    label: string,
    shouldSkip: () => boolean,
    onAuthRequired?: () => void
  ): () => Promise<MergedLinks> {
    return async () => {
      if (shouldSkip()) return {};
      const ac = new AbortController();
      activeControllers.push(ac);
      try {
        const extParam = JSON.stringify({ __plugin_timeout_ms: pluginTimeoutMs });
        const q = new URLSearchParams({
          kw: keyword,
          res: "merged_by_type",
          src: params.src,
          conc: String(conc),
          ext: extParam,
        });
        if (params.plugins) q.set("plugins", params.plugins);
        if (params.channels) q.set("channels", params.channels);
        const response = await $fetch<GenericResponse<SearchResponse>>(
          `${apiBase}/search?${q.toString()}`,
          { signal: ac.signal, credentials: "include" } as any
        );
        return extractMergedFromResponse(response.data);
      } catch (error: any) {
        if (error?.name === "AbortError") return {};
        if (error?.statusCode === 401) onAuthRequired?.();
        devWarn(`${label} search failed:`, error);
        return {};
      } finally {
        const idx = activeControllers.indexOf(ac);
        if (idx >= 0) activeControllers.splice(idx, 1);
      }
    };
  }

  // 并发搜索 - 每个源独立请求，支持从 startFromTaskIndex 断点续跑
  async function performParallelSearch(
    options: SearchOptions,
    mySeq: number,
    startFromTaskIndex = 0,
    initialMerged: MergedLinks = {}
  ): Promise<MergedLinks> {
    const { apiBase, keyword, settings } = options;
    const conc = Math.min(16, Math.max(1, Number(settings.concurrency || 10)));

    const enabledPlugins = sortPluginsBySpeed(
      settings.enabledPlugins.filter((n) =>
        ALL_PLUGIN_NAMES.includes(n as any)
      )
    );

    const enabledTgChannels = settings.enabledTgChannels || [];

    if (enabledPlugins.length === 0 && enabledTgChannels.length === 0) {
      setError("请先在设置中选择至少一个搜索来源");
      return initialMerged;
    }

    // 收集所有搜索任务
    const searchTasks: Array<() => Promise<MergedLinks>> = [];

    const shouldSkip = () => mySeq !== searchSeq || state.value.paused;
    const onAuth = options.onAuthRequired;

    // 为每个插件创建独立的搜索任务
    for (const plugin of enabledPlugins) {
      searchTasks.push(
        createSearchTask(
          apiBase,
          keyword,
          conc,
          settings.pluginTimeoutMs,
          { src: "plugin", plugins: plugin },
          `Plugin ${plugin}`,
          shouldSkip,
          onAuth
        )
      );
    }

    // 为 TG 频道创建搜索任务（每批作为一个任务）
    const tgBatchSize = conc;
    for (let i = 0; i < enabledTgChannels.length; i += tgBatchSize) {
      const batch = enabledTgChannels.slice(i, i + tgBatchSize);
      searchTasks.push(
        createSearchTask(
          apiBase,
          keyword,
          conc,
          settings.pluginTimeoutMs,
          { src: "tg", channels: batch.join(",") },
          `TG batch ${Math.floor(i / tgBatchSize)}`,
          shouldSkip,
          onAuth
        )
      );
    }

    // 使用 p-limit 控制并发数
    const pLimit = (await import('p-limit')).default;
    const limit = pLimit(conc);

    // 并发执行所有任务，哪个先返回就立即合并展示，不等待其它
    let currentMerged: MergedLinks = { ...initialMerged };
    /** 首批结果到达后立即结束「加载中」，剩下的用「持续搜索中」表示，避免转圈等到最慢的源 */
    let firstBatchShown = Object.keys(initialMerged).length > 0;

    const tasksToSchedule =
      startFromTaskIndex > 0 ? searchTasks.slice(startFromTaskIndex) : searchTasks;
    const limitedTasks = tasksToSchedule.map((task) => limit(task));

    devLog(
      '[performParallelSearch] 开始执行',
      limitedTasks.length,
      '个任务',
      startFromTaskIndex > 0 ? `(从第 ${startFromTaskIndex + 1} 个续跑)` : ''
    );

    let completedCount = startFromTaskIndex;
    parallelCompletedCount = startFromTaskIndex;

    // 每个任务完成即立刻合并展示，不等其它任务
    const processTask = (result: MergedLinks) => {
      if (mySeq !== searchSeq || state.value.paused) return;
      if (Object.keys(result).length > 0) {
        currentMerged = mergeMergedByType(currentMerged, result);
        setMerged(currentMerged);
        setTotal(
          Object.values(currentMerged).reduce(
            (sum, arr) => sum + (arr?.length || 0),
            0
          )
        );
        // 结果是一批批到的，用时随批次实时刷新，否则全部任务收尾前一直显示 0ms
        if (searchStartAt) {
          setElapsedMs(Math.round(performance.now() - searchStartAt));
        }
        // 首批结果到手就放开加载态，别让用户盯着转圈等 slowest 源
        if (!firstBatchShown) {
          firstBatchShown = true;
          setLoading(false);
          setDeepLoading(true);
        }
        // 记录首批出现时间：这才是用户感知的「快慢」，后面继续补充不影响它
        if (!firstResultRecorded && searchStartAt) {
          firstResultRecorded = true;
          setFirstResultMs(Math.round(performance.now() - searchStartAt));
        }
        devLog('[performParallelSearch] 有数据即展示，当前总数:', Object.values(currentMerged).reduce((s, a) => s + a.length, 0));
      }
      completedCount++;
      parallelCompletedCount = completedCount;
    };

    const wrapped = limitedTasks.map((limitedTask) =>
      limitedTask
        .then((result) => {
          processTask(result);
          return result;
        })
        .catch((err) => {
          devError('[performParallelSearch] 任务错误:', err);
        })
    );

    await Promise.all(wrapped);
    devLog('[performParallelSearch] 所有任务完成');
    return currentMerged;
  }

  // 主搜索函数
  async function performSearch(options: SearchOptions): Promise<void> {
    const { keyword, settings } = options;

    // 验证
    if (!keyword || keyword.trim().length === 0) {
      setError("请输入搜索关键词");
      return;
    }

    const enabledPlugins = settings.enabledPlugins.filter((n) =>
      ALL_PLUGIN_NAMES.includes(n as any)
    );

    if (
      (settings.enabledTgChannels?.length || 0) === 0 &&
      enabledPlugins.length === 0
    ) {
      setError("请先在设置中选择至少一个搜索来源");
      return;
    }

    // iOS Safari 兼容性：确保输入框失去焦点
    if (
      typeof window !== "undefined" &&
      document.activeElement instanceof HTMLInputElement
    ) {
      document.activeElement.blur();
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    // 重置状态
    setError("");
    setSearched(true);
    setElapsedMs(0);
    setFirstResultMs(0);
    setTotal(0);
    setDeepLoading(false);
    firstResultRecorded = false;

    // 命中本地缓存：先用上次结果秒出，再后台刷新合并（stale-while-revalidate）
    const cachedMerged = readSearchCache(keyword);
    if (cachedMerged) {
      setMerged(cachedMerged);
      setTotal(
        Object.values(cachedMerged).reduce(
          (sum, arr) => sum + (arr?.length || 0),
          0
        )
      );
      // 缓存即命中 → 用户感知 0ms 出结果
      firstResultRecorded = true;
      setFirstResultMs(0);
      setLoading(false);
      setDeepLoading(true);
    } else {
      setMerged({});
      setLoading(true);
    }

    const mySeq = ++searchSeq;
    const start = performance.now();
    searchStartAt = start;

    try {
      // 并行搜索 - 每个源独立请求，实时更新
      const finalMerged = await performParallelSearch(
        options,
        mySeq,
        0,
        cachedMerged || {}
      );
      if (mySeq !== searchSeq) return;
      // 只缓存本轮的真实结果（含缓存的并集），下次可秒出
      writeSearchCache(keyword, finalMerged);
    } catch (error: any) {
      setError(error?.data?.message || error?.message || "请求失败");
    } finally {
      setElapsedMs(Math.round(performance.now() - start));
      // 如果暂停了，保持 loading 状态，只取消 deepLoading
      if (!state.value.paused) {
        setLoading(false);
      }
      setDeepLoading(false);
    }
  }

  // 重置搜索
  function resetSearch(): void {
    cancelActiveRequests();
    searchSeq++;
    setLoading(false);
    setDeepLoading(false);
    setPaused(false);
    setError("");
    setSearched(false);
    searchStartAt = 0;
    firstResultRecorded = false;
    setElapsedMs(0);
    setFirstResultMs(0);
    setTotal(0);
    setMerged({});
  }

  // 复制链接
  async function copyLink(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
    } catch (error) {
      // 忽略复制失败
    }
  }

  // 响应式状态
  const loading = computed(() => state.value.loading);
  const deepLoading = computed(() => state.value.deepLoading);
  const paused = computed(() => state.value.paused);
  const error = computed(() => state.value.error);
  const searched = computed(() => state.value.searched);
  const elapsedMs = computed(() => state.value.elapsedMs);
  const firstResultMs = computed(() => state.value.firstResultMs);
  const total = computed(() => state.value.total);
  const merged = computed(() => state.value.merged);
  const hasResults = computed(() => Object.keys(state.value.merged).length > 0);

  return {
    state,
    loading,
    deepLoading,
    paused,
    error,
    searched,
    elapsedMs,
    firstResultMs,
    total,
    merged,
    hasResults,
    performSearch,
    resetSearch,
    copyLink,
    cancelActiveRequests,
    pauseSearch,
    continueSearch,
  };
}
