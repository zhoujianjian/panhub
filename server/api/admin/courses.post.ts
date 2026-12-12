import {
  adminCourses,
  DEFAULT_CATEGORIES,
  normalizeCourse,
  readCourses,
  writeCourses,
  type CourseRecord,
} from "../../utils/adminCourses";
import { tokenMatches } from "../../utils/adminResources";

/**
 * POST /api/admin/courses
 *
 * 需要管理员令牌（请求头 x-admin-token，或 body.token）。
 * 支持四种动作，都只操作 data/courses.json：
 *   { action: "save",   items: [...], categories: [...] }  整体替换
 *   { action: "upsert", item: {...} }                      新增或按 id 更新单条
 *   { action: "delete", id: "c001" }                       删除单条
 *   { action: "toggle", id: "c001" }                       上架 / 下架切换
 */
export default defineEventHandler(async (event) => {
  const body = (await readBody(event)) || {};
  const headers = getRequestHeaders(event) as Record<string, string>;
  const headerToken =
    headers["x-admin-token"] || (headers["authorization"] || "").replace(/^Bearer\s+/i, "");

  if (!tokenMatches(headerToken || body?.token)) {
    setResponseStatus(event, 401);
    return { code: 401, message: "令牌不正确" };
  }

  const file = await readCourses();
  const action = String(body.action || "").trim();

  if (action === "save") {
    if (!Array.isArray(body.items)) {
      setResponseStatus(event, 400);
      return { code: 400, message: "items 必须是数组" };
    }
    const items = body.items
      .map((x: unknown) => normalizeCourse(x))
      .filter((x: CourseRecord | null): x is CourseRecord => !!x);
    const categories =
      Array.isArray(body.categories) && body.categories.length
        ? body.categories.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 12)
        : file.categories.length
          ? file.categories
          : [...DEFAULT_CATEGORIES];

    // 分类被删掉时，把对应条目回落到第一个分类，避免前台出现空分类
    const allowed = new Set(categories);
    for (const item of items) {
      if (!allowed.has(item.category)) item.category = categories[0];
    }

    await writeCourses({ ...file, categories, items });
  } else if (action === "upsert") {
    const item = normalizeCourse(body.item);
    if (!item) {
      setResponseStatus(event, 400);
      return { code: 400, message: "课程数据不合法（标题不能为空）" };
    }
    const idx = file.items.findIndex((x) => x.id === item.id);
    const items = [...file.items];
    if (idx >= 0) items[idx] = item;
    else items.unshift(item);
    await writeCourses({ ...file, items });
  } else if (action === "delete") {
    const id = String(body.id || "").trim();
    if (!id) {
      setResponseStatus(event, 400);
      return { code: 400, message: "缺少 id" };
    }
    const items = file.items.filter((x) => x.id !== id);
    if (items.length === file.items.length) {
      setResponseStatus(event, 404);
      return { code: 404, message: "没有找到该课程" };
    }
    await writeCourses({ ...file, items });
  } else if (action === "toggle") {
    const id = String(body.id || "").trim();
    const items = file.items.map((x) =>
      x.id === id ? { ...x, status: x.status === 1 ? 0 : 1 } : x
    );
    if (!items.some((x) => x.id === id)) {
      setResponseStatus(event, 404);
      return { code: 404, message: "没有找到该课程" };
    }
    await writeCourses({ ...file, items });
  } else {
    setResponseStatus(event, 400);
    return { code: 400, message: "未知的 action，应为 save / upsert / delete / toggle" };
  }

  // 回写后再读一次，保证返回给后台的是磁盘上的真实状态
  const latest = await readCourses();
  return {
    code: 0,
    message: "success",
    data: {
      version: latest.version,
      updatedAt: latest.updatedAt,
      categories: latest.categories,
      items: adminCourses(latest),
      total: latest.items.length,
    },
  };
});
