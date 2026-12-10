<template>
  <view class="container">
    <view class="card">
      <text class="page-title">文本工具</text>
      <text class="page-desc">统计字数、清理空行、去除重复行、批量转换格式。纯本地处理，不上传内容。</text>

      <textarea
        v-model="text"
        class="input-area"
        placeholder="把文字粘进来，下面的统计会实时更新"
        :maxlength="-1"
        :show-confirm-bar="false" />

      <view class="stat-grid">
        <view class="stat">
          <text class="stat-num">{{ stats.chars }}</text>
          <text class="stat-label">字符（含空格）</text>
        </view>
        <view class="stat">
          <text class="stat-num">{{ stats.charsNoSpace }}</text>
          <text class="stat-label">字符（不含空格）</text>
        </view>
        <view class="stat">
          <text class="stat-num">{{ stats.han }}</text>
          <text class="stat-label">汉字</text>
        </view>
        <view class="stat">
          <text class="stat-num">{{ stats.words }}</text>
          <text class="stat-label">英文单词</text>
        </view>
        <view class="stat">
          <text class="stat-num">{{ stats.lines }}</text>
          <text class="stat-label">行数</text>
        </view>
        <view class="stat">
          <text class="stat-num">{{ stats.paragraphs }}</text>
          <text class="stat-label">段落</text>
        </view>
      </view>

      <view class="row" style="gap: 14rpx; margin-top: 18rpx; flex-wrap: wrap;">
        <button class="btn btn-ghost" @click="copyAll">复制全文</button>
        <button class="btn btn-ghost" :disabled="!canUndo" @click="undo">撤销</button>
        <button class="btn btn-ghost" @click="clearAll">清空</button>
      </view>
    </view>

    <view class="card">
      <text class="label">清理与整理</text>
      <view class="op-grid">
        <view class="op" @click="op(removeBlankLines)">删除空行</view>
        <view class="op" @click="op(trimLines)">去掉每行首尾空格</view>
        <view class="op" @click="op(mergeSpaces)">合并多余空格</view>
        <view class="op" @click="op(joinParagraphs)">换行合并成一段</view>
        <view class="op" @click="op(dedupeLines)">删除重复行</view>
        <view class="op" @click="op(sortLines)">按行排序</view>
        <view class="op" @click="op(numberLines)">每行加序号</view>
        <view class="op" @click="op(removeNumberPrefix)">去掉行首序号</view>
      </view>

      <text class="label" style="margin-top: 26rpx;">大小写与符号</text>
      <view class="op-grid">
        <view class="op" @click="op(toUpper)">全部大写</view>
        <view class="op" @click="op(toLower)">全部小写</view>
        <view class="op" @click="op(capitalizeWords)">单词首字母大写</view>
        <view class="op" @click="op(fullWidthToHalf)">全角转半角</view>
        <view class="op" @click="op(stripHtml)">去掉 HTML 标签</view>
        <view class="op" @click="op(removeExtraNewlines)">连续空行压成一行</view>
      </view>
    </view>

    <view class="footer-note muted">
      所有操作都可以用「撤销」回退一步；关闭页面后内容不会保存留痕。
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { onShareAppMessage, onShareTimeline } from "@dcloudio/uni-app";

const text = ref("");
const prev = ref("");
const canUndo = ref(false);

