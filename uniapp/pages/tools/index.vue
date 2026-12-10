<template>
  <view class="container">
    <view class="card hero">
      <text class="hero-title">工具箱</text>
      <text class="hero-sub">图片、二维码、文字、编码在本机完成；视频解析需联网调用服务端。</text>
    </view>

    <view class="section-title">效率工具</view>
    <view class="grid">
      <view v-for="tool in utilTools" :key="tool.key" class="tool card" @click="open(tool)">
        <view class="tool-icon" :style="{ background: tool.bg, color: tool.fg }">
          {{ tool.badge }}
        </view>
        <view class="tool-text">
          <text class="tool-name">{{ tool.name }}</text>
          <text class="tool-desc">{{ tool.desc }}</text>
        </view>
      </view>
    </view>

    <view class="section-title">搜索与内容</view>
    <view class="grid">
      <view v-for="tool in contentTools" :key="tool.key" class="tool card" @click="open(tool)">
        <view class="tool-icon" :style="{ background: tool.bg, color: tool.fg }">
          {{ tool.badge }}
        </view>
        <view class="tool-text">
          <text class="tool-name">{{ tool.name }}</text>
          <text class="tool-desc">{{ tool.desc }}</text>
        </view>
      </view>
    </view>

    <view class="card tip-card">
      <text class="tip-title">还想要什么工具？</text>
      <text class="tip-text">在「我的 - 意见反馈」说一声，需求多的先做。新工具都会做成免登录、离线可用的形态。</text>
    </view>

    <view class="footer-note">图片、二维码、文字、编码均在本机完成，不采集不上传；视频解析需联网请求服务端。</view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { onShow, onShareAppMessage, onShareTimeline } from "@dcloudio/uni-app";
import { OPS_DEFAULT } from "../../config/ops";
import { fetchParseConfig } from "../../api/parse";

interface ToolItem {
  key: string;
  name: string;
  desc: string;
  badge: string;
  bg: string;
  fg: string;
  action: "tab" | "navigate";
  url: string;
}

const utilTools: ToolItem[] = [
  {
    key: "image",
    name: "图片压缩",
    desc: "本地压到更小",
    badge: "图",
    bg: "rgba(219, 39, 119, 0.10)",
    fg: "#db2777",
    action: "navigate",
    url: "/pages/tool/image/index",
  },
  {
    key: "qrcode",
    name: "二维码",
    desc: "生成与识别",
    badge: "码",
    bg: "rgba(22, 163, 74, 0.10)",
    fg: "#16a34a",
    action: "navigate",
    url: "/pages/tool/qrcode/index",
  },
  {
    key: "text",
    name: "文本工具",
    desc: "字数与批量整理",
    badge: "文",
    bg: "rgba(2, 132, 199, 0.10)",
    fg: "#0284c7",
    action: "navigate",
    url: "/pages/tool/text/index",
  },
  {
    key: "codec",
    name: "编码转换",
    desc: "Base64 / 时间戳",
    badge: "转",
    bg: "rgba(234, 88, 12, 0.10)",
    fg: "#ea580c",
    action: "navigate",
    url: "/pages/tool/codec/index",
  },
];

const parseTool: ToolItem = {
  key: "parse",
  name: "视频解析",
  desc: "粘贴分享链接取直链",
  badge: "析",
  bg: "rgba(124, 58, 237, 0.10)",
  fg: "#7c3aed",
  action: "navigate",
  url: "/pages/tool/parse/index",
};

/**
 * 视频解析入口由服务端 /config 的 videoParseEnabled 控制：
 * 提审期间关掉 VIDEO_PARSE_ENABLED 即可隐藏入口，无需发版。
 * 请求失败时保持显示，避免服务瞬时抖动导致入口消失。
 */
const showParseTool = ref(true);
const contentTools = computed<ToolItem[]>(() => [
  ...(showParseTool.value ? [parseTool] : []),
  {
    key: "search",
    name: "资料检索",
    desc: "多源聚合搜索",
    badge: "搜",
    bg: "rgba(37, 99, 235, 0.10)",
    fg: "#2563eb",
    action: "tab",
    url: "/pages/index/index",
  },
  {
    key: "boards",
    name: "热门榜单",
    desc: "口碑与热度排行",
    badge: "榜",
    bg: "rgba(16, 185, 129, 0.10)",
    fg: "#0f9d76",
    action: "tab",
    url: "/pages/discover/index",
  },
  {
    key: "history",
    name: "搜索历史",
    desc: "最近搜过的词",
    badge: "史",
    bg: "rgba(245, 158, 11, 0.12)",
    fg: "#b45309",
    action: "tab",
    url: "/pages/mine/index",
  },
  {
    key: "settings",
    name: "设置",
    desc: "来源与检索参数",
    badge: "设",
    bg: "rgba(107, 114, 128, 0.10)",
    fg: "#4b5563",
    action: "navigate",
    url: "/pages/settings/index",
  },
]);

onShow(() => {
  fetchParseConfig(OPS_DEFAULT.defaultParseApiBase)
    .then((cfg) => {
      showParseTool.value = cfg.videoParseEnabled;
    })
    .catch(() => {});
});

function open(tool: ToolItem) {
  if (tool.action === "tab") {
    uni.switchTab({ url: tool.url });
    return;
  }
  uni.navigateTo({ url: tool.url });
}

onShareAppMessage(() => ({
  title: "工具箱 · 图片压缩 / 二维码 / 文本 / 编码",
  path: "/pages/tools/index",
}));
onShareTimeline(() => ({ title: "工具箱 · 图片压缩 / 二维码 / 文本 / 编码" }));
</script>

<style scoped lang="scss">
.hero {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  background: linear-gradient(180deg, #eff4ff 0%, #ffffff 70%);
}

.hero-title {
  font-size: 32rpx;
  font-weight: 700;
  color: #111827;
}

.hero-sub {
  font-size: 22rpx;
  color: #8b93a1;
  line-height: 1.6;
}

.section-title {
  margin: 32rpx 6rpx 16rpx;
  font-size: 26rpx;
  font-weight: 600;
  color: #111827;
}

.grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.tool {
  width: calc((100% - 16rpx) / 2);
  box-sizing: border-box;
  padding: 24rpx 22rpx;
  display: flex;
  align-items: center;
  gap: 18rpx;
}

.tool-icon {
  flex-shrink: 0;
  width: 76rpx;
  height: 76rpx;
  border-radius: 22rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 30rpx;
  font-weight: 600;
}

.tool-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.tool-name {
  font-size: 26rpx;
  font-weight: 600;
  color: #111827;
}

.tool-desc {
  font-size: 21rpx;
  color: #9ca3af;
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
  color: #111827;
}

.tip-text {
  font-size: 23rpx;
  color: #9ca3af;
  line-height: 1.6;
}

.footer-note {
  margin: 28rpx 8rpx 40rpx;
  font-size: 21rpx;
  color: #b0b5bd;
  text-align: center;
  line-height: 1.5;
}
</style>
