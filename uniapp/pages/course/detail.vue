<template>
  <view class="page">
    <!-- 加载中 -->
    <view v-if="!item" class="loading">
      <text class="loading-text">{{ loading ? "加载中…" : "内容不存在或已下架" }}</text>
      <view v-if="!loading" class="back-btn" @click="goBack">返回列表</view>
    </view>

    <template v-else>
      <!-- 封面 -->
      <view class="hero" :style="coverStyle(item.cover)">
        <image v-if="item.coverUrl" class="hero-img" :src="item.coverUrl" mode="aspectFill" />
        <template v-else>
          <text class="hero-headline">{{ coverHeadline(item.title) }}</text>
          <text class="hero-cat">{{ item.category }}</text>
        </template>
        <view class="hero-badge" :class="'u-' + item.unlockType">
          {{ unlockLabel }}
        </view>
      </view>

      <view class="body">
        <text class="title">{{ item.title }}</text>

        <view class="meta">
          <text class="meta-cat">{{ item.category }}</text>
          <text class="meta-dot">·</text>
          <text class="meta-text">{{ formatViews(item.views) }} 人领取</text>
          <text class="meta-dot">·</text>
          <text class="meta-text">{{ typeLabel }}</text>
        </view>

        <view v-if="item.tags && item.tags.length" class="tags">
          <text v-for="(t, i) in item.tags" :key="i" class="tag">{{ t }}</text>
        </view>

        <text v-if="item.desc" class="lead">{{ item.desc }}</text>

        <!-- 正文 -->
        <view class="section">
          <view class="section-head">
            <text class="section-bar"></text>
            <text class="section-title">资源介绍</text>
          </view>
          <text
            v-for="(p, i) in paragraphs"
            :key="i"
            class="para"
            :class="{ 'para-head': p.charAt(0) === '【' }"
          >{{ p }}</text>
        </view>

        <!-- 说明 -->
        <view class="notice">
          <text class="notice-title">领取说明</text>
          <text class="notice-line">1. 内容全部免费，不需要付任何费用。</text>
          <text class="notice-line">2. 点击下方按钮，看完一段广告即可拿到网盘地址。</text>
          <text class="notice-line">3. 链接来自第三方网盘，本站不存储、不上传任何文件。</text>
          <text class="notice-line">4. 若链接失效，可稍后再来或反馈给管理员。</text>
        </view>
      </view>

      <view class="bottom-hold"></view>

      <!-- 底部操作 -->
      <view class="bottom-bar">
        <view class="bottom-inner">
          <button class="share-mini" open-type="share" hover-class="none">
            <text class="share-mini-ico">↗</text>
            <text class="share-mini-txt">分享</text>
          </button>
          <view class="bottom-info">
            <text class="bottom-label">完全免费</text>
            <text class="bottom-sub">{{ item.hasNetdisk ? "看广告后给链接" : "暂未提供链接" }}</text>
          </view>
          <view class="get-btn" :class="{ disabled: !item.hasNetdisk || busy }" @click="onGet">
            {{ busy ? "处理中…" : got ? "查看网盘链接" : "获取网盘链接" }}
          </view>
        </view>
      </view>

      <!-- 广告弹层 -->
      <view v-if="adVisible" class="mask">
        <view class="ad-card">
          <view class="ad-top">
            <text class="ad-badge">广告</text>
            <text class="ad-count">{{ adLeft > 0 ? adLeft + "s" : "即将完成" }}</text>
          </view>

          <view class="ad-body" @click="finishAd">
            <text class="ad-title">{{ AD_TITLE }}</text>
            <text class="ad-sub">{{ AD_SUB }}</text>
            <view class="ad-cta">点击了解详情</view>
          </view>

          <view class="ad-progress">
            <view class="ad-progress-inner" :style="{ width: adPercent + '%' }"></view>
          </view>
          <text class="ad-tip">{{ adLeft > 0 ? "广告播放中，看完自动关闭" : "广告已看完，正在获取链接…" }}</text>
        </view>
      </view>

      <!-- 结果弹层 -->
      <view v-if="result" class="mask" @click="result = null">
        <view class="res-card" @click.stop>
          <text class="res-title">你的网盘链接</text>
          <text class="res-type">{{ result.typeLabel }}</text>

          <view class="res-row">
            <text class="res-key">链接</text>
            <text class="res-val link" selectable>{{ result.url }}</text>
          </view>

          <view v-if="result.code" class="res-row">
            <text class="res-key">提取码</text>
            <text class="res-val code" selectable>{{ result.code }}</text>
          </view>

          <view class="res-actions">
            <view class="res-btn ghost" @click="copy(result.url, '链接已复制')">复制链接</view>
            <view v-if="result.code" class="res-btn ghost" @click="copy(result.code, '提取码已复制')">
              复制提取码
            </view>
          </view>
          <view class="res-btn primary" @click="copyAll">复制全部并打开{{ shortType }}</view>

          <text class="res-tip">
            小程序不能直接跳转外部 App。复制后请打开{{ shortType }}粘贴，或把整段文字发给自己再点开。
          </text>
        </view>
      </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { onLoad, onShareAppMessage, onShareTimeline } from "@dcloudio/uni-app";
