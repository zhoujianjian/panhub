<template>
  <view class="container">
    <view class="card hero">
      <text class="hero-title">我的资源库</text>
      <text class="hero-sub">
        内置 {{ stats.builtin }} 条，本机导入 {{ stats.custom }} 条。搜索时优先展示，并带「我的网盘」标签。
      </text>
    </view>

    <view class="card stat-card">
      <view class="stat-cell">
        <text class="stat-num">{{ stats.total }}</text>
        <text class="stat-label">总条数</text>
      </view>
      <view class="stat-cell">
        <text class="stat-num">{{ stats.displayable }}</text>
        <text class="stat-label">当前展示</text>
      </view>
      <view class="stat-cell">
        <text class="stat-num">{{ stats.hidden }}</text>
        <text class="stat-label">安全模式隐藏</text>
      </view>
    </view>

    <view class="card">
      <view class="row-between">
        <view class="flex-main">
          <text class="section-title">安全模式</text>
          <text class="section-desc">默认不主动展示影视、音乐、写真等高风险标题，降低小程序审核风险。关闭后全量展示。</text>
        </view>
        <switch :checked="safeMode" color="#10b981" @change="onSafeChange" />
      </view>
      <text class="hint">注：此开关只作用于「我的资源」，接口返回的搜索结果一条都不会被删。</text>
    </view>

    <view class="card">
      <text class="section-title">更新资源清单</text>
      <text class="section-desc">每行一条「标题 + 分享链接」，可直接粘贴网盘导出的清单。导入内容只保存在本机，不上传。</text>
      <textarea
        class="input"
        v-model="text"
        :maxlength="-1"
        auto-height
        placeholder="全科启蒙英语数学逻辑  https://pan.quark.cn/s/7f9a892fe45d"
        placeholder-style="color:#9ca3af" />
      <view class="btn-row">
        <view class="btn ghost" @click="paste">粘贴</view>
        <view class="btn primary" @click="doImport('append')">追加导入</view>
      </view>
      <view class="btn-row">
        <view class="btn ghost warn" @click="doImport('replace')">覆盖内置</view>
        <view class="btn ghost" @click="clearCustom">清空自定义</view>
      </view>
      <text v-if="msg" class="msg">{{ msg }}</text>
    </view>

    <view class="card">
      <text class="section-title">当前生效（前 8 条）</text>
      <view v-for="it in preview" :key="it.url" class="res-row" @click="copy(it.url)">
        <text class="res-tag">{{ (it.tags && it.tags[0]) || "我的" }}</text>
        <text class="res-title">{{ it.title }}</text>
      </view>
      <text v-if="preview.length === 0" class="empty">暂无资源，先在上面粘贴清单导入吧</text>
    </view>

    <view class="footer-note">
      资源清单是静态索引，网盘里新增文件后需要重新导入一次；小程序无法自动读取网盘账号内的文件。
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import {
  clearCustomMyResources,
  getDisplayableMyResources,
  getMyResourceStats,
  getSafeMode,
  importMyResourcesText,
  setSafeMode,
  type ImportMode,
} from "../../../utils/myResources";

type ResourceRow = ReturnType<typeof getDisplayableMyResources>[number];

const stats = ref(getMyResourceStats());
const safeMode = ref(getSafeMode());
const text = ref("");
const msg = ref("");
const preview = ref<ResourceRow[]>([]);

function refresh() {
  stats.value = getMyResourceStats();
  safeMode.value = getSafeMode();
  preview.value = getDisplayableMyResources().slice(0, 8);
}

onShow(refresh);

function paste() {
  uni.getClipboardData({
    success: (res) => {
      const v = String(res?.data || "").trim();
      if (v) {
        text.value = v;
        msg.value = `已粘贴 ${v.split(/\r?\n/).length} 行，点「追加导入」生效`;
      } else {
        msg.value = "剪贴板为空";
      }
    },
    fail: () => {
      msg.value = "读取剪贴板失败，请手动粘贴";
    },
  });
}

