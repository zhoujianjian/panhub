<template>
  <view class="page">
    <!-- 搜索 -->
    <view class="search-wrap">
      <view class="search-box">
        <text class="search-icon">🔍</text>
        <input
          class="search-input"
          v-model="keyword"
          type="text"
          placeholder="搜课程、技能、资料"
          placeholder-class="ph"
          confirm-type="search"
        />
        <text v-if="keyword" class="search-clear" @click="keyword = ''">✕</text>
      </view>
    </view>

    <!-- 分类 -->
    <scroll-view scroll-x class="cats" :show-scrollbar="false">
      <view class="cats-inner">
        <view
          v-for="c in catList"
          :key="c"
          class="cat"
          :class="{ active: c === activeCat }"
          @click="activeCat = c"
        >
          <text class="cat-text">{{ c }}</text>
        </view>
      </view>
    </scroll-view>

    <!-- 主推位 -->
    <view v-if="showBanner" class="banner-wrap">
      <swiper
        class="banner"
        :indicator-dots="true"
        indicator-color="rgba(255,255,255,0.4)"
        indicator-active-color="#ffffff"
        :autoplay="true"
        :interval="4000"
        :duration="400"
        :circular="true"
      >
        <swiper-item v-for="b in banners" :key="b.id">
          <view class="banner-item" :style="coverStyle(b.cover)" @click="openDetail(b)">
            <text class="banner-tag">{{ b.category }}</text>
            <text class="banner-title">{{ b.title }}</text>
            <text class="banner-sub">
              {{ b.price === 0 ? "免费学习" : "¥" + b.price }} · {{ b.sales }} 人学过
            </text>
          </view>
        </swiper-item>
      </swiper>
    </view>

    <!-- 统计条 -->
    <view class="stat-bar">
      <text class="stat-text">{{ activeCat === "全部" ? "全部课程" : activeCat }} · {{ filtered.length }} 门</text>
      <text class="stat-hint">{{ loading ? "加载中" : sourceLabel }}</text>
    </view>

    <!-- 课程列表 -->
    <view class="list">
      <view v-for="item in filtered" :key="item.id" class="card" @click="openDetail(item)">
        <view class="cover" :style="coverStyle(item.cover)">
          <text class="cover-text">{{ item.title.slice(0, 1) }}</text>
        </view>
        <view class="meta">
          <text class="title">{{ item.title }}</text>
          <view class="tags">
            <text v-for="(t, i) in item.tags" :key="i" class="tag">{{ t }}</text>
          </view>
          <view class="price-row">
            <text class="price" :class="{ free: item.price === 0 }">
              {{ item.price === 0 ? "免费" : "¥" + item.price }}
            </text>
            <text v-if="item.originPrice && item.originPrice > item.price" class="origin">
              ¥{{ item.originPrice }}
            </text>
            <text class="sales">{{ formatSales(item.sales) }}人学过</text>
          </view>
        </view>
      </view>

      <view v-if="!filtered.length && !loading" class="empty">
        <text class="empty-title">没有匹配的课程</text>
        <text class="empty-sub">换个关键词，或者点上面的分类看看</text>
      </view>
    </view>

    <view class="footer-note">
      课程由管理员统一维护，内容与链接以详情页为准。本站仅做信息聚合，不存储任何课程文件。
    </view>

    <!-- 详情弹层 -->
    <view v-if="detail" class="mask" @click="detail = null">
      <view class="sheet" @click.stop>
        <view class="sheet-cover" :style="coverStyle(detail.cover)">
          <text class="sheet-cover-text">{{ detail.title.slice(0, 1) }}</text>
        </view>
        <text class="sheet-title">{{ detail.title }}</text>
        <view class="sheet-tags">
          <text class="sheet-cat">{{ detail.category }}</text>
          <text v-for="(t, i) in detail.tags" :key="i" class="tag">{{ t }}</text>
        </view>
        <text class="sheet-desc">{{ detail.desc || "暂无介绍" }}</text>
        <view class="sheet-price-row">
          <text class="price" :class="{ free: detail.price === 0 }">
            {{ detail.price === 0 ? "免费" : "¥" + detail.price }}
          </text>
          <text v-if="detail.originPrice && detail.originPrice > detail.price" class="origin">
            ¥{{ detail.originPrice }}
          </text>
          <text class="sales">{{ formatSales(detail.sales) }}人学过</text>
        </view>
        <view class="sheet-actions">
          <view class="btn ghost" @click="detail = null">关闭</view>
          <view class="btn primary" @click="onAction">{{ detail.link ? "复制领取链接" : "了解详情" }}</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { fetchCourses } from "../../api/courses";
