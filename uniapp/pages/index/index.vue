<template>
  <view class="container">
    <!-- #ifdef MP-WEIXIN -->
    <view v-if="showAddMiniTip" class="add-mini-tip card">
      <view class="add-mini-main">
        <text class="add-mini-title">添加到「我的小程序」</text>
        <text class="add-mini-desc">
          很多微信版本右上角 ··· 里没有「添加到我的小程序」。可在微信首页向下拉打开小程序栏，长按本小程序图标选择添加；或用 ··· 里的「收藏」方便回访。
        </text>
      </view>
      <text class="add-mini-dismiss" @click="dismissAddMiniTip">不再提示</text>
    </view>
    <!-- #endif -->

    <view class="card">
      <view class="hero">
        <text class="hero-title">盘搜</text>
        <text class="hero-sub">
          用于整理、检索互联网上已公开的分享链接信息，适合学习办公场景。请勿检索、传播未获授权的作品；请遵守法律法规与平台规则，后果自负。
        </text>
      </view>

      <view class="row" style="gap: 16rpx;">
        <input
          class="search-input"
          type="text"
          v-model="kw"
          confirm-type="search"
          placeholder="输入关键词（如课程、资料主题）"
          @confirm="onSearch" />
        <button class="btn" :disabled="loading" @click="onSearch">
          {{ loading ? "搜索中..." : "搜索" }}
        </button>
        <!-- #ifdef MP-WEIXIN -->
        <button class="btn btn-ghost" open-type="share">分享</button>
        <!-- #endif -->
        <button v-if="loading" class="btn btn-ghost" @click="cancelSearch">取消</button>
      </view>

      <view v-if="loading" class="loading-hint muted">正在检索公开信息，请稍候…</view>

      <view v-if="showDevInfo" class="row info-row">
        <text class="muted">
          <text v-if="clientConfig.featureFlags.allowUserPickSources">
            来源：{{ sourceLabel }} ·
          </text>
          并发：{{ settings.concurrency }} · 超时：{{ settings.pluginTimeoutMs }}ms
          <text v-if="settings.refresh"> · 强刷</text>
        </text>
      </view>

      <view v-if="clientConfig.announcement" class="announce">
        <text class="announce-text">{{ clientConfig.announcement }}</text>
      </view>

      <view v-if="locked" class="lock-row">
        <text class="muted">搜索已上锁，需要先解锁</text>
      </view>

      <view v-if="error" class="error-text">{{ error }}</view>
      <view v-if="elapsedMs > 0" class="muted" style="margin-top: 10rpx;">
        用时 {{ elapsedMs }}ms · 共 {{ total }} 条
      </view>
    </view>

    <view class="card" style="margin-top: 18rpx;">
      <view class="row" style="justify-content: space-between;">
        <text class="section-title">快捷入口</text>
        <text class="muted quick-more" @click="goTools">全部工具 ›</text>
      </view>
      <view class="quick-grid">
        <view class="quick-item" @click="goDiscover">
          <view class="quick-icon" style="background: rgba(16, 185, 129, 0.12); color: #0f9d76;">榜</view>
          <text class="quick-name">影视榜单</text>
        </view>
        <view class="quick-item" @click="goTools">
          <view class="quick-icon" style="background: rgba(139, 92, 246, 0.12); color: #7c3aed;">具</view>
          <text class="quick-name">工具箱</text>
        </view>
        <view class="quick-item" @click="goMine">
          <view class="quick-icon" style="background: rgba(245, 158, 11, 0.14); color: #b45309;">史</view>
          <text class="quick-name">搜索历史</text>
        </view>
        <view class="quick-item" @click="goSettings">
          <view class="quick-icon" style="background: rgba(107, 114, 128, 0.12); color: #4b5563;">设</view>
          <text class="quick-name">搜索设置</text>
        </view>
      </view>
    </view>

    <view v-if="showDiscover" class="card" style="margin-top: 18rpx;">
      <view class="section-title">试试这样搜</view>
      <view class="tips">
        <text class="tip-line">· 用课程名、资料主题、技能关键词等，比单字更容易命中</text>
        <text class="tip-line">· 可换英文或简称；结果过多时可加上年份、版本等缩小范围</text>
        <text class="tip-line">· 点击下方推荐词可一键发起检索</text>
      </view>
      <view class="row" style="flex-wrap: wrap; gap: 12rpx; margin-top: 16rpx;">
        <view
          v-for="t in trySearchSamples"
          :key="t"
          class="tag tag-outline"
          :class="{ 'tag-ops': opsFeaturedTodaySet.has(t) }"
          @click="quickSearch(t)">
          {{ t }}
        </view>
      </view>
    </view>

    <view v-if="hotSearches.length > 0" class="card" style="margin-top: 18rpx;">
      <view class="section-title">推荐词</view>
      <view class="tags">
        <view
          v-for="item in hotSearches"
          :key="item.term"
          class="tag"
          :class="{ 'tag-ops': item.highlight === 'ops' }"
          @click="quickSearch(item.term)">
          {{ item.term }}
        </view>
      </view>
    </view>

    <view v-if="history.length > 0" class="card" style="margin-top: 18rpx;">
      <view class="row" style="justify-content: space-between;">
        <text class="section-title">历史</text>
        <text class="muted clear" @click="clearHistory">清空</text>
      </view>
      <view class="tags">
        <view v-for="term in history" :key="term" class="tag" @click="quickSearch(term)">
          {{ term }}
        </view>
      </view>
    </view>

    <view v-if="platformFilters.length > 0" class="card" style="margin-top: 18rpx;">
      <view class="row" style="justify-content: space-between; gap: 16rpx;">
        <view class="row" style="gap: 12rpx; flex: 1; flex-wrap: wrap;">
          <view
            class="pill"
            :class="{ active: filterPlatform === 'all' }"
            @click="filterPlatform = 'all'">
            全部
          </view>
          <view
            v-for="p in platformFilters"
            :key="p"
            class="pill"
            :class="{ active: filterPlatform === p }"
            @click="filterPlatform = p">
            {{ platformName(p) }}
          </view>
        </view>

        <view class="row" style="gap: 10rpx;">
          <picker :range="sortLabels" :value="sortIndex" @change="onSortChange">
            <view class="pill pill-select">{{ sortLabels[sortIndex] }}</view>
          </picker>
        </view>
      </view>
    </view>

    <view v-if="visibleGroups.length > 0" style="margin-top: 18rpx;">
      <view
        v-for="group in visibleGroups"
        :key="group.type"
        class="card"
        style="margin-bottom: 18rpx;">
        <view class="group-header">
          <view class="row" style="gap: 14rpx;">
            <image class="group-icon" :src="group.icon" mode="aspectFit" />
            <text class="group-title">{{ group.name }}</text>
            <text class="muted">({{ group.items.length }})</text>
          </view>
          <view class="row" style="gap: 10rpx;">
            <view class="dot" :style="{ background: group.color }" />
          </view>
        </view>

        <view class="items">
          <view
            v-for="(item, idx) in group.visibleItems"
            :key="item.url + ':' + idx"
            class="item">
            <view class="item-main">
              <text class="item-note">{{ item.note || "未命名条目" }}</text>
              <text v-if="item.datetime" class="item-time">{{ formatTime(item.datetime) }}</text>
            </view>
            <view class="item-sub">
              <text class="item-url">{{ displayLinkText(item.url) }}</text>
              <text v-if="item.password" class="item-pwd">提取码: {{ item.password }}</text>
              <text v-if="item.source" class="item-src muted">来源: {{ item.source }}</text>
            </view>
            <view class="row" style="gap: 12rpx; margin-top: 12rpx;">
              <button class="btn btn-ghost" @click="copy(item.url)">复制链接</button>
              <button v-if="item.password" class="btn btn-ghost" @click="copy(item.password)">
                复制提取码
              </button>
            </view>
          </view>
        </view>

        <view v-if="group.items.length > initialVisible" class="row" style="margin-top: 10rpx; justify-content: center;">
          <button class="btn btn-ghost" @click="toggleGroup(group.type)">
            {{ expandedSet.has(group.type) ? "收起" : "展开更多" }}
          </button>
        </view>
      </view>
    </view>

    <view v-if="searched && visibleGroups.length === 0 && !loading" class="card" style="margin-top: 18rpx;">
      <text class="empty-title">暂时没有匹配结果</text>
      <text class="muted empty-desc">可以换更具体的主题词、试试英文或简称，或点上方推荐词再试。</text>
    </view>

    <view class="card promo-card">
      <view class="promo-row">
        <text class="promo-hint">把介绍文案发到群或朋友圈，方便好友打开小程序</text>
        <button class="btn btn-ghost promo-btn" @click="copyPromo">复制推广语</button>
      </view>
    </view>

    <view class="footer-note muted">
      展示内容为第三方公开页面链接的索引信息，不代表本站提供或存储任何文件。请自行核实安全性与权利归属，勿传播侵权内容。
    </view>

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
import { computed, onMounted, ref } from "vue";
import { onLoad, onShow, onShareAppMessage, onShareTimeline } from "@dcloudio/uni-app";
import { fetchAuthStatus } from "../../api/auth";
import { fetchHotSearches, recordHotSearch } from "../../api/hot";
import { searchMergedByTypeWithHandle } from "../../api/search";
import type { MergedLinkItem, MergedLinks } from "../../types/api";
import type { SearchSource } from "../../types/settings";
import { usePanhubSettings } from "../../composables/usePanhubSettings";
import { useClientConfig } from "../../composables/useClientConfig";
import { platformColor, platformIcon, platformName, normalizePlatform } from "../../utils/platform";
import { OPS_DEFAULT } from "../../config/ops";
import { getJson, getString, setJson, setString, STORAGE_KEYS } from "../../utils/storage";
import { isDevMode } from "../../utils/env";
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

