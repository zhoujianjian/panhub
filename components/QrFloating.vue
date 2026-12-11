<template>
  <div class="qr-float" :class="{ 'is-open': open }">
    <!-- 展开面板 -->
    <transition name="qr-pop">
      <div v-if="open" class="qr-panel" role="dialog" aria-label="扫码使用小程序与关注公众号">
        <button class="qr-close" type="button" aria-label="收起" @click="collapse">×</button>
        <p class="qr-panel-title">微信扫一扫，直接用</p>
        <div class="qr-panel-grid">
          <div class="qr-panel-item">
            <div class="qr-panel-frame">
              <img src="/miniprogram-qr.jpg" alt="盘搜小能手 小程序码" loading="lazy" />
            </div>
            <strong>小程序</strong>
            <span>盘搜小能手</span>
          </div>
          <div class="qr-panel-item">
            <div class="qr-panel-frame">
              <img src="/wechat-qr.jpg" alt="5i分享 公众号二维码" loading="lazy" />
            </div>
            <strong>公众号</strong>
            <span>关注收新资源</span>
          </div>
        </div>
        <p class="qr-panel-tip">小程序免登录直接搜 · 公众号推送更新</p>
      </div>
    </transition>

    <!-- 悬浮入口 -->
    <button
      class="qr-fab"
      type="button"
      :aria-expanded="open"
      aria-label="打开扫码入口"
      @click="toggle">
      <span class="qr-fab-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1.4" />
          <rect x="14" y="3" width="7" height="7" rx="1.4" />
          <rect x="3" y="14" width="7" height="7" rx="1.4" />
          <path d="M14 14h3v3h-3z" />
          <path d="M20 14v.01M20 20h.01M14 20v.01" />
        </svg>
      </span>
      <span class="qr-fab-text">微信扫码</span>
      <span class="qr-fab-dot" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from "vue";

/**
 * 右下角常驻扫码入口
 *
 * 产品取舍：
 * - 不做「一进站就弹窗」——打扰搜索这个主任务，转化反而更差；
 * - 用常驻悬浮入口（桌面带文字、移动端圆形按钮），点一下展开两码，QR 做到 120px 才扫得动；
 * - 用户主动关闭后记 3 天，不反复骚扰；同时页面底部仍有完整推广区兜底。
 */
const STORAGE_KEY = "5i.qrFloat.dismissedAt";
const DISMISS_DAYS = 3;

const open = ref(false);

function toggle() {
  open.value = !open.value;
}

function collapse() {
  open.value = false;
  try {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
  } catch {
    /* 忽略隐私模式下的写入失败 */
  }
}

function dismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_DAYS * 24 * 3600 * 1000;
  } catch {
    return false;
  }
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape") open.value = false;
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  // 桌面端首次进站默认展开一次，让入口自己说明用途；关过的人 3 天内不再展开
  if (window.matchMedia("(min-width: 900px)").matches && !dismissedRecently()) {
    open.value = true;
  }
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
});
</script>

<style scoped>
.qr-float {
  position: fixed;
  right: 20px;
  bottom: calc(20px + env(safe-area-inset-bottom, 0px));
  z-index: 900;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
  pointer-events: none;
}

.qr-fab {
  pointer-events: auto;
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 15px 10px 12px;
  border: 1px solid rgba(169, 131, 75, 0.28);
  border-radius: 999px;
  background: var(--bg-primary, #fff);
  color: var(--text-primary, #17171d);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.02em;
  cursor: pointer;
  box-shadow: 0 12px 30px -12px rgba(23, 23, 29, 0.35);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.qr-fab:hover {
  transform: translateY(-2px);
  border-color: rgba(169, 131, 75, 0.6);
  box-shadow: 0 16px 34px -12px rgba(23, 23, 29, 0.42);
}

.qr-fab-icon {
  display: inline-flex;
  width: 22px;
  height: 22px;
  color: #a9834b;
}

.qr-fab-icon svg {
  width: 100%;
  height: 100%;
}

.qr-fab-dot {
  position: absolute;
  top: -3px;
  right: -3px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #d8b981;
  box-shadow: 0 0 0 3px rgba(216, 185, 129, 0.25);
  animation: qr-pulse 2.4s ease-out infinite;
}

@keyframes qr-pulse {
  0% { box-shadow: 0 0 0 0 rgba(216, 185, 129, 0.5); }
  70% { box-shadow: 0 0 0 9px rgba(216, 185, 129, 0); }
  100% { box-shadow: 0 0 0 0 rgba(216, 185, 129, 0); }
}

.qr-panel {
  pointer-events: auto;
  position: relative;
  width: 300px;
  padding: 16px 16px 12px;
  border-radius: 18px;
  background: var(--bg-primary, #fff);
  border: 1px solid var(--border-color, rgba(23, 23, 29, 0.08));
  box-shadow: 0 24px 50px -18px rgba(23, 23, 29, 0.45);
}

.qr-panel-title {
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary, #17171d);
}

.qr-close {
  position: absolute;
  top: 8px;
  right: 10px;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--text-secondary, #8a8a95);
  font-size: 17px;
  line-height: 1;
  cursor: pointer;
}

.qr-close:hover {
  background: rgba(23, 23, 29, 0.06);
  color: var(--text-primary, #17171d);
}

.qr-panel-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.qr-panel-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  text-align: center;
}

.qr-panel-frame {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 12px;
  overflow: hidden;
  background: #fff;
  border: 1px solid rgba(23, 23, 29, 0.07);
  margin-bottom: 6px;
}

.qr-panel-frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.qr-panel-item strong {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-primary, #17171d);
}

.qr-panel-item span {
  font-size: 11.5px;
  color: var(--text-secondary, #6b6b76);
}

.qr-panel-tip {
  margin: 10px 0 0;
  padding-top: 9px;
  border-top: 1px dashed var(--border-color, rgba(23, 23, 29, 0.1));
  font-size: 11.5px;
  text-align: center;
  color: var(--text-secondary, #8a8a95);
}

.qr-pop-enter-active,
.qr-pop-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
  transform-origin: bottom right;
}

.qr-pop-enter-from,
.qr-pop-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.97);
}

@media (max-width: 640px) {
  .qr-float {
    right: 14px;
    bottom: calc(14px + env(safe-area-inset-bottom, 0px));
  }

  .qr-fab {
    padding: 0;
    width: 52px;
    height: 52px;
    justify-content: center;
    border-radius: 50%;
  }

  .qr-fab-text {
    display: none;
  }

  .qr-panel {
    width: min(320px, calc(100vw - 28px));
  }
}

:global(.dark) .qr-fab {
  background: #17171d;
  border-color: rgba(216, 185, 129, 0.3);
}

:global(.dark) .qr-panel {
  background: #14141a;
  border-color: rgba(255, 255, 255, 0.09);
}

:global(.dark) .qr-close:hover {
  background: rgba(255, 255, 255, 0.08);
}
</style>
