<template>
  <view class="container">
    <!-- 居中品牌区 -->
    <view class="head">
      <view class="logo">
        <text class="logo-play">▶</text>
      </view>
      <text class="title">短视频解析</text>
      <text class="sub">粘贴分享链接，自动识别平台·在线解析</text>
    </view>

    <!-- 输入框 + 一键粘贴解析 -->
    <view class="card input-card">
      <textarea
        class="input"
        v-model="link"
        :maxlength="-1"
        auto-height
        placeholder="粘贴分享链接，自动识别平台..."
        placeholder-style="color:#9ca3af" />
      <view
        class="parse-btn"
        :class="{ busy: loading }"
        @click="pasteAndParse">
        {{ loading ? "解析中..." : "粘贴并解析" }}
      </view>
      <text v-if="error" class="error">{{ error }}</text>

      <view v-if="needAuth" class="auth-box">
        <text class="auth-tip">该解析服务需要微信认证令牌。若你已在网页端完成认证，可粘贴令牌后重试。</text>
        <input
          class="auth-input"
          v-model="tokenInput"
          placeholder="wxauth-token（可选）"
          placeholder-style="color:#9ca3af" />
        <view class="auth-save" @click="saveToken">保存令牌</view>
      </view>
    </view>

    <!-- 解析结果 -->
    <view v-if="result" class="card block result">
      <view class="result-head">
        <text class="result-title">{{ result.data?.title || result.data?.name || "解析结果" }}</text>
        <text v-if="result.platform" class="platform">{{ result.platform }}</text>
      </view>
      <text v-if="result.data?.author" class="result-author">作者：{{ result.data.author }}</text>
      <text v-if="result.data?.desc" class="result-desc">{{ result.data.desc }}</text>

      <image
        v-if="result.data?.cover && !isPlayable"
        class="cover"
        :src="result.data.cover"
        mode="widthFix" />

      <video
        v-if="isPlayable && result.data?.url"
        class="player"
        :src="result.data.url"
        controls
        :autoplay="false"
        :show-fullscreen-btn="true" />

      <scroll-view v-if="isImage" class="img-scroll" scroll-x :show-scrollbar="false">
        <view class="img-row">
          <image
            v-for="(img, i) in imageList"
            :key="i"
            class="img-item"
            :src="img"
            mode="aspectFill"
            @click="previewImage(i)" />
        </view>
      </scroll-view>

      <view v-if="videoList.length > 0" class="episodes">
        <text class="episodes-title">合集（{{ videoList.length }}）</text>
        <view
          v-for="(v, i) in videoList"
          :key="i"
          class="episode"
          @click="copy(v.url || '')">
          <text class="episode-name">{{ i + 1 }}. {{ v.title || "未命名" }}</text>
          <text class="episode-copy">复制</text>
        </view>
      </view>

      <view class="row result-actions">
        <view v-if="result.data?.url" class="btn primary" @click="copy(result.data?.url || '')">复制直链</view>
        <view v-if="result.data?.audioUrl" class="btn ghost" @click="copy(result.data?.audioUrl || '')">复制音频</view>
      </view>

      <view class="row result-actions">
        <view class="btn primary" @click="copyShareText">复制文字</view>
        <view v-if="downloadUrl" class="btn ghost" @click="downloadVideo">下载视频</view>
      </view>
    </view>

    <!-- 微信小程序 Banner 广告位（后台配置 unit-id 后自动显示） -->
    <!-- #ifdef MP-WEIXIN -->
    <view v-if="adUnitId" class="card ad-wrap">
      <ad :unit-id="adUnitId"></ad>
    </view>
    <!-- #endif -->

    <view class="footer-note">解析能力由服务端提供，链接与结果不落本地。请遵守平台条款与版权要求。</view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { onShareAppMessage, onShareTimeline } from "@dcloudio/uni-app";
import { extractShareUrl } from "../../../utils/parseLink";
import { OPS_DEFAULT } from "../../../config/ops";
import { SEARCH_API_TOKEN } from "../../../config/secret.local";
import {
  parseShareLink,
  getWxAuthToken,
  setWxAuthToken,
  type ParseResponse,
} from "../../../api/parse";

