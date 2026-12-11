<template>
  <section class="seo-intro" aria-labelledby="seoIntroTitle">
    <div class="seo-intro__main">
      <h2 id="seoIntroTitle" class="seo-intro__title">关于 5i分享</h2>
      <p>
        5i分享是一个<strong>全网网盘资源搜索</strong>工具。输入关键词，它会同时向夸克网盘、百度网盘、
        阿里云盘、115、迅雷云盘、UC网盘、天翼云盘、123网盘、移动云盘等 15 个来源发起检索，
        把散落在各处的分享链接汇总到一页，按平台分类展示，并直接给出提取码。
      </p>
      <p>
        和传统网盘搜索引擎不同，5i分享<strong>不建站内资源库</strong>：链接始终指向原始分享页，
        失效了就是失效了，不会用缓存或假链接骗点击。搜索是实时的，结果随到随出，
        不用等十几个来源全部跑完才看到东西。
      </p>
      <p>
        全站免注册、免登录、无广告弹窗，手机浏览器和微信里都能直接用；
        也可以在微信里搜索小程序「盘搜小能手」，或者扫码关注公众号接收新资源与失效补链通知。
      </p>
    </div>

    <div class="seo-intro__faq">
      <h2 class="seo-intro__title">常见问题</h2>
      <details v-for="(item, i) in faqs" :key="item.q" class="faq-item" :open="i === 0">
        <summary class="faq-item__q">
          <h3>{{ item.q }}</h3>
          <span class="faq-item__icon" aria-hidden="true">+</span>
        </summary>
        <p class="faq-item__a">{{ item.a }}</p>
      </details>
    </div>
  </section>
</template>

<script setup lang="ts">
const config = useRuntimeConfig();
const siteUrl = ((config.public?.siteUrl as string) || "").replace(/\/$/, "");

const faqs = [
  {
    q: "5i分享 是什么？",
    a: "一个网盘资源聚合搜索工具。它不是网盘，也不存储文件，只负责把公开的分享链接检索出来并汇总展示，点开即跳转到对应的网盘页面。",
  },
  {
    q: "支持哪些网盘？",
    a: "目前覆盖夸克网盘、百度网盘、阿里云盘、115 网盘、迅雷云盘、UC 网盘、天翼云盘、123 网盘、移动云盘等主流平台，共 15 个资源来源同时检索。",
  },
  {
    q: "需要注册或付费吗？",
    a: "不需要。搜索、查看链接、复制提取码全部免费，也不用注册账号。",
  },
  {
    q: "搜不到想要的资源怎么办？",
    a: "先试着把关键词缩短，比如用「阿甘正传」而不是「阿甘正传 1994 国英双语 4K 下载」；网盘搜索对长句和修饰词不敏感，越短的核心词命中率越高。还可以换用同义词，比如「教程」和「课程」。",
  },
  {
    q: "链接失效了怎么办？",
    a: "分享链接由第三方用户创建，随时可能被取消。看到「分享已取消」说明该链接已失效，可以回搜索结果换一条其他来源的链接；如果是我们自有资源库里的条目，关注公众号后回复关键词可以申请补链。",
  },
  {
    q: "手机上怎么用？",
    a: "直接用手机浏览器打开本站即可，页面适配了移动端。也可以打开微信搜索小程序「盘搜小能手」，免登录直接搜，体验更接近原生应用。",
  },
];

// FAQ 结构化数据：搜索结果里可以直接展开问答，提升点击率
useHead({
  script: [
    {
      type: "application/ld+json",
      innerHTML: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
        ...(siteUrl ? { url: `${siteUrl}/` } : {}),
      }),
    },
  ],
});
</script>

<style scoped>
.seo-intro {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 18px;
  margin: 8px 0 4px;
}

.seo-intro__main,
.seo-intro__faq {
  padding: 24px 26px;
  border-radius: var(--radius-lg);
  background: var(--bg-glass);
  border: 1px solid var(--border-light);
  box-shadow: var(--shadow-sm);
}

.seo-intro__title {
  margin: 0 0 14px;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--text-primary);
}

.seo-intro__main p {
  margin: 0 0 12px;
  font-size: 13.5px;
  line-height: 1.85;
  color: var(--text-secondary);
}

.seo-intro__main p:last-child {
  margin-bottom: 0;
}

.seo-intro__main strong {
  color: var(--text-primary);
  font-weight: 600;
}

.faq-item {
  border-top: 1px solid var(--border-light);
  padding: 10px 0;
}

.faq-item:first-of-type {
  border-top: 0;
  padding-top: 0;
}

.faq-item__q {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
  list-style: none;
}

.faq-item__q::-webkit-details-marker {
  display: none;
}

.faq-item__q h3 {
  margin: 0;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--text-primary);
}

.faq-item__icon {
  flex: none;
  width: 18px;
  height: 18px;
  line-height: 16px;
  text-align: center;
  border-radius: 50%;
  border: 1px solid var(--border-medium);
  color: var(--text-tertiary);
  font-size: 13px;
  transition: transform var(--transition-fast), color var(--transition-fast);
}

.faq-item[open] .faq-item__icon {
  transform: rotate(45deg);
  color: var(--secondary);
  border-color: var(--secondary);
}

.faq-item__a {
  margin: 8px 0 2px;
  font-size: 13px;
  line-height: 1.75;
  color: var(--text-secondary);
}

@media (max-width: 860px) {
  .seo-intro {
    grid-template-columns: 1fr;
  }
  .seo-intro__main,
  .seo-intro__faq {
    padding: 20px 18px;
  }
}
</style>