const stats = computed(() => {
  const s = text.value || "";
  const chars = s.length;
  const charsNoSpace = s.replace(/\s/g, "").length;
  const han = (s.match(/[\u4e00-\u9fff]/g) || []).length;
  const words = (s.match(/[A-Za-z][A-Za-z'-]*/g) || []).length;
  const lines = s.length === 0 ? 0 : s.split(/\r?\n/).length;
  const paragraphs = s
    .split(/\n\s*\n/)
    .map((x) => x.trim())
    .filter(Boolean).length;
  return { chars, charsNoSpace, han, words, lines, paragraphs };
});

function apply(next: string) {
  if (next === text.value) {
    uni.showToast({ title: "内容没有变化", icon: "none" });
    return;
  }
  prev.value = text.value;
  canUndo.value = true;
  text.value = next;
}

function op(fn: (s: string) => string) {
  if (!text.value.trim()) {
    uni.showToast({ title: "请先输入内容", icon: "none" });
    return;
  }
  apply(fn(text.value));
}

function undo() {
  if (!canUndo.value) return;
  text.value = prev.value;
  canUndo.value = false;
  uni.showToast({ title: "已撤销", icon: "none", duration: 800 });
}

function clearAll() {
  if (!text.value) return;
  prev.value = text.value;
  canUndo.value = true;
  text.value = "";
}

function copyAll() {
  if (!text.value) {
    uni.showToast({ title: "内容为空", icon: "none" });
    return;
  }
  uni.setClipboardData({
    data: text.value,
    success: () => uni.showToast({ title: "已复制", icon: "success", duration: 1000 }),
  });
}

function removeBlankLines(s: string) {
  return s
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .join("\n");
}

function trimLines(s: string) {
  return s
    .split(/\r?\n/)
    .map((line) => line.replace(/^[ \t\u3000]+|[ \t\u3000]+$/g, ""))
    .join("\n");
}

function mergeSpaces(s: string) {
  return s
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t\u3000]{2,}/g, " ").trim())
    .join("\n");
}

function joinParagraphs(s: string) {
  return s
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");
}

function dedupeLines(s: string) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of s.split(/\r?\n/)) {
    if (seen.has(line)) continue;
    seen.add(line);
    out.push(line);
  }
  return out.join("\n");
}

function sortLines(s: string) {
  return s
    .split(/\r?\n/)
    .slice()
    .sort((a, b) => a.localeCompare(b, "zh-Hans-CN"))
    .join("\n");
}

function numberLines(s: string) {
  return s
    .split(/\r?\n/)
    .map((line, i) => `${i + 1}. ${line}`)
    .join("\n");
}

function removeNumberPrefix(s: string) {
  return s
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\d+[.、)]\s*/, ""))
    .join("\n");
}

function toUpper(s: string) {
  return s.toUpperCase();
}

function toLower(s: string) {
  return s.toLowerCase();
}

function capitalizeWords(s: string) {
  return s.replace(/[A-Za-z]+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

function fullWidthToHalf(s: string) {
  return s
    .replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, " ");
}

function stripHtml(s: string) {
  return s
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"');
}

function removeExtraNewlines(s: string) {
  return s.replace(/\n{3,}/g, "\n\n").replace(/[ \t\u3000]+\n/g, "\n");
}

onShareAppMessage(() => ({ title: "文本工具 · 字数统计与批量清理", path: "/pages/tool/text/index" }));
onShareTimeline(() => ({ title: "文本工具 · 字数统计与批量清理" }));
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
  display: block;
  font-size: 26rpx;
  font-weight: 600;
  color: $panhub-text;
}

.input-area {
  width: 100%;
  box-sizing: border-box;
  margin-top: 20rpx;
  padding: 18rpx;
  height: 300rpx;
  border-radius: 14rpx;
  background: rgba(17, 24, 39, 0.04);
  font-size: 26rpx;
  line-height: 1.6;
  color: $panhub-text;
}

.stat-grid {
  margin-top: 20rpx;
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
}

.stat {
  width: calc((100% - 24rpx) / 3);
  box-sizing: border-box;
  padding: 14rpx 8rpx;
  border-radius: 12rpx;
  background: rgba(37, 99, 235, 0.06);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
}

.stat-num {
  font-size: 32rpx;
  font-weight: 600;
  color: $panhub-primary;
}

.stat-label {
  font-size: 20rpx;
  color: $panhub-muted;
}

.op-grid {
  margin-top: 14rpx;
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
}

.op {
  padding: 14rpx 18rpx;
  border-radius: 12rpx;
  background: rgba(17, 24, 39, 0.05);
  font-size: 24rpx;
  color: $panhub-text;
}

.card + .card {
  margin-top: 18rpx;
}

.footer-note {
  margin-top: 26rpx;
  font-size: 22rpx;
  line-height: 1.6;
  text-align: center;
}
</style>
