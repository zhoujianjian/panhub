import type { SearchResult, MergedLinks } from "../types/models";

const BLOCKED_LINK_TYPES = new Set(["magnet", "ed2k", "torrent"]);

const BLOCKED_TITLE_PATTERN =
  /\b(tv|web-?dl|bluray|baha|aac|mp4|mkv|flac|scan|raws?|1080p|720p|2160p|4k|hevc|x264|x265|10bit|batch|bdrip|webrip|hdr)\b|电影|剧场版|电视剧|综艺|动漫|动画|番剧|国漫|里番|新番|OVA|字幕组|压制|美剧|韩剧|日剧|泰剧|纪录片|未删减|全集|连载|熟肉|生肉|中字|双字|磁力|种子|迅雷|bt下载/i;

const BLOCKED_TERM_PATTERN =
  /电影|电视剧|综艺|动漫|动画|番剧|美剧|韩剧|日剧|泰剧|纪录片|未删减|全集|磁力|种子|torrent|bt下载|在线看片|网盘资源|阿甘|三体|狂飙/i;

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

function normalizeText(value: string | undefined): string {
  return String(value || "").trim();
}

export function isMiniappBlockedKeyword(keyword: string): boolean {
  const text = normalizeText(keyword);
  if (!text) return false;
  return BLOCKED_TERM_PATTERN.test(text);
}

export function isMiniappSafeLinkType(type: string | undefined): boolean {
  const normalized = normalizeText(type).toLowerCase();
  if (!normalized) return false;
  if (BLOCKED_LINK_TYPES.has(normalized)) return false;
  return SAFE_CLOUD_TYPES.has(normalized);
}

export function isMiniappSafeTitle(title: string | undefined): boolean {
  const text = normalizeText(title);
  if (!text) return false;
  return !BLOCKED_TITLE_PATTERN.test(text);
}

export function filterSearchResultsForMiniapp(results: SearchResult[]): SearchResult[] {
  const out: SearchResult[] = [];

  for (const result of results || []) {
    if (!isMiniappSafeTitle(result.title)) continue;

    const links = (result.links || []).filter((link) =>
      isMiniappSafeLinkType(link.type)
    );

    if (links.length === 0) continue;

    out.push({
      ...result,
      links,
    });
  }

  return out;
}

export function filterMergedLinksForMiniapp(merged: MergedLinks): MergedLinks {
  const out: MergedLinks = {};

  for (const [type, items] of Object.entries(merged || {})) {
    if (!isMiniappSafeLinkType(type)) continue;

    const safeItems = (items || []).filter((item) => isMiniappSafeTitle(item.note));
    if (safeItems.length > 0) {
      out[type] = safeItems;
    }
  }

  return out;
}
