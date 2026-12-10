<template>
  <view class="container">
    <view class="card hero">
      <view v-if="!searched" class="brand-row">
        <text class="brand-name">找资料，一个框就够</text>
        <text class="brand-tag">课程、模板、论文与办公素材</text>
      </view>

      <view class="search-bar">
        <input
          class="search-input"
          type="text"
          v-model="kw"
          confirm-type="search"
          placeholder="输入关键词，如 线性代数"
          placeholder-style="color:#9ca3af"
          @confirm="onSearch" />
        <view class="search-btn" :class="{ busy: loading }" @click="onSearch">
          {{ loading ? "检索中" : "搜索" }}
        </view>
      </view>

      <view class="hero-foot">
        <text class="hero-note">
          {{ searched ? "点任意一条即可复制链接" : "仅索引公开页面，不存储、不转存文件" }}
        </text>
        <view class="hero-foot-right">
          <text v-if="loading" class="hero-link" @click="cancelSearch">取消</text>
          <template v-else-if="searched">
            <text class="hero-count">{{ total }} 条</text>
            <text class="hero-link" @click="resetSearch">清空</text>
          </template>
        </view>
      </view>

      <view v-if="locked" class="notice">搜索已上锁，需要先解锁</view>
      <view v-if="error" class="error-text">{{ error }}</view>
      <view v-if="clientConfig.announcement" class="notice">{{ clientConfig.announcement }}</view>
      <view v-if="showDevInfo" class="dev-row">
        <text class="muted">
          <text v-if="clientConfig.featureFlags.allowUserPickSources">来源 {{ sourceLabel }} · </text>
          并发 {{ settings.concurrency }} · 超时 {{ settings.pluginTimeoutMs }}ms
          <text v-if="settings.refresh"> · 强刷</text>
        </text>
      </view>
    </view>

    <view v-if="showHomeBlocks" class="card block my-card" @click="goResources">
      <view class="my-card-top">
        <text class="my-badge">我的资源</text>
        <text class="my-count">{{ myTotal }} 条已收录</text>
      </view>
      <text class="my-title">自己网盘里的资料，搜索时优先出现</text>
      <text class="my-desc">启蒙动画、课程教程、音乐影视…点这里随时更新清单</text>
      <view class="my-card-foot">
        <text class="my-link">管理我的资源 ›</text>
        <text class="my-link secondary" @click.stop="goParseTab">视频解析 ›</text>
      </view>
    </view>

    <view v-if="showHomeBlocks" class="card block">
      <view class="block-head">
        <text class="block-title">热门主题</text>
        <text class="block-more" @click="rotateTopics">换一批 ›</text>
      </view>
      <view class="topic-wrap">
        <view v-for="t in visibleTopics" :key="t" class="topic" @click="quickSearch(t)">{{ t }}</view>
      </view>
    </view>

    <view v-if="showHomeBlocks && history.length > 0" class="card block">
      <view class="block-head">
        <text class="block-title">最近搜索</text>
        <text class="block-more" @click="clearHistory">清空</text>
      </view>
      <scroll-view class="history-scroll" scroll-x :show-scrollbar="false">
        <view class="history-row">
          <view
            v-for="term in history"
            :key="term"
            class="history-chip"
            @click="quickSearch(term)">
            {{ term }}
          </view>
        </view>
      </scroll-view>
    </view>

    <view v-if="platformFilters.length > 0" id="result-anchor" class="card block">
      <view class="filter-row">
        <scroll-view class="filter-scroll" scroll-x :show-scrollbar="false">
          <view class="filter-inner">
            <view
              class="chip"
              :class="{ active: filterPlatform === 'all' }"
              @click="filterPlatform = 'all'">
              全部
            </view>
            <view
              v-for="p in platformFilters"
              :key="p"
              class="chip"
              :class="{ active: filterPlatform === p }"
              @click="filterPlatform = p">
              {{ platformName(p) }}
            </view>
          </view>
        </scroll-view>
        <picker :range="sortLabels" :value="sortIndex" @change="onSortChange">
          <view class="sort-chip">{{ sortLabels[sortIndex] }}</view>
        </picker>
      </view>
    </view>

    <view v-for="group in visibleGroups" :key="group.type" class="card block">
      <view v-if="group.type === 'mine'" class="mine-banner">
        <text class="mine-banner-icon">★</text>
        <text class="mine-banner-text">来自我的资源库 · 优先展示</text>
        <text class="mine-banner-count">{{ group.items.length }} 条</text>
      </view>
      <view class="group-head">
        <view class="group-left">
          <image class="group-icon" :src="group.icon" mode="aspectFit" />
          <text class="group-name">{{ group.name }}</text>
          <text class="group-count">{{ group.items.length }}</text>
        </view>
        <view class="dot" :style="{ background: group.color }" />
      </view>

      <view class="items">
        <view
          v-for="(item, idx) in group.visibleItems"
          :key="item.url + ':' + idx"
          class="item"
          :class="{ 'mine-item': group.type === 'mine' }"
          @click="copyItem(item)">
          <text v-if="group.type === 'mine'" class="mine-tag">我的网盘 · 直取</text>
          <text class="item-note">{{ item.note || "未命名条目" }}</text>
          <view class="item-meta">
            <text class="item-url">{{ displayLinkText(item.url) }}</text>
            <text v-if="item.datetime" class="item-time">{{ formatTime(item.datetime) }}</text>
          </view>
          <view class="item-foot">
            <view class="item-tags">
              <text v-if="item.password" class="item-pwd" @click.stop="copy(item.password)">
                提取码 {{ item.password }}
              </text>
              <text v-else-if="item.source" class="item-src">来源 {{ item.source }}</text>
            </view>
            <view class="copy-btn" :class="{ done: copiedKey === item.url }">
              <text class="copy-btn-text">{{ copiedKey === item.url ? "已复制" : "复制链接" }}</text>
            </view>
          </view>
        </view>
      </view>

      <view v-if="group.items.length > initialVisible" class="more-row">
        <view class="more-btn" @click="toggleGroup(group.type)">
          {{ expandedSet.has(group.type) ? "收起" : `展开另外 ${group.items.length - initialVisible} 条` }}
        </view>
      </view>
    </view>

    <view v-if="searched && visibleGroups.length === 0 && !loading" class="card block empty">
      <text class="empty-title">没有找到匹配结果</text>
      <text class="empty-desc">换个更具体的说法，或试试英文、简称；也可以点上面的主题词再试一次。</text>
    </view>

    <view class="footer-note">索引自第三方公开页面，请自行核实内容与权利归属。</view>

    <!-- 微信小程序：Banner 广告位（可选） -->
    <!-- #ifdef MP-WEIXIN -->
    <view
      v-if="clientConfig.ads.weixinBannerUnitId"
      class="card"
      style="margin-top: 18rpx; padding: 0;">
      <ad :unit-id="clientConfig.ads.weixinBannerUnitId"></ad>
    </view>
    <!-- #endif -->
  </view>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { onLoad, onShow, onShareAppMessage, onShareTimeline } from "@dcloudio/uni-app";
