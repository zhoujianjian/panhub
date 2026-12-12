<template>
  <view class="container">
    <view class="card">
      <view class="section-title">接口配置</view>
      <view v-if="showApiBaseInput" class="field">
        <text class="label">API Base</text>
        <input
          class="input"
          v-model="apiBase"
          type="text"
          placeholder="例如 https://你的域名/api 或 http://localhost:3000/api" />
        <text v-if="isLocalhostBase" class="muted" style="font-size: 24rpx; line-height: 1.6;">
          小程序真机无法访问 localhost/127.0.0.1；真机请改为公网 HTTPS 域名（并加入 request 白名单）。开发者工具里可本地联调。
        </text>
      </view>

      <view v-else class="muted" style="margin-top: 8rpx; line-height: 1.6;">
        <text>当前接口由运营方内置：</text>
        <text style="font-weight: 600;">{{ effectiveApiBase }}</text>
      </view>

      <view class="row" style="gap: 12rpx; margin-top: 14rpx;">
        <button v-if="showApiBaseInput" class="btn" @click="saveApiBase">保存</button>
        <button class="btn btn-ghost" @click="refreshHealth">检测服务</button>
        <button class="btn btn-ghost" @click="syncFromServer">同步插件/频道</button>
        <button class="btn btn-ghost" @click="clearCookie">清除 Cookie</button>
      </view>

      <view v-if="healthText" class="muted" style="margin-top: 14rpx; white-space: pre-wrap;">
        {{ healthText }}
      </view>
    </view>

    <view v-if="allowUserPickSources" class="card" style="margin-top: 18rpx;">
      <view class="row" style="justify-content: space-between;">
        <text class="section-title">搜索设置</text>
        <text class="muted action" @click="resetAll">恢复默认</text>
      </view>

      <view class="field">
        <text class="label">搜索来源</text>
        <view class="seg">
          <view
            v-for="item in sourceItems"
            :key="item.value"
            class="seg-item"
            :class="{ active: settings.source === item.value }"
            @click="setSource(item.value)">
            {{ item.label }}
          </view>
        </view>
      </view>

      <view class="field">
        <view class="row" style="justify-content: space-between;">
          <text class="label">强制刷新</text>
          <switch :checked="settings.refresh" @change="onRefreshToggle" />
        </view>
        <text class="muted" style="font-size: 24rpx;">
          开启后会绕过服务端缓存（更慢，但结果更“实时”）
        </text>
      </view>

      <view class="field">
        <text class="label">并发数（1-16）</text>
        <input
          class="input"
          v-model="concurrencyText"
          type="number"
          placeholder="例如 4"
          @blur="applyConcurrency" />
      </view>

      <view class="field">
        <text class="label">插件超时（ms，1000-60000）</text>
        <input
          class="input"
          v-model="timeoutText"
          type="number"
          placeholder="例如 5000"
          @blur="applyTimeout" />
      </view>

      <view class="field">
        <view class="row" style="justify-content: space-between;">
          <text class="label">插件来源</text>
          <view class="row" style="gap: 10rpx;">
            <text class="muted action" @click="selectAllPlugins">全选</text>
            <text class="muted action" @click="clearAllPlugins">全不选</text>
          </view>
        </view>
        <input
          class="input"
          v-model="pluginFilter"
          type="text"
          placeholder="搜索插件名（可选）" />
        <checkbox-group class="check-grid" @change="onPluginsChange">
          <label
            v-for="name in runtime.availablePlugins"
            :key="name"
            class="check-item"
            v-show="matchPlugin(name)">
            <checkbox :value="name" :checked="settings.enabledPlugins.includes(name)" />
            <text>{{ name }}</text>
          </label>
        </checkbox-group>
      </view>

      <view v-if="enableTg" class="field">
        <view class="row" style="justify-content: space-between;">
          <text class="label">TG 频道来源</text>
          <view class="row" style="gap: 10rpx;">
            <text class="muted action" @click="selectAllChannels">全选</text>
            <text class="muted action" @click="clearAllChannels">全不选</text>
          </view>
        </view>
        <input
          class="input"
          v-model="channelFilter"
          type="text"
          placeholder="搜索频道名（可选）" />
        <checkbox-group class="check-grid" @change="onChannelsChange">
          <label
            v-for="name in runtime.availableTgChannels"
            :key="name"
            class="check-item"
            v-show="matchChannel(name)">
            <checkbox :value="name" :checked="settings.enabledTgChannels.includes(name)" />
            <text>{{ name }}</text>
          </label>
        </checkbox-group>
      </view>
    </view>

    <view v-else class="card" style="margin-top: 18rpx;">
      <view class="section-title">搜索设置</view>
      <view class="muted" style="line-height: 1.6;">
        <text>
          当前为运营模式：来源默认全选，用户打开即可直接搜索。如需开放自定义来源，请在服务端开启 allowUserPickSources。
        </text>
      </view>
    </view>

    <view class="card" style="margin-top: 18rpx;">
      <view class="row" style="justify-content: space-between; align-items: center;">
        <text class="section-title">插件健康</text>
        <button class="btn btn-ghost" :disabled="healthLoading" @click="fetchPluginHealth">
          {{ healthLoading ? "刷新中..." : "刷新" }}
        </button>
      </view>

      <view v-if="pluginHealthSummary" class="muted" style="white-space: pre-wrap;">
        {{ pluginHealthSummary }}
      </view>

      <view v-if="pluginHealthList.length > 0" class="health-list">
        <view
          v-for="p in pluginHealthList"
          :key="p.name"
          class="health-item">
          <view class="row" style="justify-content: space-between; gap: 12rpx;">
            <text class="health-name">{{ p.name }}</text>
            <text class="health-badge" :class="{ bad: !p.isHealthy }">
              {{ p.isHealthy ? "正常" : "异常" }}
            </text>
          </view>
          <view class="muted" style="margin-top: 6rpx; font-size: 24rpx;">
            avg: {{ Math.round(p.avgResponseTime || 0) }}ms · ok: {{ p.successCount || 0 }} · fail:
            {{ p.failureCount || 0 }}
          </view>
        </view>
      </view>
      <view v-else class="muted">暂无数据（请先搜索一次或点“刷新”）</view>
    </view>

    <view class="card" style="margin-top: 18rpx;">
      <view class="section-title">解锁（可选）</view>
      <view class="field">
        <text class="label">搜索密码</text>
        <input
          class="input"
          v-model="password"
          password
          placeholder="服务端配置了 searchPassword 才需要" />
      </view>

      <view class="row" style="gap: 12rpx; margin-top: 14rpx;">
        <button class="btn" @click="unlock" :disabled="unlocking">
          {{ unlocking ? "解锁中..." : "解锁" }}
        </button>
        <button class="btn btn-ghost" @click="status">查询锁定状态</button>
      </view>

      <view v-if="lockText" class="muted" style="margin-top: 14rpx;">
        {{ lockText }}
      </view>
      <view v-if="errText" class="error">{{ errText }}</view>
    </view>

    <view class="card" style="margin-top: 18rpx;">
      <view class="section-title">提示</view>
      <view class="muted" style="line-height: 1.6;">
        <text>
          小程序端需要在平台后台配置“request 合法域名”。如果你在手机上用本地地址（localhost/127.0.0.1），是访问不到的，必须换成能被手机访问的局域网 IP 或公网域名。
        </text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { onShareAppMessage, onShareTimeline, onShow } from "@dcloudio/uni-app";
