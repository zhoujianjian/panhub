const BLOCKED_SEARCH_PATTERN =
  /电影|电视剧|综艺|动漫|动画|番剧|美剧|韩剧|日剧|泰剧|纪录片|未删减|全集|磁力|种子|torrent|bt下载|在线看片|网盘资源|阿甘|三体|狂飙/i;

const BLOCKED_DISPLAY_PATTERN =
  /电影|电视剧|综艺|动漫|动画|番剧|美剧|韩剧|日剧|泰剧|纪录片|全集|磁力|种子|torrent|bt下载|在线看片|资源|小说|电子书|听书|评书|漫画|numberblock|阿甘/i;

export function isMiniappBlockedSearchTerm(term: string): boolean {
  return BLOCKED_SEARCH_PATTERN.test(String(term || "").trim());
}

export function isMiniappDisplayableTerm(term: string): boolean {
  const text = String(term || "").trim();
  if (!text || text.length > 32) return false;
  return !BLOCKED_DISPLAY_PATTERN.test(text);
}

export function maskLinkForDisplay(url: string): string {
  const value = String(url || "").trim();
  if (!value) return "";

  try {
    const parsed = new URL(value);
    const host = parsed.host.replace(/^www\./, "");
    return `公开链接索引 · ${host}`;
  } catch {
    if (value.startsWith("magnet:") || value.startsWith("ed2k://")) {
      return "链接类型已隐藏";
    }
    return "公开链接索引";
  }
}

/* ============================================================
 * 可选的客户端结果过滤（默认不启用）
 *
 * 这是一套「提审前收紧展示」的工具函数，由 config/ops.ts 的
 * enforceMiniappSafe 控制是否调用，默认关闭。后端是自有服务时，
 * 返回什么就展示什么，不要在客户端替用户删结果。
 *
 * 仅当开启 enforceMiniappSafe 且后端确实未按 miniapp_safe 过滤时，
 * 才用它再拦一道磁力/种子与影视标题。
 * ============================================================ */

const SAFE_CLOUD_TYPES = new Set([
  "aliyun",
  "quark",
  "baidu",
  "115",
  "xunlei",
  "uc",
  "tianyi",
  "123",
  "mobile",
]);

const BLOCKED_LINK_TYPES = new Set(["magnet", "ed2k", "torrent"]);

const CLIENT_BLOCKED_TITLE_PATTERN =
  /\b(tv|web-?dl|bluray|baha|aac|mp4|mkv|flac|scan|raws?|1080p|720p|2160p|4k|hevc|x264|x265|10bit|batch|bdrip|webrip|hdr)\b|电影|剧场版|电视剧|综艺|动漫|动画|番剧|国漫|里番|新番|OVA|字幕组|压制|美剧|韩剧|日剧|泰剧|纪录片|未删减|全集|连载|熟肉|生肉|中字|双字|磁力|种子|迅雷|bt下载/i;

export function isMiniappSafeLinkType(type: string | undefined): boolean {
  const t = String(type || "").trim().toLowerCase();
  if (!t) return false;
  if (BLOCKED_LINK_TYPES.has(t)) return false;
  return SAFE_CLOUD_TYPES.has(t);
}

export function isMiniappSafeTitle(title: string | undefined): boolean {
  const t = String(title || "").trim();
  if (!t) return false;
  return !CLIENT_BLOCKED_TITLE_PATTERN.test(t);
}

type LinkItemLike = { note?: string; [key: string]: any };

/**
 * 过滤聚合结果。返回过滤后的数据和被剔除的条数，
 * 被剔除数用于给用户提示「接口返回了不符合小程序规则的内容」。
 */
export function filterMergedLinksForClient<T extends LinkItemLike>(
  merged: Record<string, T[]> | undefined | null
): { data: Record<string, T[]>; removed: number } {
  const out: Record<string, T[]> = {};
  let removed = 0;

  for (const [type, items] of Object.entries(merged || {})) {
    const list = Array.isArray(items) ? items : [];
    if (!isMiniappSafeLinkType(type)) {
      removed += list.length;
      continue;
    }
    const safe: T[] = [];
    for (const item of list) {
      if (isMiniappSafeTitle(item?.note)) safe.push(item);
      else removed += 1;
    }
    if (safe.length > 0) out[type] = safe;
  }

  return { data: out, removed };
}
