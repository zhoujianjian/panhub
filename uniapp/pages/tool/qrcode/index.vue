<template>
  <view class="container">
    <view class="card">
      <text class="page-title">二维码</text>
      <text class="page-desc">
        输入文字或链接，在本地绘制二维码图片；也能直接扫描相册里的二维码读出内容。全程不联网。
      </text>

      <textarea
        v-model="text"
        class="input-area"
        placeholder="输入要生成二维码的文本或链接，如 https://example.com"
        maxlength="500"
        auto-height
        :show-confirm-bar="false" />

      <view class="row" style="gap: 14rpx; margin-top: 18rpx; flex-wrap: wrap;">
        <text class="muted">{{ text.length }}/500</text>
        <view style="flex: 1" />
        <button class="btn btn-ghost" @click="pasteFromClipboard">粘贴</button>
        <button class="btn" :disabled="generating" @click="generate">生成二维码</button>
      </view>

      <text v-if="error" class="error-text">{{ error }}</text>
    </view>

    <view v-if="imgPath" class="card preview">
      <image class="qr-img" :src="imgPath" mode="aspectFit" />
      <text class="preview-tip">长按图片可直接识别或保存</text>
      <view class="row" style="gap: 14rpx; margin-top: 8rpx;">
        <button class="btn" @click="saveImage">保存到相册</button>
        <button class="btn btn-ghost" @click="copyText">复制内容</button>
      </view>
    </view>

    <view class="card">
      <view class="row" style="justify-content: space-between;">
        <text class="label">识别二维码</text>
        <text class="muted" style="font-size: 22rpx;">相机或相册</text>
      </view>
      <text class="page-desc" style="margin-top: 8rpx;">
        从相册选一张带二维码的图片，或直接用相机扫描，识别结果会显示在下方。
      </text>
      <button class="btn btn-ghost" style="margin-top: 18rpx;" @click="scanCode">打开扫一扫 / 相册</button>

      <view v-if="scanResult" class="scan-result">
        <text class="scan-text" selectable>{{ scanResult }}</text>
        <view class="row" style="gap: 14rpx; margin-top: 14rpx; flex-wrap: wrap;">
          <button class="btn btn-ghost" @click="copy(scanResult)">复制</button>
          <button class="btn btn-ghost" @click="useAsInput">用它生成二维码</button>
        </view>
        <text v-if="isLink(scanResult)" class="scan-link" @click="openLink(scanResult)">
          在浏览器打开 ↗
        </text>
      </view>
    </view>

    <view class="footer-note muted">
      二维码由本机计算生成，内容不会发往服务器；请勿用于伪造票据、支付码等违法用途。
    </view>

    <canvas
      canvas-id="qr-canvas"
      id="qr-canvas"
      class="qr-canvas"
      :style="canvasStyle" />
  </view>
</template>

<script setup lang="ts">
import { getCurrentInstance, ref } from "vue";
import { onShareAppMessage, onShareTimeline } from "@dcloudio/uni-app";
import { createQrMatrix } from "../../../utils/qrcode";

const CANVAS_SIZE = 300;

const text = ref("");
const imgPath = ref("");
const error = ref("");
const generating = ref(false);
const scanResult = ref("");

const canvasStyle = `width:${CANVAS_SIZE}px;height:${CANVAS_SIZE}px;`;

function setFill(ctx: any, color: string) {
  if ("fillStyle" in ctx) ctx.fillStyle = color;
  else ctx.setFillStyle(color);
}

function copy(v: string) {
  const value = String(v || "");
  if (!value) return;
  uni.setClipboardData({
    data: value,
    success: () => uni.showToast({ title: "已复制", icon: "success", duration: 1000 }),
  });
}

function copyText() {
  copy(text.value);
}

function pasteFromClipboard() {
  uni.getClipboardData({
    success: (res: any) => {
      const v = String(res?.data || "").trim();
      if (v) text.value = v.slice(0, 500);
      else uni.showToast({ title: "剪贴板是空的", icon: "none" });
    },
    fail: () => uni.showToast({ title: "读取剪贴板失败", icon: "none" }),
  });
}

