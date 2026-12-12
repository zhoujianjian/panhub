import { getRequestIP, readBody, setHeader } from "h3";
import {
  NETDISK_LABELS,
  publicCategories,
  readCourses,
  writeCourses,
} from "../../utils/adminCourses";

/**
 * POST /api/courses/unlock
 *
 * 领取网盘链接。小程序端流程：用户点「获取网盘链接」→ 播放激励视频广告 →
 * 广告看完后调这个接口拿地址。链接不随列表下发，只在这里返回。
 *
 * 请求：{ "id": "c001" }
 * 响应：{ code: 0, data: { type, typeLabel, url, code } }
 *
 * 说明：这是防「随手扒列表」的措施，不是强鉴权——小程序包本身可反编译，
 * 真要有心的人绕得过。它的作用是不让链接出现在任何可缓存的公开响应里。
 */

/** 极简频控：同一 IP 每分钟最多 40 次，防止被脚本刷爆 */
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 40;
const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const rec = hits.get(ip);
  if (!rec || now > rec.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  rec.count += 1;
  return rec.count > RATE_LIMIT;
}

export default defineEventHandler(async (event) => {
  setHeader(event, "cache-control", "no-store");

  const ip = getRequestIP(event, { xForwardedFor: true }) || "unknown";
  if (rateLimited(ip)) {
    setResponseStatus(event, 429);
    return { code: 429, message: "操作太频繁，请稍后再试" };
  }

  const body = (await readBody(event).catch(() => ({}))) || {};
  const id = String((body as Record<string, unknown>)?.id || "").trim();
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
  if (!item.netdiskUrl) {
    return { code: 404, message: "该内容暂未提供网盘地址，请稍后再来" };
  }

  // 浏览量 +1 落盘，失败不影响领取
  try {
    const items = file.items.map((x) =>
      x.id === id ? { ...x, views: x.views + 1 } : x
    );
    await writeCourses({ ...file, items });
  } catch {
    /* 统计数据不重要，忽略 */
  }

  return {
    code: 0,
    message: "success",
    data: {
      id: item.id,
      title: item.title,
      type: item.netdiskType,
      typeLabel: NETDISK_LABELS[item.netdiskType],
      url: item.netdiskUrl,
      code: item.netdiskCode || "",
    },
  };
});
