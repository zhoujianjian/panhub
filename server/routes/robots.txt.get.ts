import { defineEventHandler, setHeader } from "h3";

/**
 * 动态 robots.txt
 *
 * 域名取自 runtimeConfig.public.siteUrl —— 静态文件做不到这一点，
 * 换域名后静态 robots.txt 里的 Sitemap 地址就会失效（原来指向
 * panhub.shenzjd.com，那个域名根本没有站点地图）。
 */
export default defineEventHandler((event) => {
  const config = useRuntimeConfig();
  const base = ((config.public?.siteUrl as string) || "").replace(/\/$/, "");

  const body = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin/",
    "Disallow: /api/",
    "",
    "# 允许各家搜索与 AI 抓取（内容本身就是公开资源索引）",
    "User-agent: Baiduspider",
    "Allow: /",
    "",
    "User-agent: Bytespider",
    "Allow: /",
    "",
    "User-agent: Googlebot",
    "Allow: /",
    "",
    `Sitemap: ${base}/sitemap.xml`,
    "",
  ].join("\n");

  setHeader(event, "content-type", "text/plain; charset=utf-8");
  setHeader(event, "cache-control", "public, max-age=600");
  return body;
});