import { fetchAuthStatus } from "../../api/auth";
import { recordHotSearch } from "../../api/hot";
import { searchMergedByTypeWithHandle } from "../../api/search";
import type { MergedLinkItem, MergedLinks } from "../../types/api";
import type { SearchSource } from "../../types/settings";
import { usePanhubSettings } from "../../composables/usePanhubSettings";
import { useClientConfig } from "../../composables/useClientConfig";
import { platformColor, platformIcon, platformName, normalizePlatform } from "../../utils/platform";
import { getJson, getString, setJson, setString, STORAGE_KEYS } from "../../utils/storage";
import { isDevMode } from "../../utils/env";
import { getMyResourceStats, mergeMyResourcesFirst } from "../../utils/myResources";
import {
  isMiniappBlockedSearchTerm,
  isMiniappDisplayableTerm,
  maskLinkForDisplay,
} from "../../utils/miniappSafety";

function normalizePlatformType(type: string): string {
  return normalizePlatform(type || "");
}

const kw = ref("");
const loading = ref(false);
const searched = ref(false);
const error = ref("");
const locked = ref(false);
const elapsedMs = ref(0);
const total = ref(0);
const merged = ref<MergedLinks>({});

const history = ref<string[]>([]);

const apiBase = ref("");

/**
 * 首屏展示的主题词：固定白名单，不拉服务端热词。
 * 服务端热词来自全网搜索，容易混入影视、小说类关键词，是审核最容易判成「资源站」的地方。
 */