import {
  coverStyle,
  FALLBACK_CATEGORIES,
  FALLBACK_COURSES,
  type CourseItem,
} from "../../config/courses.data";
import { useClientConfig } from "../../composables/useClientConfig";

const ALL = "全部";

const { getEffectiveApiBase } = useClientConfig();

const keyword = ref("");
const activeCat = ref(ALL);
const categories = ref<string[]>([...FALLBACK_CATEGORIES]);
const items = ref<CourseItem[]>([...FALLBACK_COURSES]);
const source = ref<"remote" | "fallback">("fallback");
const loading = ref(true);
const detail = ref<CourseItem | null>(null);

const catList = computed(() => [ALL, ...categories.value]);

const sourceLabel = computed(() =>
  source.value === "remote" ? "每日更新" : "离线内容"
);

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return items.value.filter((it) => {
    if (activeCat.value !== ALL && it.category !== activeCat.value) return false;
    if (!kw) return true;
    const hay = `${it.title} ${it.desc} ${it.tags.join(" ")} ${it.category}`.toLowerCase();
    return hay.includes(kw);
  });
});

const banners = computed(() => {
  const feat = items.value.filter((x) => x.featured);
  return (feat.length ? feat : items.value).slice(0, 3);
});

const showBanner = computed(
  () => !keyword.value.trim() && activeCat.value === ALL && banners.value.length > 0
);

function formatSales(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
  return String(n || 0);
}

function openDetail(item: CourseItem) {
  detail.value = item;
}

async function onAction() {
  const item = detail.value;
  if (!item) return;
  if (item.link) {
    uni.setClipboardData({
      data: item.link,
      success: () => {
        uni.showToast({ title: "链接已复制", icon: "success" });
        detail.value = null;
      },
    });
    return;
  }
  uni.showModal({
    title: item.title,
    content: "该课程详情与领取方式正在接入，可先在「我的」页联系管理员获取。",
    showCancel: false,
    confirmText: "知道了",
  });
}

async function load() {
  loading.value = true;
  try {
    const apiBase = getEffectiveApiBase();
    const res = await fetchCourses(apiBase);
    if (res.items.length) {
      items.value = res.items;
      categories.value = res.categories;
      source.value = res.source;
      // 当前选中的分类若被后台删掉，回落到「全部」
      if (activeCat.value !== ALL && !res.categories.includes(activeCat.value)) {
        activeCat.value = ALL;
      }
    }
  } finally {
    loading.value = false;
  }
}

onMounted(load);
onShow(() => {
  if (!loading.value) load();
});
</script>

<style scoped>
.page {
  min-height: 100vh;
  background: #f3f4f9;
  padding-bottom: 24px;
}

/* 搜索 */
.search-wrap {
  padding: 12px 14px 8px;
  background: #ffffff;
}
.search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 12px;
  background: #f3f4f9;
  border-radius: 19px;
}
.search-icon {
  font-size: 14px;
  opacity: 0.6;
}
.search-input {
  flex: 1;
  font-size: 14px;
  color: #1f2937;
}
.ph {
  color: #9ca3af;
  font-size: 14px;
}
.search-clear {
  font-size: 13px;
  color: #9ca3af;
  padding: 4px;
}

