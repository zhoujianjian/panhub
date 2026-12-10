<template>
  <view class="container">
    <view class="card">
      <text class="page-title">编码转换</text>
      <text class="page-desc">Base64、URL 编码、时间戳、进制互换，常用转换集中在一页。内容只在本机处理。</text>

      <view class="tabs">
        <view
          v-for="t in tabs"
          :key="t.key"
          class="tab"
          :class="{ active: active === t.key }"
          @click="active = t.key">
          {{ t.name }}
        </view>
      </view>
    </view>

    <!-- Base64 -->
    <view v-if="active === 'b64'" class="card">
      <text class="label">输入</text>
      <textarea
        v-model="b64Input"
        class="input-area"
        placeholder="输入普通文本，或粘贴 Base64 字符串"
        :maxlength="-1"
        :show-confirm-bar="false" />
      <view class="row" style="gap: 12rpx; margin-top: 16rpx; flex-wrap: wrap;">
        <button class="btn" @click="doB64Encode">编码</button>
        <button class="btn btn-ghost" @click="doB64Decode">解码</button>
        <button class="btn btn-ghost" @click="b64Input = b64Output">用结果替换输入</button>
      </view>
      <view v-if="b64Error" class="error-text">{{ b64Error }}</view>
      <view v-if="b64Output" class="output">
        <text class="output-text" selectable>{{ b64Output }}</text>
        <button class="btn btn-ghost" style="margin-top: 14rpx;" @click="copy(b64Output)">复制结果</button>
      </view>
    </view>

    <!-- URL -->
    <view v-if="active === 'url'" class="card">
      <text class="label">输入</text>
      <textarea
        v-model="urlInput"
        class="input-area"
        placeholder="输入要编码的文本，或粘贴带 %xx 的链接"
        :maxlength="-1"
        :show-confirm-bar="false" />
      <view class="row" style="gap: 12rpx; margin-top: 16rpx; flex-wrap: wrap;">
        <button class="btn" @click="doUrlEncode">编码</button>
        <button class="btn btn-ghost" @click="doUrlDecode">解码</button>
        <button class="btn btn-ghost" @click="urlInput = urlOutput">用结果替换输入</button>
      </view>
      <view v-if="urlError" class="error-text">{{ urlError }}</view>
      <view v-if="urlOutput" class="output">
        <text class="output-text" selectable>{{ urlOutput }}</text>
        <button class="btn btn-ghost" style="margin-top: 14rpx;" @click="copy(urlOutput)">复制结果</button>
      </view>
      <text class="hint">编码会转义全部特殊字符（含 / 和 ?），适合拼参数；解码对大小写不敏感。</text>
    </view>

    <!-- 时间戳 -->
    <view v-if="active === 'ts'" class="card">
      <text class="label">时间戳转时间</text>
      <view class="row" style="gap: 12rpx; margin-top: 14rpx;">
        <input v-model="tsInput" class="line-input" type="number" placeholder="如 1733820000 或 1733820000000" />
        <button class="btn" @click="doTsToDate">转换</button>
      </view>
      <text class="hint">10 位按秒解析，13 位按毫秒解析。</text>

      <view v-if="tsError" class="error-text">{{ tsError }}</view>
      <view v-if="tsRows.length > 0" class="kv-list">
        <view v-for="row in tsRows" :key="row.k" class="kv">
          <text class="kv-k">{{ row.k }}</text>
          <text class="kv-v" selectable>{{ row.v }}</text>
        </view>
      </view>

      <view class="divider" />

      <text class="label">时间转时间戳</text>
      <view class="row" style="gap: 12rpx; margin-top: 14rpx; flex-wrap: wrap;">
        <picker mode="date" :value="dateStr" @change="onDateChange">
          <view class="pill">{{ dateStr }}</view>
        </picker>
        <picker mode="time" :value="timeStr" @change="onTimeChange">
          <view class="pill">{{ timeStr }}</view>
        </picker>
        <button class="btn btn-ghost" @click="nowToPickers">此刻</button>
      </view>
      <view class="kv-list">
        <view class="kv">
          <text class="kv-k">秒</text>
          <text class="kv-v" selectable>{{ dateToTs.seconds }}</text>
        </view>
        <view class="kv">
          <text class="kv-k">毫秒</text>
          <text class="kv-v" selectable>{{ dateToTs.millis }}</text>
        </view>
      </view>
      <button class="btn btn-ghost" style="margin-top: 14rpx;" @click="copy(String(dateToTs.seconds))">
        复制秒级时间戳
      </button>
    </view>

    <!-- 进制 -->
    <view v-if="active === 'radix'" class="card">
      <text class="label">数值进制转换</text>
      <input v-model="radixInput" class="line-input" placeholder="输入数字，如 255 或 ff" style="margin-top: 14rpx;" />
      <view class="row" style="gap: 12rpx; margin-top: 14rpx; flex-wrap: wrap;">
        <picker :range="radixLabels" :value="fromIndex" @change="onFromChange">
          <view class="pill">从 {{ radixLabels[fromIndex] }}</view>
        </picker>
        <picker :range="radixLabels" :value="toIndex" @change="onToChange">
          <view class="pill">到 {{ radixLabels[toIndex] }}</view>
        </picker>
        <button class="btn" @click="doRadix">转换</button>
      </view>
      <view v-if="radixError" class="error-text">{{ radixError }}</view>
      <view v-if="radixOutput" class="output">
        <text class="output-text" selectable>{{ radixOutput }}</text>
        <button class="btn btn-ghost" style="margin-top: 14rpx;" @click="copy(radixOutput)">复制结果</button>
      </view>
      <text class="hint">支持 2 / 8 / 10 / 16 进制，输入里的空格会自动忽略，结果超过安全整数范围时会提示精度风险。</text>
    </view>

    <view class="footer-note muted">转换全部在本地完成，输入内容不会发送到服务器。</view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { onShareAppMessage, onShareTimeline } from "@dcloudio/uni-app";
