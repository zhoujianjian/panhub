<template>
  <view class="container">
    <view class="card">
      <text class="page-title">图片压缩</text>
      <text class="page-desc">
        全部在手机本地完成，图片不会上传到任何服务器。重复压缩同一种图没意义，一次选原图即可。
      </text>

      <view class="row" style="gap: 16rpx; margin-top: 22rpx; flex-wrap: wrap;">
        <button class="btn" @click="pickImages">选择图片</button>
        <button class="btn btn-ghost" :disabled="items.length === 0" @click="clearAll">清空</button>
      </view>

      <view class="quality-block">
        <view class="row" style="justify-content: space-between;">
          <text class="label">压缩质量</text>
          <text class="muted">{{ quality }}%</text>
        </view>
        <slider
          :value="quality"
          :min="20"
          :max="100"
          :step="10"
          activeColor="#2563eb"
          block-size="20"
          @change="onQualityChange" />
        <text class="hint">
          质量越低体积越小、画质损失越明显。证件照、截图建议 60%–80%，需要打印的图建议 90% 以上。
        </text>
      </view>
    </view>

    <view v-if="items.length > 0" class="card summary">
      <text class="label">本次结果</text>
      <text class="summary-main">
        {{ formatBytes(beforeTotal) }} → {{ formatBytes(afterTotal) }}
      </text>
      <text class="summary-sub">
        共 {{ items.length }} 张，{{ doneCount }} 张已压缩<text v-if="savedText">，{{ savedText }}</text>
      </text>
    </view>

    <view v-for="it in items" :key="it.id" class="card item">
      <image class="thumb" :src="it.out || it.src" mode="aspectFill" @click="previewItem(it)" />
      <view class="item-body">
        <text class="item-name">{{ it.name }}</text>
        <text class="item-meta">
          {{ formatBytes(it.before) }}
          <text v-if="it.state === 'done'"> → {{ formatBytes(it.after) }}（省 {{ savedPercent(it) }}%）</text>
        </text>
        <text class="item-state" :class="stateClass(it)">
          {{ stateText(it) }}
        </text>
        <view class="row" style="gap: 12rpx; margin-top: 12rpx;">
          <button class="btn btn-ghost" :disabled="it.state !== 'done'" @click="saveOne(it)">保存到相册</button>
          <button class="btn btn-ghost" @click="previewItem(it)">预览</button>
        </view>
      </view>
    </view>

    <view v-if="items.length > 1" class="card">
      <button class="btn" @click="saveAll">全部保存到相册</button>
      <text class="hint" style="margin-top: 12rpx;">
        微信会逐张请求相册权限，全部保存时请连续允许。
      </text>
    </view>

    <view class="footer-note muted">
      压缩由系统相册组件完成，不联网、不留存。原图不会被修改或删除。
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { onShareAppMessage, onShareTimeline } from "@dcloudio/uni-app";
import { formatBytes } from "../../../utils/codec";

interface ImageItem {
  id: string;
  name: string;
  src: string;
  out: string;
  before: number;
  after: number;
  state: "pending" | "done" | "error";
  msg: string;
}

const items = ref<ImageItem[]>([]);
const quality = ref(70);
const busy = ref(false);

const doneCount = computed(() => items.value.filter((i) => i.state === "done").length);
const beforeTotal = computed(() => items.value.reduce((s, i) => s + (i.before || 0), 0));
const afterTotal = computed(() =>
  items.value.reduce((s, i) => s + (i.state === "done" ? i.after || 0 : i.before || 0), 0)
);
const savedText = computed(() => {
  const diff = beforeTotal.value - afterTotal.value;
  if (diff <= 0) return "";
  return `省下 ${formatBytes(diff)}`;
});

function onQualityChange(e: any) {
  const v = Number(e?.detail?.value ?? 70);
  quality.value = Math.min(100, Math.max(20, v));
}

function getFileSize(path: string): Promise<number> {
  return new Promise((resolve) => {
    uni.getFileInfo({
      filePath: path,
      success: (res: any) => resolve(Number(res?.size) || 0),
      fail: () => resolve(0),
    });
  });
}

function compressOne(item: ImageItem): Promise<void> {
  return new Promise((resolve) => {
    // #ifdef MP-WEIXIN
    uni.compressImage({
      src: item.src,
      quality: quality.value,
      success: (res: any) => {
        const out = res?.tempFilePath || "";
        if (!out) {
          item.state = "error";
          item.msg = "压缩失败，已保留原图";
          resolve();
          return;
        }
        getFileSize(out).then((size) => {
          item.out = out;
          item.after = size;
          item.state = "done";
          item.msg = "";
          resolve();
        });
      },
      fail: () => {
        item.state = "error";
        item.msg = "压缩失败，已保留原图";
        resolve();
      },
    });
    // #endif
    // #ifndef MP-WEIXIN
    item.state = "error";
    item.msg = "图片压缩需要在微信小程序内使用";
    resolve();
    // #endif
  });
}