const hotSearches = ref<Array<{ term: string; count?: number; highlight?: "ops" }>>([]);
const history = ref<string[]>([]);

const apiBase = ref("");
const FIXED_HOT_TERMS = [
  "高等数学",
  "线性代数",
  "英语四级",
  "计算机二级",
  "教资笔试",
  "公考申论",
  "Excel教程",
  "PPT模板",
  "面试技巧",
  "考研政治",
  "数据结构",
  "Python基础",
  "学术论文",
  "办公软件",
  "职业技能",
];

/** 首屏「试试这样搜」示例（教育/办公向，避免影视类示例词） */
const TRY_SEARCH_SAMPLES = ["Python", "高等数学", "英语作文", "教资综合素质", "Excel", "数据结构"];

type ShareOutcome = "none" | "results" | "empty" | "error";

const shareSnapshot = ref<{ term: string; outcome: ShareOutcome; total: number }>({
  term: "",
  outcome: "none",
  total: 0,
});

const showAddMiniTip = ref(true);

function pickOpsFeaturedToday(max: number): string[] {
  const pool = OPS_DEFAULT.opsFeaturedTerms;
  if (!Array.isArray(pool) || pool.length === 0 || max <= 0) return [];
  const day = Math.floor(Date.now() / 86400000);
  const n = pool.length;
  const out: string[] = [];
  for (let i = 0; i < Math.min(max, n); i++) {
    out.push(pool[(day + i) % n]!);
  }
  return out;
}