import { base64Decode, base64Encode } from "../../../utils/codec";

const tabs = [
  { key: "b64", name: "Base64" },
  { key: "url", name: "URL" },
  { key: "ts", name: "时间戳" },
  { key: "radix", name: "进制" },
] as const;

const active = ref<string>("b64");

function copy(v: string) {
  const value = String(v || "");
  if (!value) return;
  uni.setClipboardData({
    data: value,
    success: () => uni.showToast({ title: "已复制", icon: "success", duration: 1000 }),
  });
}

/* -------- Base64 -------- */
const b64Input = ref("");
const b64Output = ref("");
const b64Error = ref("");

function doB64Encode() {
  b64Error.value = "";
  if (!b64Input.value) {
    b64Error.value = "请输入内容";
    return;
  }
  b64Output.value = base64Encode(b64Input.value);
}

function doB64Decode() {
  b64Error.value = "";
  if (!b64Input.value.trim()) {
    b64Error.value = "请输入 Base64 字符串";
    return;
  }
  try {
    b64Output.value = base64Decode(b64Input.value);
    if (!b64Output.value) b64Error.value = "解码结果为空，请检查内容";
  } catch (e: any) {
    b64Output.value = "";
    b64Error.value = e?.message || "不是合法的 Base64";
  }
}

/* -------- URL -------- */
const urlInput = ref("");
const urlOutput = ref("");
const urlError = ref("");

function doUrlEncode() {
  urlError.value = "";
  if (!urlInput.value) {
    urlError.value = "请输入内容";
    return;
  }
  urlOutput.value = encodeURIComponent(urlInput.value);
}

function doUrlDecode() {
  urlError.value = "";
  if (!urlInput.value) {
    urlError.value = "请输入内容";
    return;
  }
  try {
    urlOutput.value = decodeURIComponent(urlInput.value);
  } catch {
    urlOutput.value = "";
    urlError.value = "包含非法的百分号编码";
  }
}

/* -------- 时间戳 -------- */
const tsInput = ref("");
const tsError = ref("");
const tsRows = ref<Array<{ k: string; v: string }>>([]);

const pad = (n: number) => String(n).padStart(2, "0");

