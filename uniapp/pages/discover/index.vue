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
          placeholder="搜副业、技能、资料"
          placeholder-class="ph"
          confirm-type="search"
        />
        <text v-if="keyword" class="search-clear" @click="keyword = ''">✕</text>
      </view>
    </view>

    <!-- 解锁方式分类（带图标） -->
    <scroll-view scroll-x class="tabs" :show-scrollbar="false">
      <view class="tabs-inner">
        <view
          v-for="t in UNLOCK_TABS"
          :key="t.key"
          class="tab"
          :class="{ active: t.key === activeUnlock }"
          @click="activeUnlock = t.key"
        >
          <view
            class="tab-icon"
            :style="{
              background: t.key === activeUnlock ? t.color : t.color + '1a',
            }"
          >
            <text class="tab-emoji">{{ t.icon }}</text>
          </view>
          <text class="tab-label" :class="{ on: t.key === activeUnlock }">{{ t.label }}</text>
        </view>
      </view>
    </scroll-view>

    <!-- 内容分类 -->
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

    <!-- 统计条 -->
    <view class="stat-bar">
      <text class="stat-text">共 {{ filtered.length }} 份资料</text>
      <text class="stat-hint">{{ loading ? "加载中" : sourceLabel }}</text>
    </view>

    <!-- 双列瀑布流 -->
    <view class="waterfall">
      <view class="col">
        <view
          v-for="it in colLeft"
          :key="it.id"
          class="card"
          @click="openItem(it)"
        >
          <view class="card-cover" :style="coverStyle(it.cover) + coverHeight(it)">
            <image v-if="it.coverUrl" class="cover-img" :src="it.coverUrl" mode="aspectFill" />
            <text v-else class="cover-headline">{{ coverHeadline(it.title) }}</text>
            <view class="cover-badge" :class="'u-' + it.unlockType">
              {{ unlockLabel(it.unlockType) }}
            </view>
          </view>
          <view class="card-body">
            <text class="card-title">{{ it.title }}</text>
            <view class="card-foot">
              <text class="pill" :class="'u-' + it.unlockType">
                {{ unlockLabel(it.unlockType) }}
              </text>
              <text class="foot-num">{{ formatViews(it.views) }}人领</text>
            </view>
          </view>
        </view>
      </view>

      <view class="col">
        <view
          v-for="it in colRight"
          :key="it.id"
          class="card"
          @click="openItem(it)"
        >
          <view class="card-cover" :style="coverStyle(it.cover) + coverHeight(it)">
            <image v-if="it.coverUrl" class="cover-img" :src="it.coverUrl" mode="aspectFill" />
            <text v-else class="cover-headline">{{ coverHeadline(it.title) }}</text>
            <view class="cover-badge" :class="'u-' + it.unlockType">
              {{ unlockLabel(it.unlockType) }}
            </view>
          </view>
          <view class="card-body">
            <text class="card-title">{{ it.title }}</text>
            <view class="card-foot">
              <text class="pill" :class="'u-' + it.unlockType">
                {{ unlockLabel(it.unlockType) }}
              </text>
              <text class="foot-num">{{ formatViews(it.views) }}人领</text>
            </view>
          </view>
        </view>
      </view>
    </view>

    <view v-if="!filtered.length && !loading" class="empty">
      <text class="empty-title">这个分类还没有内容</text>
      <text class="empty-sub">换个分类或清空搜索词看看</text>
    </view>

    <view class="footer-note">
      全部内容免费领取，不需要付费。本站仅聚合网盘分享信息，不存储、不上传任何文件。
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { fetchCourses } from "../../api/courses";
import {
  coverHeadline,
  coverStyle,
  FALLBACK_CATEGORIES,
  FALLBACK_COURSES,
  formatViews,
  UNLOCK_LABEL,
  UNLOCK_TABS,
  type CourseItem,
  type UnlockType,
} from "../../config/courses.data";
import { useClientConfig } from "../../composables/useClientConfig";

const ALL = "全部";
const CACHE_KEY = "panhub.courses.cache";

const { getEffectiveApiBase } = useClientConfig();

const keyword = ref("");
const activeUnlock = ref<UnlockType | "all">("all");
const activeCat = ref(ALL);
const categories = ref<string[]>([...FALLBACK_CATEGORIES]);
const items = ref<CourseItem[]>([...FALLBACK_COURSES]);
const source = ref<"remote" | "fallback">("fallback");
const loading = ref(true);

const catList = computed(() => [ALL, ...categories.value]);

const sourceLabel = computed(() =>
  source.value === "remote" ? "每日更新" : "离线内容"
);

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return items.value.filter((it) => {
    if (activeUnlock.value !== "all" && it.unlockType !== activeUnlock.value) return false;
    if (activeCat.value !== ALL && it.category !== activeCat.value) return false;
    if (!kw) return true;
    const hay = `${it.title} ${it.desc} ${(it.tags || []).join(" ")} ${it.category}`.toLowerCase();
    return hay.includes(kw);
  });
});

/** 双列分配：按顺序奇偶分，保证两列数量接近 */
const colLeft = computed(() => filtered.value.filter((_, i) => i % 2 === 0));
const colRight = computed(() => filtered.value.filter((_, i) => i % 2 === 1));

