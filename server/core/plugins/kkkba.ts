import { BaseAsyncPlugin, registerGlobalPlugin } from "./manager";
import type { SearchResult } from "../types/models";
import { ofetch } from "ofetch";

// 心悦搜索 (675061370/xinyue-search) 内置的 KK 线路：m.kkkba.com
// 流程：GET /v/api/getToken -> POST /v/api/getJuzi & /v/api/search (name/token)
// 从返回 list[].answer 中提取夸克/百度链接与提取码
// 说明：上游域名可能变动/失效；本插件在失败时静默返回空，不影响其他源
const BASE = "https://m.kkkba.com";

function determineLinkType(url: string): string {
  const u = url.toLowerCase();
  if (u.includes("pan.quark.cn")) return "quark";
  if (u.includes("pan.baidu.com")) return "baidu";
  return "others";
}

function parseAnswer(answer: string, idx: number): SearchResult | null {
  if (!answer) return null;
  const links: SearchResult["links"] = [];
  const re =
    /https?:\/\/(?:pan\.quark\.cn|pan\.baidu\.com)\/[^\s"'<>，。；]+/gi;
  for (const m of answer.match(re) || []) {
    let url = m;
    const cm = /提取码[:：]?\s*([a-zA-Z0-9]{4})/.exec(answer);
    if (cm && !/[?&]pwd=/.test(url)) url += `?pwd=${cm[1]}`;
    if (links.some((l) => l.url === url)) continue;
    links.push({ type: determineLinkType(url), url, password: "" });
  }
  if (links.length === 0) return null;
  const title = answer
    .replace(/\s*[\(（]?(?:夸克|百度)?[\)）]?\s*/gu, "")
    .replace(re, "")
    .replace(/提取码[:：]?\s*[a-zA-Z0-9]{4}/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return {
    message_id: "",
    unique_id: `kkkba-${idx}`,
    channel: "",
    datetime: new Date().toISOString(),
    title: title || "资源",
    content: "",
    links,
  };
}

export class KkkbaPlugin extends BaseAsyncPlugin {
  constructor() {
    super("kkkba", 5);
  }

  override async search(
    keyword: string,
    ext?: Record<string, any>
  ): Promise<SearchResult[]> {
    const timeout = Math.max(
      3000,
      Number((ext as any)?.__plugin_timeout_ms) || 6000
    );
    // 上游已 301 到停放页时，getToken 拿不到 JSON，会抛错 -> 返回空
    let token = "";
    try {
      const r = await ofetch<any>(`${BASE}/v/api/getToken`, {
        headers: { "user-agent": "Mozilla/5.0" },
        timeout,
      });
      token = r?.token || "";
    } catch {
      return [];
    }
    if (!token) return [];

    const out: SearchResult[] = [];
    const body = { name: keyword, token };
    const endpoints = ["/v/api/getJuzi", "/v/api/search"];
    const responses = await Promise.allSettled(
      endpoints.map((ep) =>
        ofetch<any>(`${BASE}${ep}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "user-agent": "Mozilla/5.0",
          },
          body,
          timeout,
        })
      )
    );
    let idx = 0;
    for (const resp of responses) {
      if (resp.status !== "fulfilled") continue;
      const list = resp.value?.list;
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        const parsed = parseAnswer(String(item?.answer || ""), idx++);
        if (parsed) out.push(parsed);
      }
    }
    return out;
  }
}

registerGlobalPlugin(new KkkbaPlugin());