function formatDateTime(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}:${pad(d.getSeconds())}`;
}

function weekday(d: Date) {
  return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][d.getDay()];
}

function relative(d: Date) {
  const diff = Date.now() - d.getTime();
  const abs = Math.abs(diff);
  const suffix = diff >= 0 ? "前" : "后";
  if (abs < 60 * 1000) return "刚刚";
  if (abs < 3600 * 1000) return `${Math.floor(abs / 60000)} 分钟${suffix}`;
  if (abs < 86400 * 1000) return `${Math.floor(abs / 3600000)} 小时${suffix}`;
  return `${Math.floor(abs / 86400000)} 天${suffix}`;
}

function doTsToDate() {
  tsError.value = "";
  tsRows.value = [];
  const raw = String(tsInput.value || "").replace(/[^\d]/g, "");
  if (!raw) {
    tsError.value = "请输入时间戳";
    return;
  }
  const num = Number(raw);
  const ms = raw.length >= 13 ? num : num * 1000;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) {
    tsError.value = "这个时间戳无法解析";
    return;
  }
  tsRows.value = [
    { k: "本地时间", v: `${formatDateTime(d)} ${weekday(d)}` },
    { k: "UTC", v: d.toISOString().replace("T", " ").replace(".000Z", " UTC") },
    { k: "相对现在", v: relative(d) },
    { k: "秒级", v: String(Math.floor(ms / 1000)) },
    { k: "毫秒级", v: String(ms) },
  ];
}

const now = new Date();
const dateStr = ref(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
const timeStr = ref(`${pad(now.getHours())}:${pad(now.getMinutes())}`);

const dateToTs = computed(() => {
  const d = new Date(`${dateStr.value}T${timeStr.value}:00`);
  const ms = d.getTime();
  if (Number.isNaN(ms)) return { seconds: "-", millis: "-" };
  return { seconds: String(Math.floor(ms / 1000)), millis: String(ms) };
});

function onDateChange(e: any) {
  dateStr.value = String(e?.detail?.value || dateStr.value);
}

function onTimeChange(e: any) {
  timeStr.value = String(e?.detail?.value || timeStr.value);
}

function nowToPickers() {
  const d = new Date();
  dateStr.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  timeStr.value = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/* -------- 进制 -------- */
const radixLabels = ["2 进制", "8 进制", "10 进制", "16 进制"];
const radixValues = [2, 8, 10, 16];
const fromIndex = ref(2);
const toIndex = ref(3);
const radixInput = ref("");
const radixOutput = ref("");
const radixError = ref("");

function onFromChange(e: any) {
  fromIndex.value = Number(e?.detail?.value || 0);
}

function onToChange(e: any) {
  toIndex.value = Number(e?.detail?.value || 0);
}

function doRadix() {
  radixError.value = "";
  radixOutput.value = "";
  const raw = String(radixInput.value || "").replace(/\s+/g, "");
  if (!raw) {
    radixError.value = "请输入数字";
    return;
  }
  const from = radixValues[fromIndex.value];
  const to = radixValues[toIndex.value];
  const pattern = {
    2: /^-?[01]+$/,
    8: /^-?[0-7]+$/,
    10: /^-?\d+$/,
    16: /^-?[0-9a-fA-F]+$/,
  } as Record<number, RegExp>;
  if (!pattern[from].test(raw)) {
    radixError.value = `不符合 ${from} 进制的写法`;
    return;
  }
  const value = parseInt(raw, from);
  if (!Number.isFinite(value)) {
    radixError.value = "解析失败";
    return;
  }
  const result = value.toString(to).toUpperCase();
  radixOutput.value = result;
  if (Math.abs(value) > Number.MAX_SAFE_INTEGER) {
    radixError.value = "数值超出安全整数范围，结果可能不精确";
  }
}

onShareAppMessage(() => ({ title: "编码转换 · Base64 / URL / 时间戳 / 进制", path: "/pages/tool/codec/index" }));
onShareTimeline(() => ({ title: "编码转换 · Base64 / URL / 时间戳 / 进制" }));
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

.tabs {
  margin-top: 20rpx;
  display: flex;
  gap: 10rpx;
  flex-wrap: wrap;
}

.tab {
  padding: 12rpx 22rpx;
  border-radius: 999rpx;
  background: rgba(17, 24, 39, 0.05);
  font-size: 24rpx;
  color: $panhub-text;
}

.tab.active {
  background: rgba(37, 99, 235, 0.12);
  color: $panhub-primary;
  font-weight: 600;
}

.input-area {
  width: 100%;
  box-sizing: border-box;
  margin-top: 12rpx;
  padding: 18rpx;
  height: 220rpx;
  border-radius: 14rpx;
  background: rgba(17, 24, 39, 0.04);
  font-size: 26rpx;
  line-height: 1.6;
  color: $panhub-text;
}

.line-input {
  flex: 1;
  padding: 16rpx 18rpx;
  border-radius: 14rpx;
  background: rgba(17, 24, 39, 0.04);
  font-size: 26rpx;
  color: $panhub-text;
}

.pill {
  padding: 14rpx 20rpx;
  border-radius: 12rpx;
  border: 1px solid rgba(37, 99, 235, 0.3);
  font-size: 24rpx;
  color: $panhub-primary;
}

.output {
  margin-top: 20rpx;
  padding: 18rpx;
  border-radius: 14rpx;
  background: rgba(37, 99, 235, 0.06);
}

.output-text {
  font-size: 26rpx;
  line-height: 1.6;
  color: $panhub-text;
  word-break: break-all;
}

.error-text {
  margin-top: 14rpx;
  font-size: 24rpx;
  color: #c2410c;
}

.hint {
  display: block;
  margin-top: 12rpx;
  font-size: 22rpx;
  color: $panhub-muted;
  line-height: 1.6;
}

.kv-list {
  margin-top: 18rpx;
  border-radius: 14rpx;
  background: rgba(17, 24, 39, 0.03);
  padding: 6rpx 18rpx;
}

.kv {
  display: flex;
  justify-content: space-between;
  gap: 20rpx;
  padding: 14rpx 0;
  border-bottom: 1px solid rgba(17, 24, 39, 0.06);
}

.kv:last-child {
  border-bottom: none;
}

.kv-k {
  font-size: 24rpx;
  color: $panhub-muted;
  flex-shrink: 0;
}

.kv-v {
  font-size: 24rpx;
  color: $panhub-text;
  text-align: right;
  word-break: break-all;
}

.divider {
  height: 1px;
  margin: 26rpx 0 20rpx;
  background: rgba(17, 24, 39, 0.08);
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