const HEIGHTS = [140, 168, 128, 152, 176, 134];

/** 用 id 派生一个稳定的封面高度，做出瀑布流的错落感 */
function coverHeight(it: CourseItem): string {
  let h = 0;
  for (let i = 0; i < it.id.length; i += 1) h = (h * 31 + it.id.charCodeAt(i)) % 997;
  return `height:${HEIGHTS[h % HEIGHTS.length]}px;`;
}

function unlockLabel(t: UnlockType): string {
  return UNLOCK_LABEL[t] || "限时免费";
}

function openItem(it: CourseItem) {
  uni.navigateTo({
    url: `/pages/course/detail?id=${encodeURIComponent(it.id)}`,
  });
}

async function load() {
  loading.value = true;
  try {
    const res = await fetchCourses(getEffectiveApiBase());
    if (res.items.length) {
      items.value = res.items;
      categories.value = res.categories;
      source.value = res.source;
      if (activeCat.value !== ALL && !res.categories.includes(activeCat.value)) {
        activeCat.value = ALL;
      }
      // 写一份缓存给详情页秒开用
      try {
        uni.setStorageSync(CACHE_KEY, res.items);
      } catch {
        /* 存储满了也不影响主流程 */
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
  background: #f5f6fa;
  padding-bottom: 20px;
}

/* 搜索 */
.search-wrap {
  padding: 10px 12px 6px;
  background: #ffffff;
}
.search-box {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 12px;
  background: #f3f4f9;
  border-radius: 18px;
}
.search-icon {
  font-size: 13px;
  opacity: 0.55;
}
.search-input {
  flex: 1;
  font-size: 13.5px;
  color: #1f2937;
}
.ph {
  color: #9ca3af;
  font-size: 13.5px;
}
.search-clear {
  font-size: 12px;
  color: #9ca3af;
  padding: 4px;
}

/* 解锁方式 tabs */
.tabs {
  background: #ffffff;
  white-space: nowrap;
}
.tabs-inner {
  display: flex;
  padding: 4px 6px 8px;
}
.tab {
  width: 20%;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
}
.tab-icon {
  width: 38px;
  height: 38px;
  border-radius: 19px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.15s ease;
}
.tab.active .tab-icon {
  transform: scale(1.06);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.12);
}
.tab-emoji {
  font-size: 17px;
  line-height: 1;
}
.tab-label {
  font-size: 11.5px;
  color: #6b7280;
}
.tab-label.on {
  color: #111827;
  font-weight: 700;
}

/* 内容分类 */
.cats {
  background: #ffffff;
  border-bottom: 1px solid #f0f1f5;
  white-space: nowrap;
}
.cats-inner {
  display: flex;
  padding: 0 10px 8px;
}
.cat {
  padding: 4px 9px;
  margin-right: 2px;
  border-radius: 11px;
  flex-shrink: 0;
}
.cat-text {
  font-size: 12px;
  color: #9ca3af;
}
.cat.active {
  background: #f3f4f9;
}
.cat.active .cat-text {
  color: #374151;
  font-weight: 600;
}

/* 统计条 */
.stat-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px 6px;
}
.stat-text {
  font-size: 12.5px;
  color: #374151;
  font-weight: 600;
}
.stat-hint {
  font-size: 11px;
  color: #b0b4be;
}

/* 瀑布流 */
.waterfall {
  display: flex;
  gap: 9px;
  padding: 0 11px;
  align-items: flex-start;
}
.col {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
}

/* 卡片 */
.card {
  background: #ffffff;
  border-radius: 10px;
  overflow: hidden;
}
.card-cover {
  position: relative;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 12px;
  box-sizing: border-box;
}
.cover-img {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
}
.cover-headline {
  font-size: 17px;
  font-weight: 800;
  color: rgba(255, 255, 255, 0.95);
  line-height: 1.35;
  text-align: center;
  letter-spacing: 0.5px;
  z-index: 1;
}
.cover-badge {
  position: absolute;
  left: 0;
  top: 0;
  font-size: 10px;
  color: #ffffff;
  padding: 3px 7px;
  border-radius: 0 0 8px 0;
  z-index: 2;
}
.cover-badge.u-free {
  background: #ff8a00;
}
.cover-badge.u-ad {
  background: #7c5cff;
}
.cover-badge.u-share {
  background: #12b7f5;
}
.cover-badge.u-vip {
  background: #ff5d8f;
}

.card-body {
  padding: 8px 9px 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.card-title {
  font-size: 13px;
  font-weight: 600;
  color: #111827;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.pill {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 4px;
  flex-shrink: 0;
}
.pill.u-free {
  color: #07c160;
  background: #e8f7ee;
}
.pill.u-ad {
  color: #7c5cff;
  background: #f0edff;
}
.pill.u-share {
  color: #0f9cd6;
  background: #e6f6fd;
}
.pill.u-vip {
  color: #ff4d7d;
  background: #ffeaf0;
}
.foot-num {
  font-size: 10px;
  color: #b0b4be;
  flex-shrink: 0;
}

/* 空态 */
.empty {
  padding: 44px 20px;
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
  padding: 20px 22px 8px;
  font-size: 11px;
  color: #9ca3af;
  line-height: 1.65;
  text-align: center;
}
</style>