const opsFeaturedTodayList = computed(() => pickOpsFeaturedToday(2));
const opsFeaturedTodaySet = computed(() => new Set(opsFeaturedTodayList.value));

const trySearchSamples = computed(() => {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of opsFeaturedTodayList.value) {
    const s = String(t || "").trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  for (const t of TRY_SEARCH_SAMPLES) {
    if (!seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
});

const showDevInfo = computed(() => isDevMode());
const showDiscover = computed(() => !searched.value && !loading.value);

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

function dismissAddMiniTip() {
  setString(STORAGE_KEYS.dismissAddMiniTip, "1");
  showAddMiniTip.value = false;
}

function copyPromo() {
  copy(OPS_DEFAULT.promoCopyText);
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

/** 合规：接口返回的热词中过滤易被误判为引导侵权检索的词 */
function isDisplayableHotTerm(term: string): boolean {
  const t = String(term || "").trim();
  if (!t || t.length > 32) return false;
  if (
    /电视剧|美剧|韩剧|日剧|泰剧|动漫|综艺|纪录片|在线观看|在线看|全集|未删减|无删减|枪版|抢先版|迅雷|磁力|种子|bt下载|百度云盘资源|网盘资源|高清在线|狂飙|三体|^阿甘|numberblocks/i.test(
      t
    )
  ) {
    return false;
  }
  if ((/^电影$/.test(t) || /电影$/.test(t)) && t.length <= 4) return false;
  return true;
}

async function initHotSearches() {
  const base = (apiBase.value || "").trim();
  const featured = pickOpsFeaturedToday(2);
  const featuredSet = new Set(featured);
  const merged: Array<{ term: string; count?: number; highlight?: "ops" }> = [];
  const seen = new Set<string>();

  for (const t of featured) {
    const term = String(t || "").trim();
    if (term && !seen.has(term) && isDisplayableHotTerm(term)) {
      seen.add(term);
      merged.push({ term, highlight: "ops" });
    }
  }

  if (base) {
    try {
      const resp = await fetchHotSearches(base, 16);
      const arr = resp?.hotSearches || [];
      for (const x of arr) {
        const t = String(x?.term || "").trim();
        if (t && !seen.has(t) && isDisplayableHotTerm(t)) {
          seen.add(t);
          merged.push({
            term: t,
            count: x?.count,
            highlight: featuredSet.has(t) ? "ops" : undefined,
          });
        }
      }
    } catch {
      // 接口不可用时仅用本地推荐词
    }
  }
  for (const term of FIXED_HOT_TERMS) {
    if (!seen.has(term) && isDisplayableHotTerm(term)) {
      seen.add(term);
      merged.push({
        term,
        highlight: featuredSet.has(term) ? "ops" : undefined,
      });
    }
    if (merged.length >= 24) break;
  }
  hotSearches.value = merged.slice(0, 20);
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

    merged.value = mergedByType || {};
    // 默认展开所有平台，避免用户误以为“结果没显示全”
    expandedSet.value = new Set(
      Object.keys(merged.value || {}).map((k) => normalizePlatformType(k))
    );
    const totalFromResp = Number(resp?.data?.total ?? resp?.total ?? 0);
    total.value = Number.isFinite(totalFromResp) ? totalFromResp : 0;
    let linkTotal = 0;
    for (const k of Object.keys(mergedByType || {})) {
      const arr = (mergedByType as Record<string, unknown>)[k];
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

function goTools() {
  uni.switchTab({ url: "/pages/tools/index" });
}

function goDiscover() {
  uni.switchTab({ url: "/pages/discover/index" });
}

function goMine() {
  uni.switchTab({ url: "/pages/mine/index" });
}

function goSettings() {
  uni.navigateTo({ url: "/pages/settings/index" });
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
  list.sort((a, b) => b.items.length - a.items.length);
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
  showAddMiniTip.value = getString(STORAGE_KEYS.dismissAddMiniTip, "") !== "1";
  loadClientConfig();
  loadAll();
  loadConfig();
  loadHistory();
  normalizeSourceByFlags();
  refreshClientConfig().catch(() => {});
  await refreshAuthStatus();
  await initHotSearches();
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
.hero {
  margin-bottom: 20rpx;
}

.hero-title {
  display: block;
  font-size: 40rpx;
  font-weight: 700;
  color: rgba(17, 24, 39, 0.92);
  letter-spacing: 0.02em;
}

.hero-sub {
  display: block;
  margin-top: 10rpx;
  font-size: 24rpx;
  line-height: 1.55;
  color: rgba(17, 24, 39, 0.58);
}

.loading-hint {
  margin-top: 12rpx;
  font-size: 24rpx;
}

.tips {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.tip-line {
  font-size: 24rpx;
  line-height: 1.5;
  color: rgba(17, 24, 39, 0.62);
}

.tag-outline {
  border: 1px dashed rgba(37, 99, 235, 0.35);
  background: rgba(37, 99, 235, 0.04);
  color: #2563eb;
}

.empty-title {
  display: block;
  font-size: 28rpx;
  font-weight: 600;
  color: rgba(17, 24, 39, 0.85);
  margin-bottom: 10rpx;
}

.empty-desc {
  display: block;
  font-size: 24rpx;
  line-height: 1.55;
}

.footer-note {
  margin: 24rpx 8rpx 32rpx;
  font-size: 22rpx;
  line-height: 1.45;
  text-align: center;
}

.add-mini-tip {
  margin-bottom: 18rpx;
  padding: 18rpx 20rpx;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16rpx;
  background: linear-gradient(135deg, rgba(37, 99, 235, 0.08), rgba(99, 102, 241, 0.06));
  border: 1px solid rgba(37, 99, 235, 0.18);
}

.add-mini-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.add-mini-title {
  font-size: 28rpx;
  font-weight: 600;
  color: rgba(17, 24, 39, 0.88);
}

.add-mini-desc {
  font-size: 24rpx;
  line-height: 1.45;
  color: rgba(17, 24, 39, 0.58);
}

.add-mini-dismiss {
  flex-shrink: 0;
  font-size: 24rpx;
  color: #2563eb;
  padding: 4rpx 0 4rpx 12rpx;
}

.tag-ops {
  border-color: rgba(234, 88, 12, 0.45);
  background: rgba(234, 88, 12, 0.08);
  color: #c2410c;
  font-weight: 600;
}

.promo-card {
  margin-top: 18rpx;
}

.promo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}

.promo-hint {
  flex: 1;
  min-width: 200rpx;
  font-size: 24rpx;
  line-height: 1.5;
  color: rgba(17, 24, 39, 0.65);
}

.promo-btn {
  flex-shrink: 0;
  font-size: 24rpx;
  padding: 12rpx 22rpx;
}

.search-input {
  flex: 1;
  height: 72rpx;
  background: rgba(17, 24, 39, 0.04);
  border: 1px solid rgba(17, 24, 39, 0.08);
  border-radius: 14rpx;
  padding: 0 18rpx;
  font-size: 28rpx;
}

.info-row {
  margin-top: 12rpx;
  justify-content: space-between;
  align-items: center;
  gap: 12rpx;
}

.announce {
  margin-top: 12rpx;
  padding: 12rpx 14rpx;
  border-radius: 14rpx;
  background: rgba(37, 99, 235, 0.06);
  border: 1px solid rgba(37, 99, 235, 0.12);
}

.announce-text {
  color: rgba(17, 24, 39, 0.80);
  font-size: 24rpx;
  line-height: 1.5;
}

.lock-row {
  margin-top: 16rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}

.error-text {
  margin-top: 14rpx;
  color: #dc2626;
  font-size: 26rpx;
}

.section-title {
  font-size: 28rpx;
  font-weight: 600;
  margin-bottom: 14rpx;
}

.clear {
  font-size: 26rpx;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
}

.pill {
  padding: 10rpx 14rpx;
  border-radius: 999rpx;
  border: 1px solid rgba(17, 24, 39, 0.12);
  background: rgba(17, 24, 39, 0.02);
  color: rgba(17, 24, 39, 0.75);
  font-size: 24rpx;
}

.pill.active {
  border-color: rgba(37, 99, 235, 0.35);
  background: rgba(37, 99, 235, 0.08);
  color: #2563eb;
}

.pill-select {
  border-color: rgba(17, 24, 39, 0.14);
  background: rgba(255, 255, 255, 0.7);
}

.group-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12rpx;
}

.group-icon {
  width: 38rpx;
  height: 38rpx;
}

.group-title {
  font-size: 30rpx;
  font-weight: 600;
}

.dot {
  width: 14rpx;
  height: 14rpx;
  border-radius: 999rpx;
}

.items {
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}

.item {
  padding-top: 14rpx;
  border-top: 1px dashed rgba(17, 24, 39, 0.10);
}

.item:first-child {
  padding-top: 0;
  border-top: none;
}

.item-main {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 14rpx;
}

.item-note {
  font-size: 28rpx;
  font-weight: 600;
}

.item-time {
  font-size: 24rpx;
  color: rgba(17, 24, 39, 0.55);
}

.item-sub {
  margin-top: 8rpx;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.item-url {
  font-size: 24rpx;
  color: rgba(17, 24, 39, 0.70);
}

.item-pwd {
  font-size: 24rpx;
  color: rgba(17, 24, 39, 0.60);
}

.item-src {
  font-size: 22rpx;
}

.quick-more {
  font-size: 22rpx;
}

.quick-grid {
  display: flex;
  justify-content: space-between;
  margin-top: 20rpx;
}

.quick-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
}

.quick-icon {
  width: 76rpx;
  height: 76rpx;
  border-radius: 22rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
  font-weight: 600;
}

.quick-name {
  font-size: 22rpx;
  color: $panhub-muted;
}
</style>