import { fetchAuthStatus, unlockSearch } from "../../api/auth";
import { apiRequest } from "../../utils/request";
import { isDevMode } from "../../utils/env";
import { getString, setString, STORAGE_KEYS } from "../../utils/storage";
import { useClientConfig } from "../../composables/useClientConfig";
import { usePanhubSettings } from "../../composables/usePanhubSettings";
import type { SearchSource } from "../../types/settings";

const {
  clientConfig,
  loadFromStorage: loadClientConfig,
  refreshFromServer: refreshClientConfig,
  getEffectiveApiBase
} = useClientConfig();

const allowUserSetApiBase = computed(() => !!clientConfig.value.featureFlags.allowUserSetApiBase);
const allowUserPickSources = computed(() => !!clientConfig.value.featureFlags.allowUserPickSources);
const enableTg = computed(() => !!clientConfig.value.featureFlags.enableTg);
const effectiveApiBase = computed(() => getEffectiveApiBase());
const showApiBaseInput = computed(() => allowUserSetApiBase.value || isDevMode());

const apiBase = ref(getString(STORAGE_KEYS.apiBase, "").trim() || getEffectiveApiBase());
const password = ref(getString(STORAGE_KEYS.password, ""));

const healthText = ref("");
const lockText = ref("");
const errText = ref("");
const unlocking = ref(false);
const healthLoading = ref(false);
const pluginHealthList = ref<any[]>([]);
const pluginHealthSummary = ref("");

