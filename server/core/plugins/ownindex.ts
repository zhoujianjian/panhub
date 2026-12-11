import { BaseAsyncPlugin, registerGlobalPlugin } from "./manager";
import type { SearchResult } from "../types/models";
import { OWN_INDEX, type OwnIndexItem } from "./ownindex.data";

/**
 * 自有索引插件
 *
 * 把「你自己网盘里的文件清单」作为一路搜索源参与聚合。
 * 它不访问任何网盘接口，只对打包进来的静态索引做匹配，因此：
 *   - 没有风控、不会封号、不会被限流
 *   - 每条结果的链接都是你自己的，转存/拉新的归因落在你这儿
 *   - 缺点是非实时：网盘里新增文件后需要重新生成索引（pnpm build:own-index）
 *
 * 关闭方式：环境变量 PANHUB_OWN_INDEX=off
 */

const MIN_SCORE = 55;

/**
 * 运行时资源清单
 *
 * 打包进镜像的 OWN_INDEX 是「开箱可用」的兜底数据；管理员在 /admin/ 后台
 * 更新资源后，会写到 data/my-resources.json（容器内一般是 /app/data）。
 * 只要这个文件存在且能解析，就以它为准 —— 改完立刻能搜到，不用重新构建镜像。
 *
 * 可用环境变量 PANHUB_RESOURCES_FILE 指定路径。
 */
let runtimeCache: { key: string; items: OwnIndexItem[] } | null = null;

