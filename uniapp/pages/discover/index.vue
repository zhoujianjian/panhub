<template>
  <view class="container">
    <!-- AI 情报：占位，先把位置留住 -->
    <view class="card intro">
      <view class="row intro-head">
        <text class="intro-title">AI 情报</text>
        <text class="badge">即将上线</text>
      </view>
      <text class="intro-sub">每日 AI 工具与行业动态精选，上线后可一键搜相关资源。</text>
    </view>

    <!-- 豆瓣榜单 -->
    <view class="section-head">
      <text class="section-title">影视榜单</text>
      <text class="muted section-hint">点片名直接搜资源</text>
    </view>

    <scroll-view class="tabs" scroll-x :show-scrollbar="false">
      <view class="tabs-inner">
        <view
          v-for="cat in DOUBAN_CATEGORIES"
          :key="cat.key"
          class="tab"
          :class="{ 'tab-active': cat.key === activeCategory }"
          @click="switchCategory(cat.key)">
          {{ cat.label }}
        </view>
      </view>
    </scroll-view>

    <view v-if="loading && items.length === 0" class="card state-card">
      <text class="muted">榜单加载中…</text>
    </view>

    <view v-else-if="error" class="card state-card">
      <text class="error-text">{{ error }}</text>
      <view class="btn retry-btn" @click="load(true)">重试</view>
    </view>

    <view v-else-if="items.length === 0" class="card state-card">
      <text class="muted">这个榜单暂时没有数据</text>
    </view>

    <view v-else class="list">
      <view
        v-for="(item, idx) in items"
        :key="`${item.title}-${idx}`"
        class="item card"
        @click="searchItem(item)">
        <view class="cover-wrap">
          <image
            v-if="coverUrl(item)"
            class="cover"
            :src="coverUrl(item)"
            mode="aspectFill"
            lazy-load />
          <view v-else class="cover cover-fallback">
            <text class="cover-fallback-text">{{ shortTitle(item.title).slice(0, 2) }}</text>
          </view>
          <view v-if="rating(item.title)" class="rating">
            {{ rating(item.title) }}
          </view>
        </view>

        <view class="item-main">
          <text class="item-title">{{ shortTitle(item.title) }}</text>
          <text class="item-desc">{{ item.desc || "暂无简介" }}</text>
          <view class="row item-foot">
            <text class="search-hint">搜资源</text>
            <text class="arrow">›</text>
          </view>
        </view>
      </view>
    </view>

    <view v-if="items.length > 0" class="load-more">
      <text v-if="loading" class="muted">加载中…</text>
      <text v-else-if="hasMore" class="load-more-btn" @click="load(false)">加载更多</text>
      <text v-else class="muted">没有更多了</text>
    </view>

    <view class="card tip-card">
      <text class="tip-title">关于榜单</text>
      <text class="tip-text">
        榜单数据来自公开的豆瓣页面，仅用于发现影视条目；点击片名会用关键词检索公开分享信息。
      </text>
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
  load(true);
});

onShareAppMessage(() => ({
  title: "盘搜 · 豆瓣影视榜单",
  path: "/pages/discover/index",
}));

onShareTimeline(() => ({
  title: "盘搜 · 豆瓣影视榜单",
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