const { settings, runtime, loadAll, saveSettings, resetSettings, refreshRuntimeFromServer } =
  usePanhubSettings();

const sourceItems = computed<Array<{ label: string; value: SearchSource }>>(() => {
  const base: Array<{ label: string; value: SearchSource }> = [
    { label: "全部", value: "all" },
    { label: "仅插件", value: "plugin" },
  ];
  if (enableTg.value) base.push({ label: "仅 TG", value: "tg" });
  return base;
});

const concurrencyText = ref(String(settings.value.concurrency || 4));
const timeoutText = ref(String(settings.value.pluginTimeoutMs || 5000));
const pluginFilter = ref("");
const channelFilter = ref("");
const isLocalhostBase = computed(() => {
  const b = (apiBase.value || "").trim().toLowerCase();
  return b.includes("localhost") || b.includes("127.0.0.1");
});

function normalizeSourceByFlags() {
  if (!enableTg.value && settings.value.source === "tg") {
    settings.value.source = "plugin";
    saveSettings();
  }
}

function matchPlugin(name: string): boolean {
  const q = pluginFilter.value.trim().toLowerCase();
  if (!q) return true;
  return name.toLowerCase().includes(q);
}

function matchChannel(name: string): boolean {
  const q = channelFilter.value.trim().toLowerCase();
  if (!q) return true;
  return name.toLowerCase().includes(q);
}

function saveApiBase() {
  const base = (apiBase.value || "").trim().replace(/\/+$/, "");
  apiBase.value = base;
  setString(STORAGE_KEYS.apiBase, base);
  setString(STORAGE_KEYS.password, (password.value || "").trim());
  uni.showToast({ title: "已保存", icon: "success", duration: 1000 });
}

function clearCookie() {
  setString(STORAGE_KEYS.authCookie, "");
  uni.showToast({ title: "已清除", icon: "success", duration: 1000 });
}

function ensureBase(): string | null {
  const base = (apiBase.value || "").trim();
  if (base) return base;
  const fallback = (getEffectiveApiBase() || "").trim();
  if (fallback) {
    apiBase.value = fallback;
    return fallback;
  }
  uni.showToast({ title: "请先配置 API Base", icon: "none" });
  return null;
}

async function refreshHealth() {
  errText.value = "";
  healthText.value = "";
  const base = ensureBase();
  if (!base) return;

  try {
    const res = await apiRequest<any>({ apiBase: base, path: "health", method: "GET" });
    const d = res.data || {};
    healthText.value = [
      `status: ${d.status || "-"}`,
      `plugins: ${d.plugin_count || 0}`,
      `channels: ${(d.channels || []).join(", ")}`
    ].join("\n");
  } catch (e: any) {
    errText.value = e?.data?.message || e?.message || "检测失败";
  }
}