const HOT_TOPICS = [
  "高等数学",
  "线性代数",
  "概率论",
  "英语四级",
  "英语六级",
  "计算机二级",
  "教资笔试",
  "公考申论",
  "考研政治",
  "数据结构",
  "Python 基础",
  "Excel 教程",
  "PPT 模板",
  "简历模板",
  "面试技巧",
  "学术论文",
];

/** 我的资源库条数：首屏卡片展示，随本地导入实时更新 */
const myTotal = ref(0);
function refreshMyResourceCount() {
  try {
    myTotal.value = getMyResourceStats().displayable;
  } catch {}
}

/** 主题词一屏 8 个，点「换一批」往后轮换 */
const TOPIC_PAGE = 6;
const topicOffset = ref(0);
const visibleTopics = computed(() => {
  const n = HOT_TOPICS.length;
  const out: string[] = [];
  for (let i = 0; i < Math.min(TOPIC_PAGE, n); i++) {
    out.push(HOT_TOPICS[(topicOffset.value + i) % n]!);
  }
  return out;
});

function rotateTopics() {
  topicOffset.value = (topicOffset.value + TOPIC_PAGE) % HOT_TOPICS.length;
}

type ShareOutcome = "none" | "results" | "empty" | "error";

const shareSnapshot = ref<{ term: string; outcome: ShareOutcome; total: number }>({
  term: "",
  outcome: "none",
  total: 0,
});

const showDevInfo = computed(() => isDevMode());

/** 搜索后折叠首屏的工具/主题/历史，让结果紧贴搜索框 */
const showHomeBlocks = computed(() => !searched.value);

/** 记录刚复制成功的条目，按钮短暂变「已复制」作为反馈 */
const copiedKey = ref("");
let copiedTimer: ReturnType<typeof setTimeout> | null = null;

function copyItem(item: { url?: string }) {
  const url = String(item?.url || "");
  if (!url) return;
  copy(url);
  copiedKey.value = url;
  if (copiedTimer) clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copiedKey.value = "";
    copiedTimer = null;
  }, 1600);
}

/** 结果出现后把页面滚到筛选条，避免用户以为没搜到 */
async function scrollToResults() {
  await nextTick();
  setTimeout(() => {
    uni.pageScrollTo({
      selector: "#result-anchor",
      duration: 240,
      fail: () => {
        uni.pageScrollTo({ scrollTop: 260, duration: 240, fail: () => {} });
      },
    } as any);
  }, 60);
}

function resetSearch() {
  searched.value = false;
  merged.value = {};
  total.value = 0;
  error.value = "";
  filterPlatform.value = "all";
  expandedSet.value = new Set();
  kw.value = "";
  uni.pageScrollTo({ scrollTop: 0, duration: 220, fail: () => {} });
}

const { settings, loadAll, saveSettings } = usePanhubSettings();
const {
  clientConfig,
  loadFromStorage: loadClientConfig,
  refreshFromServer: refreshClientConfig,
  getEffectiveApiBase,
} = useClientConfig();

const initialVisible = 3;
const expandedSet = ref<Set<string>>(new Set());
const filterPlatform = ref<string>("all");
const activeAbort = ref<null | (() => void)>(null);

const sortLabels = ["默认排序", "最新发布", "最早发布", "名称 A→Z", "名称 Z→A"];
const sortIndex = ref(0);

function getSharePath(): string {
  const term = (kw.value || "").trim();
  if (!term) return "/pages/index/index";
  return `/pages/index/index?kw=${encodeURIComponent(term)}`;
}

function getShareTitle(): string {
  const term = (kw.value || "").trim();
  const snap = shareSnapshot.value;
  const fallback = "盘搜｜公开链接整理与学习办公检索";
  if (!term) return fallback;
  if (snap.term !== term) {
    return `盘搜｜检索「${term}」相关公开信息`;
  }
  if (snap.outcome === "results" && snap.total > 0) {
    return `盘搜｜「${term}」已整理 ${snap.total} 条公开信息`;
  }
  if (snap.outcome === "results") {
    return `盘搜｜「${term}」检索有结果，点进查看`;
  }
  if (snap.outcome === "empty") {
    return `盘搜｜「${term}」暂无可展示结果，换关键词再试`;
  }
  if (snap.outcome === "error") {
    return `盘搜｜「${term}」检索未成功，请稍后再试`;
  }
  return `盘搜｜检索「${term}」相关公开信息`;
}

