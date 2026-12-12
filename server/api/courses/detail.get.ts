import { setHeader } from "h3";
import { maskCourse, publicCategories, readCourses } from "../../utils/adminCourses";

/**
 * GET /api/courses/detail?id=c001
 *
 * 详情页单独拉一条，供分享进入（没有列表缓存）的场景使用。
 * 同样不下发网盘地址；频道被关闭或内容下架时一律 404。
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event) as Record<string, string>;
  const id = String(query.id || "").trim();

  setHeader(event, "cache-control", "public, max-age=60");

  if (!id) {
    setResponseStatus(event, 400);
    return { code: 400, message: "缺少 id" };
  }

  const file = await readCourses();
  const open = new Set(publicCategories(file).map((c) => c.name));
  const item = file.items.find(
    (x) => x.id === id && x.status === 1 && open.has(x.category)
  );
  if (!item) {
    setResponseStatus(event, 404);
    return { code: 404, message: "内容不存在或已下架" };
  }

  return { code: 0, message: "success", data: maskCourse(item) };
});