const apiBase = OPS_DEFAULT.defaultParseApiBase;
const adUnitId = OPS_DEFAULT.ads.weixinBannerUnitId;

const link = ref("");
const loading = ref(false);
const error = ref("");
const result = ref<ParseResponse | null>(null);
const needAuth = ref(false);
const tokenInput = ref(getWxAuthToken());

const imageList = computed(() => {
  const list = result.value?.data?.images;
  return Array.isArray(list) ? list.filter((x) => typeof x === "string" && x) : [];
});
const isImage = computed(() => result.value?.data?.type === "image" && imageList.value.length > 0);
const isPlayable = computed(() => {
  const t = String(result.value?.data?.type || "");
  return t === "video" || t === "live" || t === "music";
});
const videoList = computed(() => {
  const list = result.value?.data?.videos;
  return Array.isArray(list) ? list : [];
});

/** 下载入口：优先 mp4 直链，其次任意视频直链；没有就隐藏按钮 */
const downloadUrl = computed(() => {
  const d: any = result.value?.data || {};
  const candidates: unknown[] = [d.videoUrl, d.video, d.downloadUrl];
  if (Array.isArray(d.videos)) {
    for (const v of d.videos) {
      if (v && typeof v === "object") {
        candidates.push((v as any).url, (v as any).videoUrl, (v as any).playUrl);
      } else if (typeof v === "string") {
        candidates.push(v);
      }
    }
  }
  if (d.type === "video" || d.type === "live") candidates.push(d.url);
  const urls = candidates.filter(
    (u): u is string => typeof u === "string" && /^https?:\/\//i.test(u)
  );
  return urls.find((u) => /\.(mp4|m4v|mov|webm)(\?|$)/i.test(u)) || urls[0] || "";
});

/** 「粘贴并解析」：输入框已有内容就直接解析，空输入框才读剪贴板 */
function pasteAndParse() {
  if ((link.value || "").trim()) {
    runParse();
    return;
  }
  uni.getClipboardData({
    success: (res) => {
      const v = String(res?.data || "").trim();
      const u = extractShareUrl(v);
      if (u) link.value = u;
      runParse();
    },
    fail: () => {
      runParse();
    },
  });
}

function saveToken() {
  setWxAuthToken(tokenInput.value);
  uni.showToast({ title: "已保存", icon: "success", duration: 1000 });
}

function copy(text: string) {
  const v = String(text || "");
  if (!v) return;
  uni.setClipboardData({
    data: v,
    success: () => uni.showToast({ title: "已复制", icon: "success", duration: 1000 }),
  });
}

/** 复制标题 + 作者 + 正文，方便二次发布 */
function copyShareText() {
  const d: any = result.value?.data || {};
  const text = [
    d.title || d.name,
    d.author ? `作者：${d.author}` : "",
    d.desc || d.content || d.text || d.noteDesc,
  ]
    .filter((x) => typeof x === "string" && String(x).trim())
    .join("\n");
  copy(String(text || d.url || ""));
}

/** 下载视频：先存相册，失败（域名未配置/防盗链）时复制直链兜底 */
function downloadVideo() {
  const url = downloadUrl.value;
  if (!url) return;
  uni.showLoading({ title: "下载中" });
  // 平台 CDN 域名不固定，统一经自有域名中转；只需要在微信后台配一次 downloadFile 合法域名
  const base = OPS_DEFAULT.defaultApiBase.replace(/\/+$/, "");
  const proxyUrl = `${base}/video-proxy?url=${encodeURIComponent(url)}`;
  uni.downloadFile({
    url: proxyUrl,
    header: { "X-Panhub-Token": SEARCH_API_TOKEN },
    success: (res) => {
      if (res.statusCode !== 200) {
        copy(url);
        uni.showToast({ title: "下载失败，已复制视频链接", icon: "none" });
        return;
      }
      uni.saveVideoToPhotosAlbum({
        filePath: res.tempFilePath,
        success: () => uni.showToast({ title: "已保存到相册", icon: "success" }),
        fail: () => {
          copy(url);
          uni.showToast({ title: "无法保存，已复制视频链接", icon: "none" });
        },
      });
    },
    fail: () => {
      copy(url);
      uni.showToast({ title: "下载失败，已复制视频链接", icon: "none" });
    },
    complete: () => uni.hideLoading(),
  });
}