const sortType = computed(() => {
  switch (sortIndex.value) {
    case 1:
      return "date-desc";
    case 2:
      return "date-asc";
    case 3:
      return "name-asc";
    case 4:
      return "name-desc";
    default:
      return "default";
  }
});

const sourceLabel = computed(() => {
  const s: SearchSource = settings.value.source || "all";
  return s === "plugin" ? "插件" : s === "tg" ? "TG" : "全部";
});

function normalizeSourceByFlags() {
  // 运营/合规开关：禁用 TG 时，避免 UI 显示为 TG 但实际被强制走插件
  if (!clientConfig.value.featureFlags.enableTg && settings.value.source === "tg") {
    settings.value.source = "plugin";
    saveSettings();
  }
}

function loadConfig() {
  apiBase.value = getEffectiveApiBase();
  if (isDevMode()) {
    try {
      // eslint-disable-next-line no-console
      console.log("[panhub-uni] apiBase =", apiBase.value);
    } catch {}
  }
}

function loadHistory() {
  const list = getJson<string[]>(STORAGE_KEYS.history, []);
  history.value = Array.isArray(list) ? list.filter(isMiniappDisplayableTerm).slice(0, 20) : [];
}

function pushHistory(term: string) {
  const t = (term || "").trim();
  if (!t) return;
  if (!isMiniappDisplayableTerm(t)) return;
  const next = [t, ...history.value.filter((x) => x !== t)].slice(0, 20);
  history.value = next;
  setJson(STORAGE_KEYS.history, next);
}

function clearHistory() {
  history.value = [];
  setJson(STORAGE_KEYS.history, []);
}

function ensureApiBase(): string | null {
  const base = (apiBase.value || "").trim();
  if (!base) {
    uni.showToast({ title: "接口地址未配置", icon: "none" });
    return null;
  }
  return base;
}

async function refreshAuthStatus() {
  const base = ensureApiBase();
  if (!base) return;
  try {
    const st = await fetchAuthStatus(base);
    locked.value = !!st.locked;
  } catch {
    // ignore
  }
}

function normalizeSearchSettings() {
  // 防止用户把两个来源都清空导致无法搜索
  if (
    (settings.value.enabledPlugins?.length || 0) === 0 &&
    (settings.value.enabledTgChannels?.length || 0) === 0
  ) {
    settings.value.source = "plugin";
  }
}