function normalizeRuntimeItem(raw: any): OwnIndexItem | null {
  const title = String(raw?.title || "").trim();
  const url = String(raw?.url || "").trim();
  if (!title || !/^https?:\/\//i.test(url)) return null;
  const tags = Array.isArray(raw?.tags)
    ? raw.tags.map((t: any) => String(t || "").trim()).filter(Boolean)
    : [];
  return {
    title,
    url,
    password: raw?.password ? String(raw.password) : "",
    platform: raw?.platform ? String(raw.platform) : inferPlatform(url),
    note: raw?.note ? String(raw.note) : "",
    size: raw?.size ? String(raw.size) : "",
    datetime: raw?.datetime ? String(raw.datetime) : "",
    tags,
  };
}

async function loadRuntimeItems(): Promise<OwnIndexItem[]> {
  try {
    const [fs, path] = await Promise.all([
      import("node:fs"),
      import("node:path"),
    ]);
    const file =
      process.env.PANHUB_RESOURCES_FILE ||
      path.join(process.cwd(), "data", "my-resources.json");
    const stat = fs.statSync(file);
    const key = `${file}:${stat.mtimeMs}:${stat.size}`;
    if (runtimeCache && runtimeCache.key === key) return runtimeCache.items;

    const parsed = JSON.parse(fs.readFileSync(file, "utf-8"));
    const arr = Array.isArray(parsed) ? parsed : parsed?.items;
    if (!Array.isArray(arr)) return [];

    const items = arr
      .map(normalizeRuntimeItem)
      .filter((x: OwnIndexItem | null): x is OwnIndexItem => !!x);
    runtimeCache = { key, items };
    return items;
  } catch {
    // 文件不存在 / 无文件系统（CF Workers）时回退到打包数据
    return [];
  }
}

/**
 * 对外暴露当前可用的资源池（运行时清单优先，打包数据兜底）
 * 供 SEO 站点地图 / 落地页复用，避免重复实现文件读取
 */
export async function loadOwnIndexPool(): Promise<OwnIndexItem[]> {
  const runtime = await loadRuntimeItems();
  return runtime.length > 0 ? runtime : OWN_INDEX;
}

function normalize(input: string): string {
  return String(input || "")
    .toLowerCase()
    .replace(/[\s\u3000_\-·，。、；：,.;:!?！？（）()【】[\]《》"'“”‘’/\\|]+/g, "");
}

function splitTokens(kw: string): string[] {
  return String(kw || "")
    .split(/[\s\u3000,，、;；]+/)
    .map(normalize)
    .filter((t) => t.length > 0);
}

/** 从链接推断网盘类型，避免作者手写 platform 出错 */
export function inferPlatform(url: string): string {
  const u = String(url || "").toLowerCase();
  if (u.includes("pan.quark.cn")) return "quark";
  if (u.includes("pan.baidu.com")) return "baidu";
  if (u.includes("alipan.com") || u.includes("aliyundrive.com")) return "aliyun";
  if (u.includes("drive.uc.cn")) return "uc";
  if (u.includes("cloud.189.cn")) return "tianyi";
  if (u.includes("115.com")) return "115";
  if (u.includes("xunlei.com")) return "xunlei";
  if (u.includes("123pan")) return "123";
  if (u.includes("caiyun.139.com")) return "mobile";
  return "others";
}

/**
 * 打分规则（0-140）：
 *   整串在标题中命中     120
 *   整串在标签中命中     80
 *   逐词命中：标题 100 / 标签 80 / 双字覆盖比例 * 50，取平均
 *   全部词都命中额外 +20（多词查询更精确，理应高于单词）
 * 阈值 55，低于阈值不返回，避免「命中一个字」把无关条目带进来。
 */
function gramCoverage(text: string, token: string): number {
  if (token.length < 2) return 0;
  let hit = 0;
  let grams = 0;
  for (let i = 0; i + 2 <= token.length; i++) {
    grams += 1;
    if (text.includes(token.slice(i, i + 2))) hit += 1;
  }
  return grams > 0 ? Math.round((hit / grams) * 50) : 0;
}

export function scoreItem(item: OwnIndexItem, keyword: string): number {
  const tokens = splitTokens(keyword);
  if (tokens.length === 0) return 0;

  const title = normalize(item.title);
  const tagText = (item.tags || []).map(normalize).join(" ");
  const full = `${title} ${tagText}`;
  const k = normalize(keyword);

  // 1) 多词连写命中（如「线性代数同济」）：单词查询不走这条，避免和逐词分支重复计分
  let score = 0;
  if (tokens.length > 1 && k.length >= 2) {
    if (title.includes(k)) score = 130;
    else if (full.includes(k)) score = 110;
  }

  // 2) 逐词打分，取平均后再按覆盖率加权
  let sum = 0;
  let allHit = 0;
  for (const t of tokens) {
    let s = 0;
    if (title.includes(t)) s = 100;
    else if (full.includes(t)) s = 80;
    else s = gramCoverage(full, t);
    if (s > 0) allHit += 1;
    sum += s;
  }
  const avg = Math.round(sum / tokens.length);
  const coverageBonus = tokens.length > 1 && allHit === tokens.length ? 20 : 0;
  score = Math.max(score, avg + coverageBonus);

  return score;
}

export class OwnIndexPlugin extends BaseAsyncPlugin {
  constructor() {
    // priority 0：自有结果排在最前，用户点开就能拿到自己的链接
    super("ownindex", 0);
  }

  override async search(keyword: string): Promise<SearchResult[]> {
    if (String(process.env.PANHUB_OWN_INDEX || "").toLowerCase() === "off") {
      return [];
    }
    const kw = String(keyword || "").trim();
    if (!kw) return [];

    const runtime = await loadRuntimeItems();
    const pool = runtime.length > 0 ? runtime : OWN_INDEX;
    if (pool.length === 0) return [];

    const scored = pool.map((item) => ({ item, score: scoreItem(item, kw) }))
      .filter((x) => x.score >= MIN_SCORE)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const ta = new Date(a.item.datetime || 0).getTime() || 0;
        const tb = new Date(b.item.datetime || 0).getTime() || 0;
        return tb - ta;
      })
      .slice(0, 30);

    return scored.map(({ item }, idx) => {
      const platform = item.platform || inferPlatform(item.url);
      const content = [item.note, item.size].filter(Boolean).join(" · ");
      return {
        message_id: "",
        unique_id: `ownindex-${idx}`,
        channel: "",
        datetime: item.datetime || new Date().toISOString(),
        title: item.title,
        content: content || "自有资源",
        links: [
          {
            type: platform,
            url: item.url,
            password: item.password || "",
          },
        ],
        tags: item.tags,
        source: "ownindex",
      } as SearchResult;
    });
  }
}

registerGlobalPlugin(new OwnIndexPlugin());