import { fetchCourseDetail, unlockCourse } from "../../api/courses";
import {
  coverHeadline,
  coverStyle,
  formatViews,
  FALLBACK_COURSES,
  NETDISK_LABEL,
  UNLOCK_LABEL,
  type CourseItem,
} from "../../config/courses.data";
import { useClientConfig } from "../../composables/useClientConfig";
import { canUseRealAd, showRewardAd } from "../../utils/rewardAd";

/** 自建广告位的文案，开通流量主后可整块替换成真实广告 */
const AD_TITLE = "精品资源库 · 每日更新";
const AD_SUB = "副业、技能、学习资料，全部免费领取";
const AD_SECONDS = 5;

const CACHE_KEY = "panhub.courses.cache";

const { getEffectiveApiBase } = useClientConfig();

const item = ref<CourseItem | null>(null);
const loading = ref(true);
const busy = ref(false);
const got = ref(false);
const result = ref<{ typeLabel: string; url: string; code: string } | null>(null);

const adVisible = ref(false);
const adLeft = ref(AD_SECONDS);
let adTimer: ReturnType<typeof setInterval> | null = null;

const unlockLabel = computed(() =>
  item.value ? UNLOCK_LABEL[item.value.unlockType] || "限时免费" : ""
);

const typeLabel = computed(() =>
  item.value ? NETDISK_LABEL[item.value.netdiskType] || "网盘" : ""
);

const shortType = computed(() => (typeLabel.value || "网盘").replace("网盘", "") || "网盘");

const paragraphs = computed(() => {
  const raw = item.value?.content || item.value?.desc || "";
  return raw
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
});

const adPercent = computed(() => ((AD_SECONDS - adLeft.value) / AD_SECONDS) * 100);

function readCache(id: string): CourseItem | null {
  try {
    const list = uni.getStorageSync(CACHE_KEY);
    if (Array.isArray(list)) {
      const hit = list.find((x: any) => x && x.id === id);
      if (hit) return hit as CourseItem;
    }
  } catch {
    /* 忽略缓存异常 */
  }
  return FALLBACK_COURSES.find((x) => x.id === id) || null;
}

function goBack() {
  uni.navigateBack({ fail: () => uni.switchTab({ url: "/pages/discover/index" }) });
}

onLoad((query: any) => {
  const id = String(query?.id || "").trim();
  if (!id) {
    loading.value = false;
    return;
  }
  // 先用本地缓存秒渲染，再后台拉最新内容覆盖
  const cached = readCache(id);
  if (cached) item.value = cached;

  fetchCourseDetail(getEffectiveApiBase(), id).then((detail) => {
    if (detail) item.value = detail;
    loading.value = false;
  });
});

onShareAppMessage(() => {
  const it = item.value;
  return {
    title: it ? `${it.title}（免费领取）` : "精品资源库 · 免费资源",
    path: it ? `/pages/course/detail?id=${it.id}` : "/pages/discover/index",
  };
});

onShareTimeline(() => {
  const it = item.value;
  return {
    title: it ? `${it.title}（免费领取）` : "精品资源库 · 全部免费领取",
    query: it ? `id=${it.id}` : "",
  };
});

function copy(text: string, tip: string) {
  uni.setClipboardData({
    data: text,
    success: () => uni.showToast({ title: tip, icon: "none" }),
  });
}

function copyAll() {
  const r = result.value;
  if (!r) return;
  const lines = [`【${r.typeLabel}】`, `链接：${r.url}`];
  if (r.code) lines.push(`提取码：${r.code}`);
  copy(lines.join("\n"), "已复制，去网盘粘贴打开");
}

function stopAd() {
  if (adTimer) {
    clearInterval(adTimer);
    adTimer = null;
  }
}

function finishAd() {
  stopAd();
  adVisible.value = false;
  void doUnlock();
}