async function onSearch() {
  const base = ensureApiBase();
  if (!base) return;

  normalizeSearchSettings();

  if (locked.value) {
    uni.showToast({ title: "搜索已上锁", icon: "none" });
    return;
  }

  const term = (kw.value || "").trim();
  if (!term) {
    error.value = "请输入关键词";
    return;
  }

  if (isMiniappBlockedSearchTerm(term)) {
    searched.value = true;
    error.value = "该关键词不支持在小程序中展示，请改搜学习、办公或公开资料主题";
    merged.value = {};
    total.value = 0;
    shareSnapshot.value = { term, outcome: "empty", total: 0 };
    return;
  }

  loading.value = true;
  searched.value = true;
  error.value = "";
  elapsedMs.value = 0;
  total.value = 0;
  merged.value = {};
  expandedSet.value = new Set();
  filterPlatform.value = "all";
  activeAbort.value = null;

  const start = Date.now();
  try {
    const allowPick = !!clientConfig.value.featureFlags.allowUserPickSources;
    let src: SearchSource = allowPick
      ? settings.value.source || "all"
      : clientConfig.value.featureFlags.enableTg
        ? "all"
        : "plugin";

    // enableTg=false 时，无论用户怎么选，都只允许走插件来源
    if (!clientConfig.value.featureFlags.enableTg && src !== "plugin") src = "plugin";
    const handle = searchMergedByTypeWithHandle(base, {
      kw: term,
      src,
      conc: settings.value.concurrency,
      pluginTimeoutMs: settings.value.pluginTimeoutMs,
      refresh: !!settings.value.refresh,
      miniappSafe: true,
      // 运营模式（allowUserPickSources=false）下不传 plugins/channels，让服务端使用默认配置
      plugins:
        allowPick && src !== "tg" ? settings.value.enabledPlugins : undefined,
      channels:
        allowPick && src !== "plugin" ? settings.value.enabledTgChannels : undefined
    });
    activeAbort.value = handle.abort;
    const respRaw: any = await handle.promise;
    // 兼容两种返回：
    // 1) 直接业务体 { code, message, data }
    // 2) request 包裹体 { statusCode, headers, data: { code, message, data } }
    const payloadCandidate =
      respRaw &&
      typeof respRaw === "object" &&
      "statusCode" in respRaw &&
      "data" in respRaw
        ? respRaw.data
        : respRaw;
    const resp: any =
      typeof payloadCandidate === "string"
        ? (() => {
            try {
              return JSON.parse(payloadCandidate);
            } catch {
              return { code: -1, message: "invalid response" };
            }
          })()
        : payloadCandidate || {};

    const codeNum =
      typeof resp.code === "number"
        ? resp.code
        : typeof resp.code === "string"
          ? Number(resp.code)
          : NaN;
    const mergedByType = (resp?.data?.merged_by_type || resp?.merged_by_type || {}) as MergedLinks;
    const hasMerged =
      mergedByType &&
      typeof mergedByType === "object" &&
      Object.keys(mergedByType).length > 0;

    // 小程序端偶发返回体类型不稳定：只要包含 merged_by_type，就按成功处理
    if (!(codeNum === 0 || hasMerged)) {
      error.value = String(resp?.message || "请求失败");
      shareSnapshot.value = { term, outcome: "error", total: 0 };
      return;
    }

    // 自有资源优先：把命中项作为独立分组插到最前，接口返回的分组一条不动
    merged.value = mergeMyResourcesFirst(mergedByType || {}, term);
    // 默认展开所有平台，避免用户误以为“结果没显示全”
    expandedSet.value = new Set(
      Object.keys(merged.value || {}).map((k) => normalizePlatformType(k))
    );
    const totalFromResp = Number(resp?.data?.total ?? resp?.total ?? 0);
    const mineCount = Array.isArray(merged.value.mine) ? merged.value.mine.length : 0;
    total.value = (Number.isFinite(totalFromResp) ? totalFromResp : 0) + mineCount;
    let linkTotal = 0;
    for (const k of Object.keys(merged.value || {})) {
      const arr = (merged.value as Record<string, unknown>)[k];
      if (Array.isArray(arr)) linkTotal += arr.length;
    }
    shareSnapshot.value = {
      term,
      outcome: linkTotal > 0 ? "results" : "empty",
      total: linkTotal,
    };
    pushHistory(term);
    recordHotSearch(base, term);
  } catch (e: any) {
    if (e?.name === "AbortError") {
      uni.showToast({ title: "已取消", icon: "none", duration: 800 });
      return;
    }
    shareSnapshot.value = {
      term: (kw.value || "").trim(),
      outcome: "error",
      total: 0,
    };
    const msg = e?.data?.message || e?.message || "请求失败";
    error.value = msg;
    // 401：需要解锁
    if (e?.statusCode === 401 || String(msg).includes("locked")) {
      locked.value = true;
      uni.showToast({ title: "服务端开启了搜索密码", icon: "none" });
    }
  } finally {
    activeAbort.value = null;
    elapsedMs.value = Date.now() - start;
    loading.value = false;
    if (shareSnapshot.value.outcome === "results") {
      scrollToResults();
    }
  }
}

function cancelSearch() {
  try {
    activeAbort.value?.();
  } catch {}
}

function quickSearch(term: string) {
  kw.value = term;
  onSearch();
}

function goResources() {
  uni.navigateTo({ url: "/pages/mine/resources/index" });
}

function goParseTab() {
  uni.switchTab({ url: "/pages/tool/parse/index" });
}

function copy(text: string) {
  const v = String(text || "");
  if (!v) return;
  uni.setClipboardData({
    data: v,
    success: () => {
      uni.showToast({ title: "已复制", icon: "success", duration: 1000 });
    }
  });
}

function shortUrl(url: string): string {
  const u = String(url || "");
  if (u.length <= 46) return u;
  return `${u.slice(0, 28)}...${u.slice(-14)}`;
}

function displayLinkText(url: string): string {
  return shortUrl(maskLinkForDisplay(url));
}

