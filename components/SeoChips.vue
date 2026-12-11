<template>
  <section v-if="links.length" class="seo-chips" aria-labelledby="seoChipsTitle">
    <div class="seo-chips__head">
      <h2 id="seoChipsTitle" class="seo-chips__title">热门资源关键词</h2>
      <span class="seo-chips__hint">点词直达，聚合夸克 / 百度 / 阿里云盘等来源</span>
    </div>
    <ul class="seo-chips__list">
      <li v-for="item in links" :key="item.kw">
        <a class="seo-chip" :href="`/s/${encodeURIComponent(item.kw)}`">
          {{ item.kw }}
          <span v-if="item.count" class="seo-chip__count">{{ item.count }}</span>
        </a>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
interface SeoLink {
  kw: string;
  count: number;
  hot: boolean;
}

const props = withDefaults(defineProps<{ limit?: number }>(), { limit: 24 });

// 服务端渲染：让搜索引擎能顺着这些 <a> 抓到落地页
const { data } = await useFetch<{ data: { links: SeoLink[] } }>(
  "/api/seo/keywords",
  { key: "seo-keywords", default: () => ({ data: { links: [] } }) }
);

const links = computed(() => (data.value?.data?.links || []).slice(0, props.limit));
</script>

<style scoped>
.seo-chips {
  margin: 8px 0 4px;
  padding: 22px 24px;
  border-radius: var(--radius-lg);
  background: var(--bg-glass);
  border: 1px solid var(--border-light);
  box-shadow: var(--shadow-sm);
}

.seo-chips__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 14px;
}

.seo-chips__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--text-primary);
}

.seo-chips__hint {
  font-size: 12.5px;
  color: var(--text-tertiary);
}

.seo-chips__list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.seo-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--border-light);
  background: var(--bg-secondary);
  color: var(--text-secondary);
  font-size: 13px;
  text-decoration: none;
  transition: color var(--transition-fast), border-color var(--transition-fast),
    transform var(--transition-fast);
}

.seo-chip:hover {
  color: var(--secondary);
  border-color: var(--secondary);
  transform: translateY(-1px);
}

.seo-chip__count {
  font-size: 11px;
  color: var(--text-tertiary);
  padding-left: 5px;
  border-left: 1px solid var(--border-light);
}

@media (max-width: 640px) {
  .seo-chips {
    padding: 18px 16px;
  }
}
</style>
