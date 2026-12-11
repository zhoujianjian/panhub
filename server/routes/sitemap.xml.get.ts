import { defineEventHandler, setHeader } from "h3";
import { getSeoKeywords } from "../utils/seoKeywords";

/**
 * 动态站点地图 /sitemap.xml
 *
 * - 首页 / API 文档 / 关键词落地页
 * - 关键词来自「精选主题词 + 站内热搜」，只收有真实搜索意图的词
 * - 域名取自 runtimeConfig.public.siteUrl，换域名不用改代码
 */
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig();
  const siteUrl = (config.public?.siteUrl as string) || "";
  const base = siteUrl.replace(/\/$/, "");
  const today = new Date().toISOString().split("T")[0];

  const urls: { loc: string; priority: number; changefreq: string }[] = [
    { loc: `${base}/`, priority: 1.0, changefreq: "daily" },
    { loc: `${base}/api`, priority: 0.3, changefreq: "monthly" },
  ];

  try {
    const keywords = await getSeoKeywords();
    for (const item of keywords.slice(0, 200)) {
      urls.push({
        loc: `${base}/s/${encodeURIComponent(item.kw)}`,
        priority: item.count > 0 ? 0.8 : 0.6,
        changefreq: "weekly",
      });
    }
  } catch {
    // 关键词池异常时至少保证首页可收录
  }

  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` +
    urls
      .map(
        (u) =>
          `<url><loc>${u.loc}</loc><lastmod>${today}</lastmod>` +
          `<changefreq>${u.changefreq}</changefreq>` +
          `<priority>${u.priority.toFixed(1)}</priority></url>`
      )
      .join("") +
    `</urlset>`;

  setHeader(event, "content-type", "application/xml; charset=utf-8");
  setHeader(event, "cache-control", "public, max-age=600");
  return body;
});
