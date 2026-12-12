import { setHeader } from "h3";
import { publicCategories, publicCourses, readCourses } from "../utils/adminCourses";

/**
 * GET /api/courses
 *
 * 小程序「精品」页与网页端课程列表的数据来源。
 * - 只返回已上架（status=1）的条目
 * - 只返回开启中的频道（分类），关掉某个频道后，它的资源一并隐藏
 * - **不下发网盘地址**——只有 hasNetdisk 标记，真实链接必须走 /api/courses/unlock 领取
 */
export default defineEventHandler(async (event) => {
  const file = await readCourses();
  const items = publicCourses(file);
  const categories = publicCategories(file);

  setHeader(event, "cache-control", "public, max-age=60");

  return {
    code: 0,
    message: "success",
    data: {
      /** 分类对象数组（已过滤关闭的，已按 sort 排好） */
      categories,
      /** 兼容老客户端：纯名字数组 */
      categoryNames: categories.map((c) => c.name),
      items,
      total: items.length,
      updatedAt: file.updatedAt,
    },
  };
});