/* 分类 */
.cats {
  background: #ffffff;
  border-bottom: 1px solid #eef0f5;
  white-space: nowrap;
}
.cats-inner {
  display: flex;
  padding: 4px 10px 10px;
}
.cat {
  padding: 6px 12px;
  margin-right: 4px;
  border-radius: 14px;
  flex-shrink: 0;
}
.cat-text {
  font-size: 13.5px;
  color: #4b5563;
}
.cat.active {
  background: #e8f7ee;
}
.cat.active .cat-text {
  color: #07c160;
  font-weight: 600;
}

/* 主推 */
.banner-wrap {
  padding: 12px 14px 0;
}
.banner {
  height: 132px;
  border-radius: 12px;
  overflow: hidden;
}
.banner-item {
  height: 132px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  border-radius: 12px;
}
.banner-tag {
  align-self: flex-start;
  font-size: 11px;
  color: #ffffff;
  background: rgba(0, 0, 0, 0.22);
  padding: 2px 8px;
  border-radius: 8px;
}
.banner-title {
  font-size: 16px;
  font-weight: 700;
  color: #ffffff;
  line-height: 1.35;
}
.banner-sub {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.9);
}

/* 统计条 */
.stat-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 16px 8px;
}
.stat-text {
  font-size: 13px;
  color: #374151;
  font-weight: 600;
}
.stat-hint {
  font-size: 11.5px;
  color: #9ca3af;
}

/* 列表 */
.list {
  padding: 0 14px;
}
.card {
  display: flex;
  gap: 12px;
  background: #ffffff;
  border-radius: 12px;
  padding: 12px;
  margin-bottom: 10px;
}
.cover {
  width: 76px;
  height: 76px;
  border-radius: 10px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.cover-text {
  font-size: 28px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.92);
}
.meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.title {
  font-size: 14px;
  font-weight: 600;
  color: #111827;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.tag {
  font-size: 10.5px;
  color: #6b7280;
  background: #f3f4f9;
  padding: 2px 6px;
  border-radius: 4px;
}
.price-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.price {
  font-size: 16px;
  font-weight: 700;
  color: #ff4d4f;
}
.price.free {
  color: #07c160;
}
.origin {
  font-size: 11px;
  color: #c0c4cc;
  text-decoration: line-through;
}
.sales {
  font-size: 11px;
  color: #9ca3af;
  margin-left: auto;
}

/* 空态 */
.empty {
  padding: 48px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.empty-title {
  font-size: 14px;
  color: #6b7280;
}
.empty-sub {
  font-size: 12px;
  color: #9ca3af;
}

.footer-note {
  padding: 18px 20px 8px;
  font-size: 11px;
  color: #9ca3af;
  line-height: 1.6;
  text-align: center;
}

/* 详情弹层 */
.mask {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: flex-end;
  z-index: 99;
}
.sheet {
  width: 100%;
  background: #ffffff;
  border-radius: 16px 16px 0 0;
  padding: 20px 18px calc(20px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.sheet-cover {
  align-self: center;
  width: 64px;
  height: 64px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.sheet-cover-text {
  font-size: 24px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.92);
}
.sheet-title {
  font-size: 16px;
  font-weight: 700;
  color: #111827;
  text-align: center;
  line-height: 1.4;
}
.sheet-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: center;
}
.sheet-cat {
  font-size: 10.5px;
  color: #07c160;
  background: #e8f7ee;
  padding: 2px 8px;
  border-radius: 4px;
}
.sheet-desc {
  font-size: 13px;
  color: #4b5563;
  line-height: 1.65;
}
.sheet-price-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 4px 0;
}
.sheet-actions {
  display: flex;
  gap: 10px;
  margin-top: 6px;
}
.btn {
  flex: 1;
  height: 42px;
  border-radius: 21px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
}
.btn.ghost {
  background: #f3f4f9;
  color: #6b7280;
}
.btn.primary {
  background: #07c160;
  color: #ffffff;
  font-weight: 600;
}
</style>
