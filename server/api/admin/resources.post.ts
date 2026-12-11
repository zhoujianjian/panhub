import {
  dedupe,
  normalizeItem,
  parseText,
  readItems,
  tokenMatches,
  writeItems,
  type ResourceItem,
} from "../../utils/adminResources";

/**
 * POST /api/admin/resources
 *
 * 两种提交方式（都需要管理员令牌）：
 *   { "text": "标题  https://pan.quark.cn/s/xxx\n..." }   批量文本，整体替换
 *   { "items": [ { title, url, platform, tags } ] }       结构化，整体替换
 *   { "text": "...", "append": true } / { "items": [...], "append": true }  追加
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

  let incoming: ResourceItem[] = [];
  let skipped = 0;

  if (typeof body.text === "string" && body.text.trim()) {
    const parsed = parseText(body.text);
    incoming = parsed.items;
    skipped = parsed.skipped;
  } else if (Array.isArray(body.items)) {
    incoming = body.items
      .map(normalizeItem)
      .filter((x: ResourceItem | null): x is ResourceItem => !!x);
    skipped = body.items.length - incoming.length;
  } else {
    setResponseStatus(event, 400);
    return { code: 400, message: "请提供 text 或 items" };
  }

  const merged = body.append ? [...(await readItems()), ...incoming] : incoming;
  const items = dedupe(merged);

  if (items.length === 0) {
    setResponseStatus(event, 400);
    return {
      code: 400,
      message: "没有解析到有效资源（需要「标题 + http(s) 链接」）",
    };
  }

  await writeItems(items);

  return {
    code: 0,
    message: "saved",
    count: items.length,
    added: items.length - (body.append ? merged.length - incoming.length : 0),
    skipped,
  };
});
