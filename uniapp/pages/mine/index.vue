<template>
  <view class="container">
    <view class="card profile">
      <view class="avatar">
        <text class="avatar-text">盘</text>
      </view>
      <view class="profile-main">
        <text class="profile-name">本地模式</text>
        <text class="profile-desc">暂未登录，历史记录只保存在本机</text>
      </view>
    </view>

    <view class="card">
      <view class="row section-head">
        <text class="section-title">搜索历史</text>
        <text v-if="history.length > 0" class="muted clear" @click="clearHistory">清空</text>
      </view>

      <view v-if="history.length === 0" class="empty">
        <text class="muted">还没有搜索记录</text>
      </view>
      <view v-else class="tags">
        <view v-for="term in history" :key="term" class="tag" @click="searchTerm(term)">
          {{ term }}
        </view>
      </view>
    </view>

    <view class="card menu">
      <view class="menu-item" @click="goResources">
        <view class="menu-left">
          <view class="menu-icon" style="background: rgba(245, 158, 11, 0.14); color: #b45309;">库</view>
          <view class="menu-text">
            <text class="menu-title">我的资源库</text>
            <text class="menu-desc">更新自有资源 · 搜索优先展示</text>
          </view>
        </view>
        <text class="arrow">›</text>
      </view>

      <view class="menu-item" @click="goSettings">
        <view class="menu-left">
          <view class="menu-icon" style="background: rgba(37, 99, 235, 0.10); color: #2563eb;">设</view>
          <view class="menu-text">
            <text class="menu-title">搜索设置</text>
            <text class="menu-desc">来源、并发、超时</text>
          </view>
        </view>
        <text class="arrow">›</text>
      </view>

      <view class="menu-item" @click="goDiscover">
        <view class="menu-left">
          <view class="menu-icon" style="background: rgba(16, 185, 129, 0.12); color: #0f9d76;">榜</view>
          <view class="menu-text">
            <text class="menu-title">热门榜单</text>
            <text class="menu-desc">豆瓣 Top250 / 口碑榜</text>
          </view>
        </view>
        <text class="arrow">›</text>
      </view>

      <view class="menu-item" @click="notReady('收藏夹')">
        <view class="menu-left">
          <view class="menu-icon" style="background: rgba(245, 158, 11, 0.14); color: #b45309;">藏</view>
          <view class="menu-text">
            <text class="menu-title">我的收藏</text>
            <text class="menu-desc">即将上线</text>
          </view>
        </view>
        <text class="arrow">›</text>
      </view>

      <view class="menu-item" @click="notReady('积分与签到')">
        <view class="menu-left">
          <view class="menu-icon" style="background: rgba(139, 92, 246, 0.12); color: #7c3aed;">积</view>
          <view class="menu-text">
            <text class="menu-title">积分与签到</text>
            <text class="menu-desc">即将上线</text>
          </view>
        </view>
        <text class="arrow">›</text>
      </view>
    </view>

    <view class="card about">
      <text class="about-title">关于盘搜</text>
      <text class="about-text">
        本工具仅检索互联网上已公开的分享信息，不存储、不传播任何受版权保护的内容。
        请勿用于检索或传播未获授权的作品，使用后果由使用者自行承担。
      </text>
      <text class="about-version">版本 1.0.0</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { onShow, onShareAppMessage, onShareTimeline } from "@dcloudio/uni-app";
import { getJson, setJson, setString, STORAGE_KEYS } from "../../utils/storage";

const history = ref<string[]>([]);

function loadHistory() {
  const list = getJson<string[]>(STORAGE_KEYS.history, []);
  history.value = Array.isArray(list) ? list.slice(0, 20) : [];
}

function clearHistory() {
  setJson(STORAGE_KEYS.history, []);
  history.value = [];
  uni.showToast({ title: "已清空", icon: "none" });
}

function searchTerm(term: string) {
  setString(STORAGE_KEYS.pendingSearchTerm, term);
  uni.switchTab({ url: "/pages/index/index" });
}

function goSettings() {
  uni.navigateTo({ url: "/pages/settings/index" });
}

function goResources() {
  uni.navigateTo({ url: "/pages/mine/resources/index" });
}

function goDiscover() {
  uni.switchTab({ url: "/pages/discover/index" });
}

function notReady(name: string) {
  uni.showToast({ title: `${name}正在开发中`, icon: "none" });
}

onShow(() => {
  loadHistory();
});

onShareAppMessage(() => ({
  title: "盘搜 · 资料检索与常用工具",
  path: "/pages/index/index",
}));

onShareTimeline(() => ({
  title: "盘搜 · 资料检索与常用工具",
}));
</script>

<style scoped lang="scss">
.profile {
  display: flex;
  align-items: center;
  gap: 20rpx;
}

.avatar {
  width: 96rpx;
  height: 96rpx;
  border-radius: 50%;
  background: rgba(37, 99, 235, 0.1);
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar-text {
  font-size: 36rpx;
  font-weight: 600;
  color: $panhub-primary;
}

.profile-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.profile-name {
  font-size: 30rpx;
  font-weight: 600;
  color: $panhub-text;
}

.profile-desc {
  font-size: 22rpx;
  color: $panhub-muted;
}

.section-head {
  justify-content: space-between;
}

.section-title {
  font-size: 28rpx;
  font-weight: 600;
  color: $panhub-text;
}

.clear {
  font-size: 22rpx;
}

.empty {
  padding: 26rpx 0 8rpx;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx;
  margin-top: 18rpx;
}

.card + .card {
  margin-top: 18rpx;
}

.menu {
  padding: 6rpx 22rpx;
}

.menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22rpx 0;
  border-bottom: 1px solid $panhub-border;
}

.menu-item:last-child {
  border-bottom: none;
}

.menu-left {
  display: flex;
  align-items: center;
  gap: 18rpx;
}

.menu-icon {
  width: 64rpx;
  height: 64rpx;
  border-radius: 18rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26rpx;
  font-weight: 600;
}

.menu-text {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}

.menu-title {
  font-size: 27rpx;
  color: $panhub-text;
}

.menu-desc {
  font-size: 21rpx;
  color: $panhub-muted;
}

.arrow {
  font-size: 30rpx;
  color: #c4c4cc;
}

.about {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.about-title {
  font-size: 26rpx;
  font-weight: 600;
  color: $panhub-text;
}

.about-text {
  font-size: 22rpx;
  color: $panhub-muted;
  line-height: 1.7;
}

.about-version {
  font-size: 20rpx;
  color: #a1a1aa;
}
</style>