function generate() {
  const value = (text.value || "").trim();
  if (!value) {
    error.value = "请先输入内容";
    return;
  }
  error.value = "";
  generating.value = true;

  let matrix: boolean[][];
  try {
    matrix = createQrMatrix(value);
  } catch (e: any) {
    generating.value = false;
    error.value = e?.message || "生成失败";
    return;
  }

  const n = matrix.length;
  const quiet = 4;
  const cell = Math.max(2, Math.floor(CANVAS_SIZE / (n + quiet * 2)));
  const side = cell * (n + quiet * 2);
  const start = Math.floor((CANVAS_SIZE - side) / 2) + quiet * cell;

  const instance = getCurrentInstance();
  const ctx: any = uni.createCanvasContext("qr-canvas", (instance?.proxy as any) || undefined);

  setFill(ctx, "#ffffff");
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  setFill(ctx, "#000000");
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!matrix[r][c]) continue;
      ctx.fillRect(start + c * cell, start + r * cell, cell, cell);
    }
  }

  ctx.draw(false, () => {
    setTimeout(() => {
      uni.canvasToTempFilePath(
        {
          canvasId: "qr-canvas",
          x: 0,
          y: 0,
          width: CANVAS_SIZE,
          height: CANVAS_SIZE,
          success: (res: any) => {
            imgPath.value = res?.tempFilePath || "";
            generating.value = false;
            uni.vibrateShort?.({});
          },
          fail: () => {
            generating.value = false;
            error.value = "导出图片失败，请重试一次";
          },
        },
        (instance?.proxy as any) || undefined
      );
    }, 80);
  });
}

function saveImage() {
  if (!imgPath.value) return;
  uni.saveImageToPhotosAlbum({
    filePath: imgPath.value,
    success: () => uni.showToast({ title: "已保存到相册", icon: "success" }),
    fail: (e: any) => {
      const msg = String(e?.errMsg || "");
      if (msg.includes("auth deny") || msg.includes("authorize")) {
        uni.showModal({
          title: "需要相册权限",
          content: "保存二维码需要「保存到相册」权限，去设置里打开后再试。",
          confirmText: "去设置",
          success: (r) => {
            if (r.confirm) uni.openSetting({});
          },
        });
      } else {
        uni.showToast({ title: "保存失败", icon: "none" });
      }
    },
  });
}

function scanCode() {
  uni.scanCode({
    onlyFromCamera: false,
    scanType: ["qrCode"],
    success: (res: any) => {
      const result = String(res?.result || "").trim();
      scanResult.value = result || "（未识别到内容）";
    },
    fail: () => {
      // 用户取消不提示
    },
  });
}

function useAsInput() {
  const v = scanResult.value;
  if (!v) return;
  text.value = v.slice(0, 500);
  generate();
}

function isLink(v: string): boolean {
  return /^https?:\/\//i.test(String(v || "").trim());
}

function openLink(v: string) {
  const url = String(v || "").trim();
  if (!isLink(url)) return;
  // #ifdef H5
  window.open(url, "_blank");
  // #endif
  // #ifndef H5
  uni.setClipboardData({
    data: url,
    success: () => uni.showToast({ title: "链接已复制，可在浏览器打开", icon: "none", duration: 2000 }),
  });
  // #endif
}

onShareAppMessage(() => ({ title: "二维码生成与识别 · 本地处理", path: "/pages/tool/qrcode/index" }));
onShareTimeline(() => ({ title: "二维码生成与识别 · 本地处理" }));
</script>

<style scoped lang="scss">
.page-title {
  display: block;
  font-size: 36rpx;
  font-weight: 600;
  color: $panhub-text;
}

.page-desc {
  display: block;
  margin-top: 10rpx;
  font-size: 24rpx;
  color: $panhub-muted;
  line-height: 1.6;
}

.label {
  font-size: 28rpx;
  font-weight: 600;
  color: $panhub-text;
}

.input-area {
  width: 100%;
  box-sizing: border-box;
  margin-top: 20rpx;
  padding: 18rpx;
  min-height: 130rpx;
  border-radius: 14rpx;
  background: rgba(17, 24, 39, 0.04);
  font-size: 26rpx;
  line-height: 1.6;
  color: $panhub-text;
}

.error-text {
  display: block;
  margin-top: 14rpx;
  font-size: 24rpx;
  color: #c2410c;
}

.preview {
  margin-top: 18rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12rpx;
}

.qr-img {
  width: 440rpx;
  height: 440rpx;
  background: #ffffff;
  border-radius: 12rpx;
}

.preview-tip {
  font-size: 22rpx;
  color: $panhub-muted;
}

.scan-result {
  margin-top: 20rpx;
  padding: 18rpx;
  border-radius: 14rpx;
  background: rgba(37, 99, 235, 0.06);
}

.scan-text {
  font-size: 26rpx;
  line-height: 1.6;
  color: $panhub-text;
  word-break: break-all;
}

.scan-link {
  display: block;
  margin-top: 12rpx;
  font-size: 24rpx;
  color: $panhub-primary;
}

.footer-note {
  margin-top: 26rpx;
  font-size: 22rpx;
  line-height: 1.6;
  text-align: center;
}

/* 离屏画布：必须参与布局才能绘制，但不要显示出来 */
.qr-canvas {
  position: fixed;
  left: -9999px;
  top: 0;
}
</style>
