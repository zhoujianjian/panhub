import { promises as fsp } from "node:fs";
import { join } from "node:path";
import { loadOwnIndexPool, scoreItem } from "../core/plugins/ownindex";

/**
 * SEO 关键词池
 *
 * 两个来源：
 *   1. 精选主题词（人工维护，都是网盘搜索的真实意图词）
 *   2. 站内热搜词（真实用户搜过的词，需求已验证）
 *
 * 站点地图和首页的「热门搜索」链接都由这里产出，保证：
 *   - 只给出有搜索意图的词，不做拼词堆砌
 *   - 落地页 /s/{kw} 有真实内容可看，不是空页面
 */
export const CURATED_SEO_KEYWORDS: string[] = [
  // 影视
  "电影",
  "电视剧",
  "动漫",
  "纪录片",
  "综艺",
  "美剧",
  "韩剧",
  "港剧",
  "泰剧",
  "国漫",
  "日漫",
  "经典电影",
  // 学习与考试
  "考研",
  "四六级",
  "雅思",
  "托福",
  "GRE",
  "公务员",
  "教师资格",
  "初级会计",
  "专升本",
  "少儿英语",
  "幼儿启蒙",
  "新概念英语",
  "高中数学",
  // 技能与教程
  "Python教程",
  "Java教程",
  "AI绘画",
  "Excel教程",
  "PPT模板",
  "PS教程",
  "PR教程",
  "AE教程",
  "C4D教程",
  "Blender教程",
  "UI设计",
  "平面设计",
  "数据分析",
  "Office教程",
  "WPS教程",
  "Linux教程",
  "Git教程",
  // 职场与创作
  "视频剪辑",
  "摄影教程",
  "设计素材",
  "WordPress建站",
  "小红书运营",
  "副业项目",
  // 影音与读物
  "音乐",
  "无损音乐",
  "电子书",
  "有声书",
  // 生活
  "健身",
  "瑜伽",
  "跑步",
  "篮球",
  "菜谱",
  "烘焙",
  "宠物",
  // 工具
  "系统镜像",
  "软件下载",
  "游戏资源",
];

export interface SeoKeyword {
  /** 关键词 */
  kw: string;
  /** 自有资源命中条数（0 表示只能靠实时搜索） */
  count: number;
  /** 是否来自站内热搜（真实需求） */
  hot: boolean;
}

let cache: { at: number; data: SeoKeyword[] } | null = null;
const CACHE_TTL = 10 * 60 * 1000;

async function readHotTerms(limit = 30): Promise<string[]> {
  const file =
    process.env.PANHUB_HOT_FILE ||
    join(process.cwd(), "data", "hot-searches.json");
  try {
    const raw = await fsp.readFile(file, "utf-8");
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : parsed?.items;
    if (!Array.isArray(arr)) return [];
    return arr
      // 只收被搜过 3 次以上的词：单次搜索（含爬虫/误输入）不足以成为一个公开关键词
      .filter((x: any) => Number(x?.score || 0) >= 3)
      .map((x: any) => String(x?.term || "").trim())
      .filter(
        (t: string) =>
          t.length >= 2 && t.length <= 12 && !/^\d+$/.test(t)
      )
      .slice(0, limit);
  } catch {
    return [];
  }
}

/** 关键词与资源池的相关度（复用自有索引的打分规则，阈值略高避免噪音） */
function countInPool(pool: Awaited<ReturnType<typeof loadOwnIndexPool>>, kw: string) {
  let n = 0;
  for (const item of pool) {
    if (scoreItem(item, kw) >= 60) n += 1;
  }
  return n;
}

export async function getSeoKeywords(): Promise<SeoKeyword[]> {
  if (cache && Date.now() - cache.at < CACHE_TTL) return cache.data;

  const [pool, hot] = await Promise.all([
    loadOwnIndexPool().catch(() => []),
    readHotTerms(),
  ]);

  const seen = new Set<string>();
  const list: SeoKeyword[] = [];

  // 热搜优先（需求已验证），其次是精选主题词
  for (const kw of [...hot, ...CURATED_SEO_KEYWORDS]) {
    const key = kw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ kw, count: countInPool(pool as any, kw), hot: hot.includes(kw) });
  }

  // 有自有资源的排前面（这些词的落地页内容最实），其余保持原顺序
  const ranked = list
    .map((item, i) => ({ item, i }))
    .sort((a, b) => {
      if (b.item.count !== a.item.count) return b.item.count - a.item.count;
      return a.i - b.i;
    })
    .map((x) => x.item);

  cache = { at: Date.now(), data: ranked };
  return ranked;
}

/** 页面上展示的链接用：去掉 0 命中的长尾，最多 24 个 */
export async function getSeoLinks(limit = 24): Promise<SeoKeyword[]> {
  const all = await getSeoKeywords();
  const withContent = all.filter((k) => k.count > 0);
  const rest = all.filter((k) => k.count === 0);
  return [...withContent, ...rest].slice(0, limit);
}