function doImport(mode: ImportMode) {
  const raw = String(text.value || "").trim();
  if (!raw) {
    msg.value = "请先粘贴清单内容";
    return;
  }
  const r = importMyResourcesText(raw, mode);
  if (r.added === 0) {
    msg.value = "没有识别到有效链接，请检查格式（每行含 https:// 分享链接）";
    return;
  }
  msg.value = `${mode === "replace" ? "已覆盖" : "已追加"} ${r.added} 条，当前共 ${r.total} 条`;
  text.value = "";
  refresh();
  uni.showToast({ title: "导入成功", icon: "success", duration: 1200 });
}

function clearCustom() {
  uni.showModal({
    title: "清空自定义资源",
    content: "将删除本机导入的清单，恢复为内置的 136 条基线。",
    success: (res) => {
      if (!res.confirm) return;
      clearCustomMyResources();
      msg.value = "已恢复内置清单";
      refresh();
    },
  });
}

function onSafeChange(e: any) {
  setSafeMode(!!e?.detail?.value);
  refresh();
}

function copy(url: string) {
  if (!url) return;
  uni.setClipboardData({
    data: url,
    success: () => uni.showToast({ title: "已复制链接", icon: "success", duration: 1000 }),
  });
}
</script>

<style scoped lang="scss">
.hero {
  display: flex;
  flex-direction: column;
  gap: 10rpx;
  background: linear-gradient(180deg, #fffbeb 0%, #ffffff 72%);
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

.card + .card {
  margin-top: 18rpx;
}

.stat-card {
  display: flex;
}

.stat-cell {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8rpx;
}

.stat-num {
  font-size: 38rpx;
  font-weight: 700;
  color: #b45309;
}

.stat-label {
  font-size: 21rpx;
  color: #9ca3af;
}

.row-between {
  display: flex;
  align-items: center;
  gap: 20rpx;
}

.flex-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.section-title {
  display: block;
  font-size: 27rpx;
  font-weight: 600;
  color: #111827;
}

.section-desc {
  display: block;
  margin-top: 10rpx;
  font-size: 22rpx;
  color: #8b93a1;
  line-height: 1.6;
}

.hint {
  display: block;
  margin-top: 16rpx;
  font-size: 20rpx;
  color: #b0b5bd;
  line-height: 1.5;
}

.input {
  margin-top: 18rpx;
  width: 100%;
  min-height: 180rpx;
  padding: 20rpx;
  box-sizing: border-box;
  border-radius: 18rpx;
  background: #f4f5f8;
  font-size: 24rpx;
  color: #111827;
  line-height: 1.6;
}

.btn-row {
  margin-top: 18rpx;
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
  font-size: 25rpx;
  font-weight: 500;
}

.btn.primary {
  background: linear-gradient(135deg, #10b981, #059669);
  color: #ffffff;
  box-shadow: 0 4rpx 10rpx rgba(16, 185, 129, 0.2);
}

.btn.ghost {
  background: rgba(37, 99, 235, 0.08);
  color: #2563eb;
}

.btn.ghost.warn {
  background: rgba(180, 83, 9, 0.08);
  color: #b45309;
}

.msg {
  display: block;
  margin-top: 18rpx;
  font-size: 22rpx;
  color: #059669;
  line-height: 1.5;
}

.res-row {
  margin-top: 16rpx;
  padding: 16rpx 18rpx;
  border-radius: 14rpx;
  background: #f7f8fa;
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.res-tag {
  flex-shrink: 0;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(245, 158, 11, 0.14);
  color: #b45309;
  font-size: 20rpx;
}

.res-title {
  flex: 1;
  min-width: 0;
  font-size: 23rpx;
  color: #374151;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.empty {
  display: block;
  margin-top: 20rpx;
  font-size: 22rpx;
  color: #9ca3af;
}

.footer-note {
  margin: 28rpx 8rpx 40rpx;
  font-size: 21rpx;
  color: #b0b5bd;
  text-align: center;
  line-height: 1.6;
}
</style>
