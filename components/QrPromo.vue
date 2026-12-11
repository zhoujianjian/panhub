<template>
  <section class="qr-promo" aria-label="扫码使用小程序与关注公众号">
    <div class="qr-promo-head">
      <h2 class="qr-promo-title">微信扫一扫，随时随地搜</h2>
      <p class="qr-promo-sub">
        小程序免登录直接搜，公众号接收最新资源与更新通知
      </p>
    </div>

    <div class="qr-grid">
      <article class="qr-card qr-card--mini">
        <div class="qr-frame">
          <img
            src="/miniprogram-qr.jpg"
            alt="盘搜小能手 小程序码"
            width="116"
            height="116"
            loading="lazy" />
        </div>
        <div class="qr-body">
          <span class="qr-tag">小程序</span>
          <h3 class="qr-name">盘搜小能手</h3>
          <p class="qr-desc">扫一扫，直接在微信里搜全网网盘资源，不用记网址</p>
        </div>
      </article>

      <article class="qr-card qr-card--mp">
        <div class="qr-frame">
          <img
            src="/wechat-qr.jpg"
            alt="5i分享 公众号二维码"
            width="116"
            height="116"
            loading="lazy" />
        </div>
        <div class="qr-body">
          <span class="qr-tag">公众号</span>
          <h3 class="qr-name">关注 5i分享</h3>
          <p class="qr-desc">新资源、失效补链、站点更新，第一时间推给你</p>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
// 首页扫码推广区：小程序码 + 公众号二维码
</script>

<style scoped>
.qr-promo {
  margin: 28px 0 8px;
}

.qr-promo-head {
  margin-bottom: 14px;
}

.qr-promo-title {
  margin: 0 0 4px;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: 0.2px;
  color: var(--text-primary, #17171d);
}

.qr-promo-sub {
  margin: 0;
  font-size: 13px;
  color: var(--text-secondary, #6b6b76);
}

.qr-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.qr-card {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 18px;
  border: 1px solid var(--border-color, rgba(23, 23, 29, 0.08));
  border-radius: 18px;
  background: var(--bg-primary, #fff);
  box-shadow: 0 1px 2px rgba(23, 23, 29, 0.04);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.qr-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 28px rgba(23, 23, 29, 0.09);
}

.qr-frame {
  flex: 0 0 auto;
  width: 116px;
  height: 116px;
  border-radius: 12px;
  overflow: hidden;
  background: #fff;
  border: 1px solid rgba(23, 23, 29, 0.07);
}

.qr-frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.qr-body {
  min-width: 0;
}

.qr-tag {
  display: inline-block;
  padding: 2px 8px;
  margin-bottom: 6px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.4px;
  color: #8a6a3b;
  background: rgba(216, 185, 129, 0.18);
  border-radius: 999px;
}

.qr-name {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary, #17171d);
}

.qr-desc {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--text-secondary, #6b6b76);
}

@media (max-width: 720px) {
  .qr-grid {
    grid-template-columns: 1fr;
  }

  .qr-frame {
    width: 96px;
    height: 96px;
  }
}

:global(.dark) .qr-card {
  background: var(--bg-primary, #14141a);
  border-color: rgba(255, 255, 255, 0.08);
}

:global(.dark) .qr-frame {
  border-color: rgba(255, 255, 255, 0.1);
}

:global(.dark) .qr-tag {
  color: #e7d3a9;
  background: rgba(216, 185, 129, 0.16);
}
</style>