function previewImage(index: number) {
  uni.previewImage({ urls: imageList.value, current: index });
}

/** 把服务端的技术化报错转成用户能看懂的提示 */
function friendlyParseError(msg: string): string {
  if (/数据结构不匹配|有效的小红书内容/.test(msg)) {
    return "这条链接暂时解析不了，请换成完整的分享链接再试";
  }
  return msg;
}

async function runParse() {
  const raw = (link.value || "").trim();
  if (!raw) {
    error.value = "请先粘贴分享链接，或在上方输入框手动填入";
    return;
  }
  const url = extractShareUrl(raw);
  if (!url) {
    error.value = "没识别到分享链接，请粘贴完整的分享文案或直接粘贴链接";
    return;
  }
  // 输入框回显为提取出的干净链接，避免整段文案干扰下一次解析
  if (url !== raw) link.value = url;

  loading.value = true;
  error.value = "";
  needAuth.value = false;
  result.value = null;
  try {
    const resp = await parseShareLink(apiBase, url);
    if (resp.code === 200 && resp.data) {
      result.value = resp;
      return;
    }
    if (resp.code === 401) {
      needAuth.value = true;
      error.value = resp.msg || "登录状态已失效，请重新进入小程序后重试";
      return;
    }
    error.value = friendlyParseError(resp.msg || `解析失败（code ${resp.code}）`);
  } finally {
    loading.value = false;
  }
}

onShareAppMessage(() => ({
  title: "视频解析 · 复制链接一键去水印",
  path: "/pages/tool/parse/index",
}));
onShareTimeline(() => ({
  title: "视频解析 · 复制链接一键去水印",
}));
</script>

<style scoped lang="scss">
.container {
  padding-bottom: calc(40rpx + env(safe-area-inset-bottom));
}

