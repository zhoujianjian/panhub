import { BaseAsyncPlugin, registerGlobalPlugin } from "./manager";
import type { SearchResult } from "../types/models";
import { ofetch } from "ofetch";
import { load } from "cheerio";

// 大盘搜（dapanso.com）：Astro 服务端渲染，HTML 内直接含标题与网盘链接
// 来源：Xwudao/lzpan_search 导航清单中实测可用的真实搜索源
const BASE = "https://dapanso.com";
const SEARCH = (kw: string) =>
  `${BASE}/search?keyword=${encodeURIComponent(kw)}&page=1&type=`;

function determineLinkType(url: string): string {
  const u = url.toLowerCase();
  if (u.includes("pan.quark.cn")) return "quark";
  if (u.includes("pan.baidu.com")) return "baidu";
  if (u.includes("alipan.com") || u.includes("aliyundrive.com")) return "aliyun";
  if (u.includes("pan.xunlei.com")) return "xunlei";
  if (u.includes("cloud.189.cn")) return "tianyi";
  if (u.includes("drive.uc.cn")) return "uc";
  if (u.includes("115.com") || u.includes("115cdn.com")) return "115";
  if (u.includes("caiyun.139.com") || u.includes("yun.139.com")) return "mobile";
  if (u.includes("123pan.com") || /123[^\/]*\.com/.test(u)) return "123";
  if (u.includes("mypikpak.com")) return "pikpak";
  if (u.includes("lanzou")) return "lanzou";
  if (u.includes("jianguoyun.com")) return "jianguoyun";
  return "others";
}

const PAN_RE =
  /https?:\/\/(?:pan\.quark\.cn|pan\.baidu\.com|(?:www\.)?alipan\.com|(?:www\.)?aliyundrive\.com|pan\.xunlei\.com|cloud\.189\.cn|drive\.uc\.cn|(?:115|115cdn)\.com|caiyun\.139\.com|yun\.139\.com|123pan\.com|mypikpak\.com)[^\s"'<>]+/gi;

export class DapansoPlugin extends BaseAsyncPlugin {
  constructor() {
    super("dapanso", 4);
  }

  override async search(
    keyword: string,
    ext?: Record<string, any>
  ): Promise<SearchResult[]> {
    const timeout = Math.max(
      3000,
      Number((ext as any)?.__plugin_timeout_ms) || 10000
    );
    const html = await ofetch<string>(SEARCH(keyword), {
      headers: { "user-agent": "Mozilla/5.0", referer: BASE + "/" },
      timeout,
    }).catch(() => "");
    if (!html) return [];

    const $ = load(html);
    const out: SearchResult[] = [];

    $(".item").each((i, el) => {
      const s = $(el);
      const title = s.find(".title").first().text().trim();
      const id = (s.attr("id") || `i${i}`).trim();
      const timeStr = s.find(".time").first().text().trim();
      const datetime = timeStr && !isNaN(Date.parse(timeStr))
        ? new Date(timeStr).toISOString()
        : new Date().toISOString();

      const links: SearchResult["links"] = [];
      s.find("a.label-wrap[href]").each((_, a) => {
        const raw = ($(a).attr("href") || "").trim();
        const found = raw.match(PAN_RE) || [];
        for (const url of found) {
          if (links.some((l) => l.url === url)) continue;
          let password = "";
          const pm = /[?&]pwd=([0-9a-zA-Z]+)/.exec(url);
          if (pm) password = pm[1];
          links.push({ type: determineLinkType(url), url, password });
        }
      });

      if (!title || links.length === 0) return;
      out.push({
        message_id: "",
        unique_id: `dapanso-${id}`,
        channel: "",
        datetime,
        title,
        content: "",
        links,
      });
    });

    return out;
  }
}

registerGlobalPlugin(new DapansoPlugin());
