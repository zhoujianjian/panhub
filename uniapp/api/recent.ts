import { apiRequest } from "../utils/request";

export interface RecentSearchItem {
  term: string;
  lastSearched?: number;
}

/**
 * 拉取全站最近搜索（所有人最近的搜索词，按时间倒序）
 * 接口：GET <apiBase>/recent-searches?limit=50
 */
export async function fetchRecentSearches(
  apiBase: string,
  limit = 50
): Promise<RecentSearchItem[]> {
  const res = await apiRequest<any>({
    apiBase,
    path: `recent-searches?limit=${encodeURIComponent(String(limit))}`,
    method: "GET",
    timeoutMs: 8000
  });
  const list = res.data?.data?.terms;
  return Array.isArray(list) ? list : [];
}

/** 上报一次搜索词，供全站最近搜索列表使用（失败静默，不影响搜索结果） */
export async function recordRecentSearch(apiBase: string, term: string): Promise<void> {
  const t = (term || "").trim();
  if (!t) return;
  try {
    await apiRequest<any>({
      apiBase,
      path: "recent-searches",
      method: "POST",
      data: { term: t },
      timeoutMs: 8000
    });
  } catch {
    // ignore
  }
}