/* ---------- 居中品牌区 ---------- */
.head {
  padding: 56rpx 0 40rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.logo {
  width: 104rpx;
  height: 104rpx;
  border-radius: 30rpx;
  background: linear-gradient(135deg, #8b5cf6, #6366f1);
  box-shadow: 0 10rpx 24rpx rgba(99, 102, 241, 0.28);
  display: flex;
  align-items: center;
  justify-content: center;
}

.logo-play {
  margin-left: 6rpx;
  font-size: 44rpx;
  color: #ffffff;
}

.title {
  margin-top: 26rpx;
  font-size: 40rpx;
  font-weight: 700;
  color: #111827;
  letter-spacing: 0.02em;
}

.sub {
  margin-top: 14rpx;
  font-size: 23rpx;
  color: #9ca3af;
}

/* ---------- 输入与主按钮 ---------- */
.input-card {
  padding: 26rpx;
}

.input {
  width: 100%;
  min-height: 130rpx;
  padding: 22rpx;
  box-sizing: border-box;
  border-radius: 22rpx;
  background: #f4f5f8;
  font-size: 26rpx;
  color: #111827;
  line-height: 1.6;
}

.parse-btn {
  margin-top: 24rpx;
  height: 92rpx;
  border-radius: 22rpx;
  background: linear-gradient(135deg, #10b981, #059669);
  box-shadow: 0 8rpx 18rpx rgba(5, 150, 105, 0.24);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-size: 30rpx;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.parse-btn:active {
  opacity: 0.86;
}

.parse-btn.busy {
  opacity: 0.65;
}

.parse-btn.off {
  background: #d1d5db;
  box-shadow: none;
}

.error {
  display: block;
  margin-top: 18rpx;
  padding: 16rpx 18rpx;
  border-radius: 14rpx;
  background: rgba(220, 38, 38, 0.06);
  color: #b91c1c;
  font-size: 23rpx;
  line-height: 1.6;
}

.auth-box {
  margin-top: 20rpx;
  padding: 20rpx;
  border-radius: 16rpx;
  background: rgba(180, 83, 9, 0.06);
}

.auth-tip {
  font-size: 22rpx;
  color: #92400e;
  line-height: 1.6;
}

.auth-input {
  margin-top: 14rpx;
  padding: 16rpx 18rpx;
  border-radius: 12rpx;
  background: #ffffff;
  font-size: 23rpx;
  color: #111827;
}

.auth-save {
  margin-top: 14rpx;
  height: 64rpx;
  border-radius: 14rpx;
  background: rgba(180, 83, 9, 0.1);
  color: #92400e;
  font-size: 23rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ---------- 结果区 ---------- */
.block {
  margin-top: 20rpx;
}

.row {
  display: flex;
  gap: 16rpx;
}

.btn {
  flex: 1;
  height: 76rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 18rpx;
  font-size: 26rpx;
  font-weight: 500;
}

.btn.primary {
  background: linear-gradient(135deg, #10b981, #059669);
  color: #ffffff;
}

.btn.ghost {
  background: rgba(16, 185, 129, 0.1);
  color: #059669;
}

.result-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16rpx;
}

.result-title {
  flex: 1;
  font-size: 28rpx;
  font-weight: 600;
  color: #111827;
  line-height: 1.5;
}

.platform {
  flex-shrink: 0;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(16, 185, 129, 0.1);
  color: #059669;
  font-size: 20rpx;
}

.result-author,
.result-desc {
  display: block;
  margin-top: 10rpx;
  font-size: 22rpx;
  color: #6b7280;
  line-height: 1.6;
}

.cover {
  margin-top: 18rpx;
  width: 100%;
  border-radius: 16rpx;
}

.player {
  margin-top: 18rpx;
  width: 100%;
  height: 420rpx;
  border-radius: 16rpx;
  background: #000000;
}

.img-scroll {
  margin-top: 18rpx;
  width: 100%;
  white-space: nowrap;
}

.img-row {
  display: flex;
  gap: 14rpx;
}

.img-item {
  flex-shrink: 0;
  width: 220rpx;
  height: 220rpx;
  border-radius: 14rpx;
  background: #f3f4f6;
}

.episodes {
  margin-top: 20rpx;
}

.episodes-title {
  font-size: 24rpx;
  font-weight: 600;
  color: #374151;
}

.episode {
  margin-top: 12rpx;
  padding: 16rpx 18rpx;
  border-radius: 14rpx;
  background: #f7f8fa;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}

.episode-name {
  flex: 1;
  font-size: 23rpx;
  color: #374151;
}

.episode-copy {
  flex-shrink: 0;
  font-size: 22rpx;
  color: #059669;
}

.result-actions {
  margin-top: 22rpx;
}

/* ---------- 精选位（保留备用样式） ---------- */
.feature {
  background: linear-gradient(180deg, #fffbeb 0%, #ffffff 60%);
  border: 1px solid rgba(245, 158, 11, 0.18);
}

.feature-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  padding-bottom: 16rpx;
  border-bottom: 1px solid rgba(17, 24, 39, 0.06);
}

.feature-head-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.feature-title {
  font-size: 27rpx;
  font-weight: 600;
  color: #111827;
}

.feature-sub {
  font-size: 21rpx;
  color: #9ca3af;
}

.feature-more {
  flex-shrink: 0;
  font-size: 22rpx;
  color: #b45309;
}

.feature-item {
  margin-top: 16rpx;
  padding: 16rpx 18rpx;
  border-radius: 14rpx;
  background: #ffffff;
  display: flex;
  align-items: center;
  gap: 14rpx;
}

.feature-tag {
  flex-shrink: 0;
  padding: 4rpx 12rpx;
  border-radius: 8rpx;
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  color: #ffffff;
  font-size: 19rpx;
  font-weight: 600;
}

.feature-name {
  flex: 1;
  min-width: 0;
  font-size: 23rpx;
  color: #374151;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.feature-copy {
  flex-shrink: 0;
  font-size: 22rpx;
  color: #b45309;
}

.ad-wrap {
  margin-top: 20rpx;
  padding: 0;
  overflow: hidden;
}

.footer-note {
  margin: 28rpx 8rpx 0;
  font-size: 21rpx;
  color: #b0b5bd;
  text-align: center;
  line-height: 1.5;
}
</style>