function formatTime(s: string): string {
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function toTimestamp(s?: string): number {
  if (!s) return 0;
  const t = new Date(s).getTime();
  return Number.isFinite(t) ? t : 0;
}

function compareName(a?: string, b?: string): number {
  return String(a || "").localeCompare(String(b || ""), "zh-Hans-CN-u-co-pinyin");
}

function sortItems(items: MergedLinkItem[]): MergedLinkItem[] {
  const type = sortType.value;
  const copy = [...items];
  if (type === "date-desc") {
    copy.sort((x, y) => toTimestamp(y.datetime) - toTimestamp(x.datetime));
  } else if (type === "date-asc") {
    copy.sort((x, y) => toTimestamp(x.datetime) - toTimestamp(y.datetime));
  } else if (type === "name-asc") {
    copy.sort((x, y) => compareName(x.note, y.note));
  } else if (type === "name-desc") {
    copy.sort((x, y) => compareName(y.note, x.note));
  }
  return copy;
}

type Group = {
  type: string;
  name: string;
  color: string;
  icon: string;
  items: MergedLinkItem[];
  visibleItems: MergedLinkItem[];
};

const allGroups = computed<Group[]>(() => {
  const list: Group[] = [];
  const m = merged.value || {};
  for (const [type, items] of Object.entries(m)) {
    const t = normalizePlatform(type);
    if (!Array.isArray(items) || items.length === 0) continue;
    const sorted = sortItems(items as MergedLinkItem[]);
    const expanded = expandedSet.value.has(t);
    const visibleItems = expanded ? sorted : sorted.slice(0, initialVisible);
    list.push({
      type: t,
      name: platformName(t),
      color: platformColor(t),
      icon: platformIcon(t),
      items: sorted,
      visibleItems
    });
  }
  list.sort((a, b) => {
    // 我的资源库固定置顶，其余仍按条数排序
    if (a.type === "mine" && b.type !== "mine") return -1;
    if (b.type === "mine" && a.type !== "mine") return 1;
    return b.items.length - a.items.length;
  });
  return list;
});

const platformFilters = computed(() => {
  const set = new Set<string>();
  for (const g of allGroups.value) set.add(g.type);
  return Array.from(set);
});

const visibleGroups = computed(() => {
  if (filterPlatform.value === "all") return allGroups.value;
  return allGroups.value.filter((g) => g.type === filterPlatform.value);
});

function toggleGroup(type: string) {
  const set = new Set(expandedSet.value);
  if (set.has(type)) set.delete(type);
  else set.add(type);
  expandedSet.value = set;
}

function onSortChange(e: any) {
  const idx = Number(e?.detail?.value || 0);
  sortIndex.value = Math.max(0, Math.min(sortLabels.length - 1, idx));
}

onMounted(async () => {
  loadClientConfig();
  loadAll();
  loadConfig();
  loadHistory();
  refreshMyResourceCount();
  normalizeSourceByFlags();
  refreshClientConfig().catch(() => {});
  await refreshAuthStatus();
});

onLoad((query) => {
  const q = (query as any)?.kw;
  if (typeof q === "string" && q.trim()) {
    try {
      kw.value = decodeURIComponent(q);
    } catch {
      kw.value = q;
    }
  }
});

onShow(async () => {
  loadClientConfig();
  loadAll();
  loadConfig();
  loadHistory();
  refreshMyResourceCount();
  normalizeSourceByFlags();
  refreshClientConfig().catch(() => {});
  await refreshAuthStatus();

  // 从发现页/我的页跨 tab 跳转过来时，自动执行一次搜索
  const pending = getString(STORAGE_KEYS.pendingSearchTerm, "").trim();
  if (pending) {
    setString(STORAGE_KEYS.pendingSearchTerm, "");
    quickSearch(pending);
  }
});

onShareAppMessage(() => {
  return {
    title: getShareTitle(),
    path: getSharePath(),
  };
});

onShareTimeline(() => {
  const term = (kw.value || "").trim();
  return {
    title: getShareTitle(),
    query: term ? `kw=${encodeURIComponent(term)}` : "",
  };
});
</script>

<style scoped lang="scss">
.block {
  margin-top: 20rpx;
}

.block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.block-title {
  font-size: 27rpx;
  font-weight: 600;
  color: #111827;
  letter-spacing: 0.02em;
}

.block-more {
  font-size: 22rpx;
  color: #9ca3af;
}

/* ---------- 头部与搜索 ---------- */
.hero {
  padding-top: 28rpx;
  background: linear-gradient(180deg, #eff4ff 0%, #ffffff 62%);
}

.brand-row {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.brand-name {
  font-size: 32rpx;
  font-weight: 700;
  letter-spacing: 0.01em;
  color: #111827;
}

.brand-tag {
  font-size: 22rpx;
  color: #8b93a1;
}

.search-bar {
  margin-top: 24rpx;
  height: 96rpx;
  display: flex;
  align-items: center;
  padding: 0 8rpx 0 26rpx;
  background: #f4f5f8;
  border-radius: 24rpx;
}

.search-input {
  flex: 1;
  height: 100%;
  font-size: 28rpx;
  color: #111827;
}

.search-btn {
  flex-shrink: 0;
  height: 78rpx;
  min-width: 128rpx;
  padding: 0 30rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 20rpx;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  box-shadow: 0 4rpx 10rpx rgba(37, 99, 235, 0.22);
  color: #ffffff;
  font-size: 28rpx;
  font-weight: 600;
}

.search-btn.busy {
  opacity: 0.65;
}

.hero-foot {
  margin-top: 18rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}

.hero-note {
  font-size: 21rpx;
  color: #b0b5bd;
}

.hero-link {
  font-size: 22rpx;
  color: #2563eb;
}

.hero-foot-right {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 18rpx;
}

.hero-count {
  font-size: 22rpx;
  color: #9ca3af;
}

.notice {
  margin-top: 16rpx;
  padding: 14rpx 18rpx;
  border-radius: 16rpx;
  background: rgba(37, 99, 235, 0.06);
  font-size: 23rpx;
  color: #374151;
  line-height: 1.5;
}

.error-text {
  margin-top: 16rpx;
  font-size: 24rpx;
  color: #dc2626;
  line-height: 1.5;
}

.dev-row {
  margin-top: 12rpx;
  font-size: 21rpx;
}

/* ---------- 我的资源入口 ---------- */
.my-card {
  background: linear-gradient(135deg, #fffbeb 0%, #ffffff 72%);
  border: 1px solid rgba(245, 158, 11, 0.22);
}

.my-card-top {
  display: flex;
  align-items: center;
  gap: 14rpx;
}

.my-badge {
  padding: 6rpx 16rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  box-shadow: 0 4rpx 10rpx rgba(234, 88, 12, 0.22);
  color: #ffffff;
  font-size: 21rpx;
  font-weight: 600;
}

.my-count {
  font-size: 22rpx;
  color: #b45309;
}

.my-title {
  display: block;
  margin-top: 18rpx;
  font-size: 28rpx;
  font-weight: 600;
  color: #111827;
}

.my-desc {
  display: block;
  margin-top: 8rpx;
  font-size: 22rpx;
  color: #8b93a1;
  line-height: 1.6;
}

.my-card-foot {
  margin-top: 20rpx;
  display: flex;
  align-items: center;
  gap: 28rpx;
}

.my-link {
  font-size: 23rpx;
  color: #b45309;
  font-weight: 600;
}

.my-link.secondary {
  color: #6b7280;
  font-weight: 400;
}

/* ---------- 自有资源结果置顶 ---------- */
.mine-banner {
  margin: -4rpx 0 20rpx;
  padding: 16rpx 20rpx;
  border-radius: 16rpx;
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.14), rgba(234, 88, 12, 0.06));
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.mine-banner-icon {
  font-size: 26rpx;
  color: #ea580c;
}

.mine-banner-text {
  flex: 1;
  font-size: 23rpx;
  color: #b45309;
  font-weight: 600;
}

.mine-banner-count {
  font-size: 21rpx;
  color: #d97706;
}

.mine-item {
  padding-left: 20rpx;
  border-left: 6rpx solid #f59e0b;
  background: rgba(245, 158, 11, 0.035);
}

.mine-tag {
  display: inline-block;
  margin-bottom: 10rpx;
  padding: 6rpx 16rpx;
  border-radius: 10rpx;
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  color: #ffffff;
  font-size: 20rpx;
  font-weight: 600;
}

/* ---------- 主题 ---------- */
.topic-wrap {
  margin-top: 22rpx;
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx;
}

/* 三列定宽：八条主题词不会出现参差的半行 */
.topic {
  flex: 0 0 calc((100% - 28rpx) / 3);
  text-align: center;
  padding: 16rpx 0;
  border-radius: 16rpx;
  background: rgba(37, 99, 235, 0.06);
  color: #1d4ed8;
  font-size: 23rpx;
}

/* ---------- 最近搜索 ---------- */
.history-scroll {
  margin-top: 22rpx;
  width: 100%;
  white-space: nowrap;
}

.history-row {
  display: flex;
  gap: 14rpx;
}

.history-chip {
  flex-shrink: 0;
  padding: 12rpx 24rpx;
  border-radius: 999rpx;
  border: 1px solid rgba(17, 24, 39, 0.08);
  background: #fafafa;
  color: #4b5563;
  font-size: 24rpx;
}

/* ---------- 筛选 ---------- */
.filter-row {
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.filter-scroll {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}

.filter-inner {
  display: flex;
  gap: 12rpx;
  padding-right: 6rpx;
}

.chip {
  flex-shrink: 0;
  padding: 12rpx 26rpx;
  border-radius: 999rpx;
  background: #f4f5f8;
  color: #4b5563;
  font-size: 24rpx;
}

.chip.active {
  background: #2563eb;
  color: #ffffff;
  font-weight: 500;
}

.sort-chip {
  flex-shrink: 0;
  padding: 12rpx 22rpx;
  border-radius: 999rpx;
  border: 1px solid rgba(17, 24, 39, 0.1);
  color: #6b7280;
  font-size: 22rpx;
}

/* ---------- 结果 ---------- */
.group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 18rpx;
  border-bottom: 1px solid rgba(17, 24, 39, 0.06);
}

.group-left {
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.group-icon {
  width: 36rpx;
  height: 36rpx;
}

.group-name {
  font-size: 28rpx;
  font-weight: 600;
  color: #111827;
}

.group-count {
  font-size: 21rpx;
  color: #9ca3af;
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  background: rgba(17, 24, 39, 0.05);
}

.dot {
  width: 12rpx;
  height: 12rpx;
  border-radius: 999rpx;
}

.items {
  display: flex;
  flex-direction: column;
}

.item {
  padding: 24rpx 0;
  border-bottom: 1px dashed rgba(17, 24, 39, 0.08);
}

/* 整条可点：给出按压反馈，避免用户以为只有小按钮能点 */
.item:active {
  background: rgba(37, 99, 235, 0.04);
}

.item:last-child {
  border-bottom: none;
  padding-bottom: 6rpx;
}

.item-note {
  display: block;
  font-size: 27rpx;
  font-weight: 500;
  color: #111827;
  line-height: 1.5;
}

.item-meta {
  margin-top: 8rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}

.item-url {
  font-size: 22rpx;
  color: #9ca3af;
}

.item-time {
  flex-shrink: 0;
  font-size: 21rpx;
  color: #b0b5bd;
}

.item-foot {
  margin-top: 18rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20rpx;
}

.item-tags {
  flex: 1;
  min-width: 0;
}

.item-pwd {
  display: inline-block;
  padding: 8rpx 18rpx;
  border-radius: 10rpx;
  background: rgba(180, 83, 9, 0.08);
  font-size: 22rpx;
  color: #b45309;
}

.item-src {
  font-size: 21rpx;
  color: #b0b5bd;
}

/* 复制区：整块可点，不再是角落里的小胶囊 */
.copy-btn {
  flex-shrink: 0;
  min-width: 220rpx;
  height: 68rpx;
  padding: 0 32rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 16rpx;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  box-shadow: 0 4rpx 10rpx rgba(37, 99, 235, 0.2);
  transition: opacity 0.15s ease;
}

.copy-btn:active {
  opacity: 0.78;
}

.copy-btn.done {
  background: #10b981;
  box-shadow: 0 4rpx 10rpx rgba(16, 185, 129, 0.22);
}

.copy-btn-text {
  font-size: 26rpx;
  font-weight: 500;
  color: #ffffff;
  letter-spacing: 0.02em;
}

.more-row {
  margin-top: 18rpx;
}

.more-btn {
  padding: 18rpx 0;
  border-radius: 16rpx;
  background: rgba(37, 99, 235, 0.05);
  color: #2563eb;
  font-size: 23rpx;
  text-align: center;
}

/* ---------- 空态与页脚 ---------- */
.empty {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.empty-title {
  font-size: 27rpx;
  font-weight: 600;
  color: #111827;
}

.empty-desc {
  font-size: 23rpx;
  color: #9ca3af;
  line-height: 1.6;
}

.footer-note {
  margin: 28rpx 8rpx 0;
  padding-bottom: calc(48rpx + constant(safe-area-inset-bottom));
  padding-bottom: calc(48rpx + env(safe-area-inset-bottom));
  font-size: 21rpx;
  color: #b0b5bd;
  text-align: center;
  line-height: 1.5;
}
</style>
