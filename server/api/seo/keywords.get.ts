import { defineEventHandler, setHeader } from "h3";
import { getSeoLinks } from "../../utils/seoKeywords";

/**
 * 首页 / 落地页的「热门搜索」链接数据
 * 返回带自有资源命中数的关键词，供服务端渲染成可爬取的 <a> 链接
 */
export default defineEventHandler(async (event) => {
  const links = await getSeoLinks(24);
  setHeader(event, "cache-control", "public, max-age=600, s-maxage=3600");
  return { code: 0, data: { links } };
});
