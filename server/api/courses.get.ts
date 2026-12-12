import { setHeader } from "h3";
import { publicCourses, readCourses } from "../utils/adminCourses";

/**
 * GET /api/courses
 *
 * 小程序「技能学习」页与网页端课程列表的数据来源。
 * 只返回已上架（status=1）的条目，下架内容不会出现在前台。
 * **不下发网盘地址**——只有 hasNetdisk 标记，真实链接必须走 /api/courses/unlock 领取。
 */
export default defineEventHandler(async (event) => {
  const file = await readCourses();
  const items = publicCourses(file);

  setHeader(event, "cache-control", "public, max-age=60");

  return {
    code: 0,
    message: "success",
    data: {
      categories: file.categories,
      items,
      total: items.length,
      updatedAt: file.updatedAt,
    },
  };
});
