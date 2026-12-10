import { apiRequest } from "../utils/request";
import type { DoubanHotData, GenericResponse } from "../types/api";

export type DoubanCategory =
  | "douban-movie"
  | "douban-top250"
  | "douban-weekly"
  | "douban-us-box";

export const DOUBAN_CATEGORIES: Array<{ key: DoubanCategory; label: string }> = [
  { key: "douban-movie", label: "热门电影" },
  { key: "douban-top250", label: "Top 250" },
  { key: "douban-weekly", label: "口碑榜" },
  { key: "douban-us-box", label: "北美票房" },
];

/** 去掉标题里的「【8.7】」评分前缀，作为搜索关键词 */
export function extractSearchTerm(title: string): string {
  return String(title || "")
    .replace(/^【[\d.]+】/, "")
    .trim();
}

/** 从标题前缀里取评分，取不到返回空串 */
export function extractRating(title: string): string {
  const m = String(title || "").match(/^【([\d.]+)】/);
  return m ? m[1] : "";
}

export async function fetchDoubanHot(
  apiBase: string,
  category: DoubanCategory,
  page = 1,
  limit = 20
): Promise<DoubanHotData> {
  const query = [
    `category=${encodeURIComponent(category)}`,
    `page=${page}`,
    `limit=${limit}`,
  ].join("&");

  const res = await apiRequest<GenericResponse<DoubanHotData>>({
    apiBase,
    path: `douban-hot?${query}`,
    method: "GET",
  });

  const body = res.data as any;
  const data = body?.data || {};
  return {
    category: String(data.category || category),
    items: Array.isArray(data.items) ? data.items : [],
    hasMore: Boolean(data.hasMore),
    page: Number(data.page) || page,
    limit: Number(data.limit) || limit,
  };
}