async function syncFromServer() {
  errText.value = "";
  const base = ensureBase();
  if (!base) return;
  try {
    await refreshRuntimeFromServer(base);
    uni.showToast({ title: "已同步", icon: "success", duration: 1000 });
  } catch (e: any) {
    errText.value = e?.data?.message || e?.message || "同步失败";
  }
}

async function fetchPluginHealth() {
  errText.value = "";
  pluginHealthSummary.value = "";
  const base = ensureBase();
  if (!base) return;

  healthLoading.value = true;
  try {
    const res = await apiRequest<any>({ apiBase: base, path: "plugin-health", method: "GET" });
    const d = res.data || {};
    if (d.code !== 0) {
      pluginHealthList.value = [];
      pluginHealthSummary.value = d.message || "获取失败";
      return;
    }
    const plugins = Array.isArray(d.data?.plugins) ? d.data.plugins : [];
    pluginHealthList.value = plugins;
    pluginHealthSummary.value = `总数: ${d.data?.total || plugins.length} · 正常: ${
      d.data?.healthy ?? "-"
    } · 异常: ${d.data?.unhealthy ?? "-"}`;
  } catch (e: any) {
    pluginHealthList.value = [];
    pluginHealthSummary.value = e?.data?.message || e?.message || "获取失败";
  } finally {
    healthLoading.value = false;
  }
}

function setSource(v: SearchSource) {
  if (!enableTg.value && v === "tg") v = "all";
  settings.value.source = v;
  saveSettings();
}

function onRefreshToggle(e: any) {
  settings.value.refresh = !!e?.detail?.value;
  saveSettings();
}

function applyConcurrency() {
  const n = Number(concurrencyText.value);
  const v = Math.max(1, Math.min(16, Number.isFinite(n) ? Math.round(n) : 4));
  settings.value.concurrency = v;
  concurrencyText.value = String(v);
  saveSettings();
}

function applyTimeout() {
  const n = Number(timeoutText.value);
  const v = Math.max(1000, Math.min(60000, Number.isFinite(n) ? Math.round(n) : 5000));
  settings.value.pluginTimeoutMs = v;
  timeoutText.value = String(v);
  saveSettings();
}

function onPluginsChange(e: any) {
  const values = Array.isArray(e?.detail?.value) ? e.detail.value : [];
  settings.value.enabledPlugins = values;
  saveSettings();
}

function onChannelsChange(e: any) {
  const values = Array.isArray(e?.detail?.value) ? e.detail.value : [];
  settings.value.enabledTgChannels = values;
  saveSettings();
}

function selectAllPlugins() {
  settings.value.enabledPlugins = [...(runtime.value.availablePlugins || [])];
  saveSettings();
}

function clearAllPlugins() {
  settings.value.enabledPlugins = [];
  saveSettings();
}

function selectAllChannels() {
  settings.value.enabledTgChannels = [...(runtime.value.availableTgChannels || [])];
  saveSettings();
}

function clearAllChannels() {
  settings.value.enabledTgChannels = [];
  saveSettings();
}

function resetAll() {
  resetSettings();
  concurrencyText.value = String(settings.value.concurrency || 4);
  timeoutText.value = String(settings.value.pluginTimeoutMs || 5000);
  uni.showToast({ title: "已恢复默认", icon: "success", duration: 1000 });
}

async function status() {
  errText.value = "";
  lockText.value = "";
  const base = ensureBase();
  if (!base) return;
  try {
    const s = await fetchAuthStatus(base);
    lockText.value = s.locked ? "当前状态：已锁定（需要解锁）" : "当前状态：未锁定";
  } catch (e: any) {
    errText.value = e?.data?.message || e?.message || "查询失败";
  }
}