/** 广告倒计时：真实广告走激励视频，没配广告位时用本地倒计时模拟 */
function runLocalAd() {
  adVisible.value = true;
  adLeft.value = AD_SECONDS;
  stopAd();
  adTimer = setInterval(() => {
    adLeft.value -= 1;
    if (adLeft.value <= 0) {
      stopAd();
      adVisible.value = false;
      void doUnlock();
    }
  }, 1000);
}

async function doUnlock() {
  const it = item.value;
  if (!it) return;
  busy.value = true;
  const res = await unlockCourse(getEffectiveApiBase(), it.id);
  busy.value = false;

  if (!res) {
    uni.showModal({
      title: "获取失败",
      content: "网络异常或链接暂不可用，请稍后再试。",
      showCancel: false,
      confirmText: "知道了",
    });
    return;
  }
  got.value = true;
  result.value = { typeLabel: res.typeLabel, url: res.url, code: res.code };
}

async function onGet() {
  const it = item.value;
  if (!it || busy.value) return;

  if (!it.hasNetdisk) {
    uni.showModal({
      title: "尚未提供链接",
      content: "这份资源还在整理中，稍后再来看看。",
      showCancel: false,
      confirmText: "知道了",
    });
    return;
  }

  // 本次会话已经领过，直接展示，不重复放广告
  if (got.value && result.value) {
    result.value = { ...result.value };
    return;
  }

  if (canUseRealAd()) {
    busy.value = true;
    uni.showLoading({ title: "广告加载中", mask: true });
    const r = await showRewardAd();
    uni.hideLoading();
    busy.value = false;
    if (r.ok) {
      void doUnlock();
      return;
    }
    if (r.reason === "closed-early") {
      uni.showToast({ title: "需要看完广告才能领取", icon: "none" });
      return;
    }
    // 广告拉取失败也放行，避免用户卡死在这里
    runLocalAd();
    return;
  }

  runLocalAd();
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  background: #f5f6fa;
  padding-bottom: 0;
}

/* 加载 / 空态 */
.loading {
  min-height: 70vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
}
.loading-text {
  font-size: 14px;
  color: #9ca3af;
}
.back-btn {
  padding: 9px 22px;
  border-radius: 20px;
  background: #ffffff;
  color: #4b5563;
  font-size: 13.5px;
}

/* 封面 */
.hero {
  position: relative;
  width: 100%;
  height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  overflow: hidden;
}
.hero-img {
  width: 100%;
  height: 100%;
}
.hero-headline {
  font-size: 26px;
  font-weight: 800;
  color: rgba(255, 255, 255, 0.96);
  letter-spacing: 1px;
  text-align: center;
  padding: 0 32px;
  line-height: 1.35;
}
.hero-cat {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.75);
  padding: 3px 12px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 10px;
}
.hero-badge {
  position: absolute;
  left: 14px;
  bottom: 14px;
  font-size: 11px;
  color: #ffffff;
  padding: 3px 9px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.32);
}
.hero-badge.u-free {
  background: #ff8a00;
}
.hero-badge.u-ad {
  background: #7c5cff;
}
.hero-badge.u-share {
  background: #12b7f5;
}
.hero-badge.u-vip {
  background: #ff5d8f;
}

/* 正文 */
.body {
  background: #ffffff;
  border-radius: 16px 16px 0 0;
  margin-top: -14px;
  position: relative;
  padding: 18px 16px 4px;
}
.title {
  font-size: 19px;
  font-weight: 700;
  color: #111827;
  line-height: 1.45;
}
.meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  flex-wrap: wrap;
}
.meta-cat {
  font-size: 11px;
  color: #ff5a3c;
  background: #fff1ee;
  padding: 3px 8px;
  border-radius: 4px;
}
.meta-text {
  font-size: 11.5px;
  color: #9ca3af;
}
.meta-dot {
  font-size: 11px;
  color: #d1d5db;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.tag {
  font-size: 11px;
  color: #6b7280;
  background: #f3f4f9;
  padding: 3px 8px;
  border-radius: 4px;
}
.lead {
  display: block;
  margin-top: 14px;
  padding: 12px;
  background: #fafbfd;
  border-left: 3px solid #ff5a3c;
  border-radius: 6px;
  font-size: 13.5px;
  color: #374151;
  line-height: 1.7;
}

/* 正文段落 */
.section {
  margin-top: 22px;
}
.section-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
.section-bar {
  width: 3px;
  height: 15px;
  border-radius: 2px;
  background: #ff5a3c;
}
.section-title {
  font-size: 15px;
  font-weight: 700;
  color: #111827;
}
.para {
  display: block;
  font-size: 14px;
  color: #4b5563;
  line-height: 1.85;
  margin-bottom: 12px;
  text-align: justify;
}
.para-head {
  color: #1f2937;
  font-weight: 700;
  margin-top: 16px;
  margin-bottom: 6px;
}

