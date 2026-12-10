<template>
  <view class="container">
    <view class="card hero">
      <text class="hero-title">工具箱</text>
      <text class="hero-sub">搜索与常用小工具集中在这里，新工具会陆续上线</text>
    </view>

    <view class="section-title">已上线</view>
    <view class="grid">
      <view
        v-for="tool in onlineTools"
        :key="tool.key"
        class="tool card"
        @click="onToolTap(tool)">
        <view class="tool-icon" :style="{ background: tool.bg, color: tool.fg }">
          {{ tool.badge }}
        </view>
        <text class="tool-name">{{ tool.name }}</text>
        <text class="tool-desc">{{ tool.desc }}</text>
      </view>
    </view>

    <view class="section-title">即将上线</view>
    <view class="grid">
      <view
        v-for="tool in comingTools"
        :key="tool.key"
        class="tool card tool-disabled"
        @click="onComingTap(tool)">
        <view class="tool-icon" :style="{ background: tool.bg, color: tool.fg }">
          {{ tool.badge }}
        </view>
        <text class="tool-name">{{ tool.name }}</text>
        <text class="tool-desc">{{ tool.desc }}</text>
      </view>
    </view>

    <view class="card tip-card">
      <text class="tip-title">想先要哪个工具？</text>
      <text class="tip-text">在「我的 - 意见反馈」告诉我们，需求多的优先排期。</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { onShareAppMessage, onShareTimeline } from "@dcloudio/uni-app";

interface ToolItem {
  key: string;
  name: string;
  desc: string;
  badge: string;
  bg: string;
  fg: string;
  /** 已上线工具的跳转方式 */
  action?: "search" | "discover" | "mine" | "settings";
}

const onlineTools: ToolItem[] = [
  {
    key: "search",
    name: "网盘搜索",
    desc: "多源聚合检索",
    badge: "搜",
    bg: "rgba(37, 99, 235, 0.10)",
    fg: "#2563eb",
    action: "search",
  },
  {
    key: "douban",
    name: "豆瓣榜单",
    desc: "按榜单找片",
    badge: "榜",
    bg: "rgba(16, 185, 129, 0.12)",
    fg: "#0f9d76",
    action: "discover",
  },
  {
    key: "history",
    name: "搜索历史",
    desc: "最近搜过的词",
    badge: "史",
    bg: "rgba(245, 158, 11, 0.14)",
    fg: "#b45309",
    action: "mine",
  },
  {
    key: "settings",
    name: "搜索设置",
    desc: "来源与并发",
    badge: "设",
    bg: "rgba(107, 114, 128, 0.12)",
    fg: "#4b5563",
    action: "settings",
  },
];

const comingTools: ToolItem[] = [
  { key: "video", name: "视频解析", desc: "短视频去水印", badge: "视", bg: "rgba(139, 92, 246, 0.12)", fg: "#7c3aed" },
  { key: "image", name: "图片压缩", desc: "本地处理", badge: "图", bg: "rgba(236, 72, 153, 0.12)", fg: "#db2777" },
  { key: "text", name: "文案提取", desc: "图片转文字", badge: "文", bg: "rgba(14, 165, 233, 0.12)", fg: "#0284c7" },
  { key: "qrcode", name: "二维码", desc: "生成与识别", badge: "码", bg: "rgba(34, 197, 94, 0.12)", fg: "#16a34a" },
  { key: "convert", name: "格式转换", desc: "文档互转", badge: "转", bg: "rgba(249, 115, 22, 0.12)", fg: "#ea580c" },
  { key: "ai", name: "AI 摘要", desc: "长文速读", badge: "AI", bg: "rgba(99, 102, 241, 0.12)", fg: "#4f46e5" },
];

function onToolTap(tool: ToolItem) {
  if (tool.action === "search") {
    uni.switchTab({ url: "/pages/index/index" });
    return;
  }
  if (tool.action === "discover") {
    uni.switchTab({ url: "/pages/discover/index" });
    return;
  }
  if (tool.action === "mine") {
    uni.switchTab({ url: "/pages/mine/index" });
    return;
  }
  if (tool.action === "settings") {
    uni.navigateTo({ url: "/pages/settings/index" });
  }
}

function onComingTap(tool: ToolItem) {
  uni.showToast({ title: `${tool.name}正在开发中`, icon: "none" });
}

onShareAppMessage(() => ({
  title: "盘搜 · 工具箱",
  path: "/pages/tools/index",
}));

onShareTimeline(() => ({
  title: "盘搜 · 工具箱",
}));
</script>

<style scoped lang="scss">
.hero {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.hero-title {
  font-size: 38rpx;
  font-weight: 600;
  color: $panhub-text;
}

.hero-sub {
  font-size: 24rpx;
  color: $panhub-muted;
  line-height: 1.6;
}

.section-title {
  margin: 30rpx 4rpx 16rpx;
  font-size: 26rpx;
  font-weight: 600;
  color: $panhub-text;
}

.grid {
  display: flex;
  flex-wrap: wrap;
  gap: 18rpx;
}

.tool {
  width: calc((100% - 36rpx) / 3);
  box-sizing: border-box;
  padding: 22rpx 14rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
}

.tool-disabled {
  opacity: 0.62;
}

.tool-icon {
  width: 84rpx;
  height: 84rpx;
  border-radius: 26rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 32rpx;
  font-weight: 600;
}

.tool-name {
  font-size: 26rpx;
  font-weight: 500;
  color: $panhub-text;
}

.tool-desc {
  font-size: 20rpx;
  color: $panhub-muted;
  text-align: center;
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
  font-size: 24rpx;
  color: $panhub-muted;
  line-height: 1.6;
}
</style>