async function compressAll() {
  if (busy.value) return;
  busy.value = true;
  for (const it of items.value) {
    if (it.state !== "pending") continue;
    await compressOne(it);
  }
  busy.value = false;
}

function pickImages() {
  if (busy.value) return;
  uni.chooseImage({
    count: 9,
    sizeType: ["original"],
    sourceType: ["album", "camera"],
    success: async (res: any) => {
      const paths: string[] = res?.tempFilePaths || [];
      const files: any[] = res?.tempFiles || [];
      const next: ImageItem[] = [];
      for (let i = 0; i < paths.length; i++) {
        const path = paths[i];
        const size = Number(files[i]?.size) || (await getFileSize(path));
        next.push({
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
          name: String(files[i]?.name || `图片 ${items.value.length + i + 1}`),
          src: path,
          out: "",
          before: size,
          after: 0,
          state: "pending",
          msg: "",
        });
      }
      items.value = items.value.concat(next);
      await compressAll();
    },
  });
}

function clearAll() {
  items.value = [];
}

function stateText(it: ImageItem): string {
  if (it.state === "pending") return "等待压缩…";
  if (it.state === "done") return "已压缩";
  return it.msg || "处理失败";
}

function stateClass(it: ImageItem): string {
  if (it.state === "done") return "ok";
  if (it.state === "error") return "warn";
  return "";
}

function savedPercent(it: ImageItem): number {
  if (!it.before || !it.after) return 0;
  const p = Math.round((1 - it.after / it.before) * 100);
  return Math.min(99, Math.max(0, p));
}

function previewItem(it: ImageItem) {
  const urls = items.value.map((x) => x.out || x.src).filter(Boolean);
  const current = it.out || it.src;
  uni.previewImage({ urls, current });
}

function saveOne(it: ImageItem) {
  const path = it.out || it.src;
  if (!path) return;
  uni.saveImageToPhotosAlbum({
    filePath: path,
    success: () => uni.showToast({ title: "已保存到相册", icon: "success" }),
    fail: (e: any) => {
      const msg = String(e?.errMsg || "");
      if (msg.includes("auth deny") || msg.includes("authorize")) {
        uni.showModal({
          title: "需要相册权限",
          content: "保存图片需要「保存到相册」权限，去设置里打开后再试一次。",
          confirmText: "去设置",
          success: (r) => {
            if (r.confirm) uni.openSetting({});
          },
        });
        return;
      }
      uni.showToast({ title: "保存失败", icon: "none" });
    },
  });
}

async function saveAll() {
  const list = items.value.filter((i) => i.state === "done" && i.out);
  if (list.length === 0) {
    uni.showToast({ title: "还没有可保存的图片", icon: "none" });
    return;
  }
  for (const it of list) {
    await new Promise<void>((resolve) => {
      uni.saveImageToPhotosAlbum({
        filePath: it.out,
        success: () => resolve(),
        fail: () => resolve(),
      });
    });
  }
  uni.showToast({ title: `已保存 ${list.length} 张`, icon: "success" });
}

onShareAppMessage(() => ({ title: "图片压缩 · 本地处理不上传", path: "/pages/tool/image/index" }));
onShareTimeline(() => ({ title: "图片压缩 · 本地处理不上传" }));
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
  font-size: 26rpx;
  font-weight: 600;
  color: $panhub-text;
}

.quality-block {
  margin-top: 26rpx;
}

.hint {
  display: block;
  font-size: 22rpx;
  color: $panhub-muted;
  line-height: 1.6;
}

.summary {
  margin-top: 18rpx;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.summary-main {
  font-size: 32rpx;
  font-weight: 600;
  color: $panhub-primary;
}

.summary-sub {
  font-size: 22rpx;
  color: $panhub-muted;
}

.item {
  margin-top: 18rpx;
  display: flex;
  gap: 18rpx;
}

.thumb {
  width: 150rpx;
  height: 150rpx;
  border-radius: 14rpx;
  background: rgba(17, 24, 39, 0.06);
  flex-shrink: 0;
}

.item-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.item-name {
  font-size: 26rpx;
  color: $panhub-text;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.item-meta {
  font-size: 22rpx;
  color: $panhub-muted;
}

.item-state {
  font-size: 22rpx;
  color: $panhub-muted;
}

.item-state.ok {
  color: #0f9d76;
}

.item-state.warn {
  color: #b45309;
}

.footer-note {
  margin-top: 26rpx;
  font-size: 22rpx;
  line-height: 1.6;
  text-align: center;
}
</style>