/* 说明 */
.notice {
  margin-top: 20px;
  padding: 14px;
  background: #f7f8fb;
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.notice-title {
  font-size: 12.5px;
  font-weight: 700;
  color: #6b7280;
  margin-bottom: 2px;
}
.notice-line {
  font-size: 11.5px;
  color: #9ca3af;
  line-height: 1.7;
}

/* 底部 */
.bottom-hold {
  height: 88px;
}
.bottom-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  background: #ffffff;
  border-top: 1px solid #eef0f5;
  padding: 10px 14px calc(10px + env(safe-area-inset-bottom));
  z-index: 30;
}
.bottom-inner {
  display: flex;
  align-items: center;
  gap: 12px;
}
.share-mini {
  margin: 0;
  padding: 0;
  width: 44px;
  height: 46px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  background: transparent;
  border: none;
  line-height: 1;
  flex-shrink: 0;
}
.share-mini::after {
  border: none;
}
.share-mini-ico {
  font-size: 15px;
  color: #6b7280;
}
.share-mini-txt {
  font-size: 9.5px;
  color: #9ca3af;
}
.bottom-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 84px;
}
.bottom-label {
  font-size: 15px;
  font-weight: 700;
  color: #ff3b30;
}
.bottom-sub {
  font-size: 10.5px;
  color: #9ca3af;
}
.get-btn {
  flex: 1;
  height: 46px;
  border-radius: 23px;
  background: linear-gradient(135deg, #ff7a45 0%, #ff3b30 100%);
  color: #ffffff;
  font-size: 15.5px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 6px 16px rgba(255, 59, 48, 0.28);
}
.get-btn.disabled {
  background: #e5e7eb;
  color: #9ca3af;
  box-shadow: none;
}

/* 蒙层通用 */
.mask {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  z-index: 99;
}

/* 广告卡片 */
.ad-card {
  width: 100%;
  background: #ffffff;
  border-radius: 16px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.ad-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.ad-badge {
  font-size: 10px;
  color: #9ca3af;
  border: 1px solid #e5e7eb;
  padding: 1px 6px;
  border-radius: 3px;
}
.ad-count {
  font-size: 12px;
  color: #9ca3af;
}
.ad-body {
  border-radius: 12px;
  padding: 26px 18px;
  background: linear-gradient(135deg, #2b2f42 0%, #4a3a5e 100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.ad-title {
  font-size: 16px;
  font-weight: 700;
  color: #ffffff;
}
.ad-sub {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.72);
  text-align: center;
}
.ad-cta {
  margin-top: 8px;
  padding: 6px 18px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  font-size: 12px;
}
.ad-progress {
  height: 3px;
  border-radius: 2px;
  background: #eef0f5;
  overflow: hidden;
}
.ad-progress-inner {
  height: 3px;
  background: #ff3b30;
  transition: width 0.9s linear;
}
.ad-tip {
  font-size: 11px;
  color: #9ca3af;
  text-align: center;
}

/* 结果卡片 */
.res-card {
  width: 100%;
  background: #ffffff;
  border-radius: 16px;
  padding: 20px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.res-title {
  font-size: 16px;
  font-weight: 700;
  color: #111827;
  text-align: center;
}
.res-type {
  font-size: 11.5px;
  color: #ff5a3c;
  text-align: center;
  margin-top: -4px;
}
.res-row {
  display: flex;
  gap: 10px;
  padding: 10px 12px;
  background: #f7f8fb;
  border-radius: 8px;
  align-items: flex-start;
}
.res-key {
  font-size: 12px;
  color: #9ca3af;
  flex-shrink: 0;
  padding-top: 2px;
}
.res-val {
  flex: 1;
  font-size: 12.5px;
  color: #1f2937;
  word-break: break-all;
  line-height: 1.6;
}
.res-val.code {
  font-weight: 700;
  letter-spacing: 1px;
  color: #ff3b30;
}
.res-actions {
  display: flex;
  gap: 10px;
}
.res-btn {
  flex: 1;
  height: 40px;
  border-radius: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
}
.res-btn.ghost {
  background: #f3f4f9;
  color: #4b5563;
}
.res-btn.primary {
  background: linear-gradient(135deg, #ff7a45 0%, #ff3b30 100%);
  color: #ffffff;
  font-weight: 600;
  font-size: 13.5px;
}
.res-tip {
  font-size: 11px;
  color: #9ca3af;
  line-height: 1.7;
  text-align: center;
}
</style>
