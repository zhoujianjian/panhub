import { adminCourses, readCourses } from "../../utils/adminCourses";
import { tokenMatches } from "../../utils/adminResources";

/**
 * GET /api/admin/courses
 * 读取完整课程清单（含已下架），需要管理员令牌。
 * 令牌来源：请求头 x-admin-token / 查询参数 token
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event) as Record<string, string>;
  const headers = getRequestHeaders(event) as Record<string, string>;
  const headerToken =
    headers["x-admin-token"] || (headers["authorization"] || "").replace(/^Bearer\s+/i, "");

  if (!tokenMatches(headerToken || query.token)) {
    setResponseStatus(event, 401);
    return { code: 401, message: "令牌不正确" };
  }

  const file = await readCourses();
  return {
    code: 0,
    message: "success",
    data: {
      version: file.version,
      updatedAt: file.updatedAt,
      categories: file.categories,
      items: adminCourses(file),
      total: file.items.length,
    },
  };
});
