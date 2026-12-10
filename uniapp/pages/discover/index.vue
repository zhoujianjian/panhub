<template>
  <view class="container">
    <view class="card intro">
      <text class="intro-title">搜索小贴士</text>
      <text class="intro-sub">输入课程、教材或资料名称，一次检索多个公开来源。</text>
    </view>
    <view class="card tip-card">
      <text class="tip-title">怎么搜更准</text>
      <text class="tip-text">关键词尽量具体，例如「线性代数 课后习题」；也可以试试英文名称或教材简称。</text>
    </view>
    <view class="card tip-card">
      <text class="tip-title">关于内容</text>
      <text class="tip-text">本工具仅索引互联网上已公开的分享信息，不存储、不传播任何受版权保护的内容。</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { onShareAppMessage, onShareTimeline } from "@dcloudio/uni-app";
import { DOUBAN_CATEGORIES, extractRating, extractSearchTerm, fetchDoubanHot, type DoubanCategory } from "../../api/douban";
import type { DoubanHotItem } from "../../types/api";
import { useClientConfig } from "../../composables/useClientConfig";
import { setString, STORAGE_KEYS } from "../../utils/storage";

const { getEffectiveApiBase } = useClientConfig();
const apiBase = ref("");

const activeCategory = ref<DoubanCategory>("douban-movie");
const items = ref<DoubanHotItem[]>([]);
const page = ref(1);
const hasMore = ref(false);
const loading = ref(false);
const error = ref("");

function shortTitle(title: string): string {
  return extractSearchTerm(title);
}

function rating(title: string): string {
  return extractRating(title);
}

function coverUrl(item: DoubanHotItem): string {
  const cover = String(item.cover || "").trim();
  if (!cover || !apiBase.value) return "";
  return `${apiBase.value}/img?url=${encodeURIComponent(cover)}`;
}

async function load(reset: boolean) {
  if (loading.value) return;
  loading.value = true;
  if (reset) {
    error.value = "";
    page.value = 1;
    items.value = [];
  }

  try {
    const data = await fetchDoubanHot(apiBase.value, activeCategory.value, page.value, 20);
    items.value = reset ? data.items : items.value.concat(data.items);
    hasMore.value = data.hasMore;
  } catch (e: any) {
    error.value = e?.message || "榜单加载失败，请检查网络或接口地址";
  } finally {
    loading.value = false;
  }
}

function switchCategory(cat: DoubanCategory) {
  if (cat === activeCategory.value && !error.value) return;
  activeCategory.value = cat;
  load(true);
}

/** 点榜单条目：写入待搜索词，切到首页由 onShow 消费 */
function searchItem(item: DoubanHotItem) {
  const term = shortTitle(item.title);
  if (!term) return;
  setString(STORAGE_KEYS.pendingSearchTerm, term);
  uni.switchTab({
    url: "/pages/index/index",
    fail: () => {
      // 兜底：切 tab 失败时提示用户
      uni.showToast({ title: "请切到首页搜索", icon: "none" });
    },
  });
}

onMounted(() => {
  apiBase.value = getEffectiveApiBase();
});

onShareAppMessage(() => ({
  title: "盘搜 · 资料检索",
  path: "/pages/discover/index",
}));

onShareTimeline(() => ({
  title: "盘搜 · 资料检索",
}));
</script>

<style scoped lang="scss">
.container {
  padding-bottom: 40rpx;
}

.intro {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.intro-head {
  justify-content: space-between;
}

.intro-title {
  font-size: 30rpx;
  font-weight: 600;
  color: $panhub-text;
}

.badge {
  font-size: 20rpx;
  color: #b45309;
  background: rgba(245, 158, 11, 0.14);
  border-radius: 999rpx;
  padding: 4rpx 12rpx;
}

.intro-sub {
  font-size: 24rpx;
  color: $panhub-muted;
  line-height: 1.6;
}

.section-head {
  margin: 30rpx 4rpx 16rpx;
  display: flex;
  align-items: baseline;
  gap: 12rpx;
}

.section-title {
  font-size: 30rpx;
  font-weight: 600;
  color: $panhub-text;
}

.section-hint {
  font-size: 22rpx;
}

.tabs {
  white-space: nowrap;
}

.tabs-inner {
  display: inline-flex;
  gap: 14rpx;
  padding: 2rpx 0 14rpx;
}

.tab {
  padding: 12rpx 24rpx;
  border-radius: 999rpx;
  background: #ffffff;
  border: 1px solid $panhub-border;
  font-size: 24rpx;
  color: $panhub-muted;
}

.tab-active {
  background: rgba(37, 99, 235, 0.1);
  border-color: rgba(37, 99, 235, 0.35);
  color: $panhub-primary;
  font-weight: 500;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

.item {
  display: flex;
  gap: 20rpx;
  padding: 18rpx;
}

.cover-wrap {
  position: relative;
  width: 132rpx;
  height: 176rpx;
  flex-shrink: 0;
}

.cover {
  width: 132rpx;
  height: 176rpx;
  border-radius: 12rpx;
  background: #ececf3;
}

.cover-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
}

.cover-fallback-text {
  font-size: 28rpx;
  color: $panhub-muted;
}

.rating {
  position: absolute;
  left: 8rpx;
  bottom: 8rpx;
  padding: 2rpx 10rpx;
  border-radius: 8rpx;
  background: rgba(0, 0, 0, 0.62);
  color: #ffd166;
  font-size: 20rpx;
}

.item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.item-title {
  font-size: 28rpx;
  font-weight: 500;
  color: $panhub-text;
  line-height: 1.4;
}

.item-desc {
  font-size: 22rpx;
  color: $panhub-muted;
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.item-foot {
  margin-top: auto;
  justify-content: space-between;
}

.search-hint {
  font-size: 22rpx;
  color: $panhub-primary;
}

.arrow {
  font-size: 28rpx;
  color: $panhub-muted;
}

.state-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18rpx;
  padding: 44rpx 22rpx;
}

.error-text {
  font-size: 24rpx;
  color: #dc2626;
  text-align: center;
}

.retry-btn {
  padding: 12rpx 36rpx;
}

.load-more {
  margin-top: 26rpx;
  display: flex;
  justify-content: center;
}

.load-more-btn {
  font-size: 24rpx;
  color: $panhub-primary;
  padding: 12rpx 40rpx;
}

.tip-card {
  margin-top: 30rpx;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.tip-title {
  font-size: 26rpx;
  font-weight: 600;
  color: $panhub-text;
}

.tip-text {
  font-size: 22rpx;
  color: $panhub-muted;
  line-height: 1.6;
}
</style>
