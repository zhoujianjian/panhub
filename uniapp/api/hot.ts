import { apiRequest } from "../utils/request";

export async function fetchHotSearches(
  apiBase: string,
  limit = 12
): Promise<{ hotSearches: Array<{ term: string; count?: number }> }> {
  const res = await apiRequest<any>({
    apiBase,
    path: `hot-searches?limit=${encodeURIComponent(String(limit))}`,
    method: "GET"
  });
  return res.data?.data || { hotSearches: [] };
}

export async function recordHotSearch(apiBase: string, term: string): Promise<void> {
  try {
    await apiRequest<any>({
      apiBase,
      path: "hot-searches",
      method: "POST",
      data: { term }
    });
  } catch {
    // ignore
  }
}