async function unlock() {
  errText.value = "";
  lockText.value = "";
  const base = ensureBase();
  if (!base) return;
  const pwd = (password.value || "").trim();
  if (!pwd) {
    uni.showToast({ title: "请输入密码", icon: "none" });
    return;
  }

  unlocking.value = true;
  try {
    const resp = await unlockSearch(base, pwd);
    if (resp?.ok) {
      setString(STORAGE_KEYS.password, pwd);
      lockText.value = "解锁成功（Cookie 已保存）";
      uni.showToast({ title: "解锁成功", icon: "success", duration: 1200 });
    } else {
      errText.value = "解锁失败";
    }
  } catch (e: any) {
    errText.value = e?.data?.message || e?.message || "解锁失败";
  } finally {
    unlocking.value = false;
  }
}

onMounted(() => {
  loadClientConfig();
  loadAll();
  refreshClientConfig().catch(() => {});
  concurrencyText.value = String(settings.value.concurrency || 4);
  timeoutText.value = String(settings.value.pluginTimeoutMs || 5000);
  normalizeSourceByFlags();
});

onShow(() => {
  loadClientConfig();
  loadAll();
  refreshClientConfig().catch(() => {});

  const stored = getString(STORAGE_KEYS.apiBase, "").trim();
  apiBase.value = showApiBaseInput.value ? stored || getEffectiveApiBase() : getEffectiveApiBase();
  password.value = getString(STORAGE_KEYS.password, "");
  concurrencyText.value = String(settings.value.concurrency || 4);
  timeoutText.value = String(settings.value.pluginTimeoutMs || 5000);
  normalizeSourceByFlags();
});

onShareAppMessage(() => ({
  title: "盘搜 · 一个搜索框找遍全网网盘资源",
  path: "/pages/index/index",
}));
onShareTimeline(() => ({
  title: "盘搜 · 一个搜索框找遍全网网盘资源",
}));
</script>

<style scoped lang="scss">
.section-title {
  font-size: 28rpx;
  font-weight: 600;
  margin-bottom: 14rpx;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  margin-top: 10rpx;
}

.label {
  font-size: 24rpx;
  color: rgba(17, 24, 39, 0.65);
}

.input {
  height: 72rpx;
  background: rgba(17, 24, 39, 0.04);
  border: 1px solid rgba(17, 24, 39, 0.08);
  border-radius: 14rpx;
  padding: 0 18rpx;
  font-size: 28rpx;
}

.error {
  margin-top: 14rpx;
  color: #dc2626;
  font-size: 26rpx;
}

.action {
  padding: 6rpx 10rpx;
}

.seg {
  display: flex;
  gap: 10rpx;
  flex-wrap: wrap;
}

.seg-item {
  padding: 12rpx 16rpx;
  border-radius: 999rpx;
  border: 1px solid rgba(17, 24, 39, 0.12);
  background: rgba(17, 24, 39, 0.02);
  font-size: 26rpx;
}

.seg-item.active {
  border-color: rgba(37, 99, 235, 0.35);
  background: rgba(37, 99, 235, 0.08);
  color: #2563eb;
}

.check-grid {
  margin-top: 12rpx;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12rpx;
}

.check-item {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding: 10rpx 12rpx;
  border: 1px solid rgba(17, 24, 39, 0.08);
  border-radius: 14rpx;
  background: rgba(255, 255, 255, 0.6);
  font-size: 26rpx;
}

.health-list {
  margin-top: 12rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.health-item {
  padding: 12rpx 14rpx;
  border: 1px solid rgba(17, 24, 39, 0.08);
  border-radius: 14rpx;
  background: rgba(255, 255, 255, 0.6);
}

.health-name {
  font-size: 28rpx;
  font-weight: 600;
}

.health-badge {
  padding: 6rpx 10rpx;
  border-radius: 999rpx;
  font-size: 24rpx;
  color: #16a34a;
  background: rgba(22, 163, 74, 0.10);
  border: 1px solid rgba(22, 163, 74, 0.25);
}

.health-badge.bad {
  color: #dc2626;
  background: rgba(220, 38, 38, 0.08);
  border: 1px solid rgba(220, 38, 38, 0.25);
}
</style>
