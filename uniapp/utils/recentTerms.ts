import { isMiniappDisplayableTerm } from "./miniappSafety";

/** 全站最近搜索展示条数 */
export const RECENT_LIMIT = 50;

/**
 * 规整服务端返回的最近搜索词：
 * 去空白 → 去重（保留首次出现，即时间最新）→ 过滤小程序不可展示词 → 截断到 limit
 */
export function normalizeRecentTerms(input: unknown, limit = RECENT_LIMIT): string[] {
  const list = Array.isArray(input) ? input : [];
  const seen = new Set<string>();
  const out: string[] = [];

  for (const item of list) {
    const raw =
      typeof item === "string"
        ? item
        : item && typeof item === "object"
          ? (item as { term?: unknown }).term
          : "";
    const term = String(raw ?? "").trim();
    if (!term) continue;
    if (seen.has(term)) continue;
    if (!isMiniappDisplayableTerm(term)) continue;
    seen.add(term);
    out.push(term);
    if (out.length >= limit) break;
  }

  return out;
}
