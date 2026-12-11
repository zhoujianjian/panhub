/**
 * 落地页结果数探测
 *
 * 用途：批量查 /api/seo/landing 的真实结果数，用来决定某个词
 * 该不该进 sitemap（结果太少的页面等于低质页，会被搜索引擎扣分）。
 *
 * 用法：
 *   node scripts/probe-landing-counts.mjs            # 探测内置候选词
 *   node scripts/probe-landing-counts.mjs 电影 音乐   # 只探测指定词
 *
 * 输出：按结果数降序的表格 + 可直接粘贴的分类清单。
 */

const BASE = process.env.PROBE_BASE || "https://mctd.online";
const CONCURRENCY = Number(process.env.PROBE_CONCURRENCY || 6);
const MIN_TOTAL = Number(process.env.PROBE_MIN || 10);

/** 现有词（已在 sitemap 里，用于复核是否够格） */
const CURRENT = [
  "电影", "电视剧", "动漫", "纪录片", "综艺",
  "考研", "四六级", "雅思", "少儿英语", "幼儿启蒙", "高中数学",
  "Python教程", "AI绘画", "Excel教程", "PPT模板",
  "视频剪辑", "摄影教程", "设计素材", "WordPress建站", "小红书运营", "副业项目",
  "音乐", "无损音乐", "电子书", "有声书",
  "健身", "篮球", "系统镜像", "软件下载", "游戏资源",
];

/** 候选新词（只放真实搜索意图词，不做拼词堆砌，避开放破解类敏感词） */
const CANDIDATES = [
  // 影视
  "美剧", "韩剧", "日剧", "港剧", "泰剧", "国漫", "日漫", "动画电影", "4K电影", "经典电影",
  // 学习考试
  "公务员", "教师资格", "法考", "专升本", "自考", "托福", "GRE", "日语学习", "新概念英语", "初级会计",
  // 技能教程
  "PS教程", "PR教程", "AE教程", "C4D教程", "Blender教程", "UI设计", "平面设计", "Java教程", "前端开发", "数据分析",
  // 读物
  "小说", "网络小说", "名著", "漫画", "杂志",
  // 生活
  "瑜伽", "跑步", "菜谱", "烘焙", "宠物",
  // 工具软件
  "Office教程", "WPS教程", "AutoCAD教程", "Linux教程", "Git教程",
];

async function probeOne(kw) {
  const url = `${BASE}/api/seo/landing?kw=${encodeURIComponent(kw)}`;
  const t0 = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return { kw, total: -1, ms: Date.now() - t0, err: `HTTP ${res.status}` };
    const body = await res.json();
    const d = body?.data || {};
    return { kw, total: Number(d.total || 0), ms: Date.now() - t0, err: "" };
  } catch (e) {
    return { kw, total: -1, ms: Date.now() - t0, err: String(e.message || e) };
  }
}

async function runPool(list) {
  const out = [];
  let i = 0;
  const workers = Array.from({ length: Math.min(CONCURRENCY, list.length) }, async () => {
    while (i < list.length) {
      const kw = list[i++];
      const r = await probeOne(kw);
      out.push(r);
      const flag = r.total < 0 ? "ERR " : r.total >= MIN_TOTAL ? "OK  " : "LOW ";
      console.log(`${flag} ${String(r.total).padStart(4)}  ${kw}${r.err ? "  [" + r.err + "]" : ""}`);
    }
  });
  await Promise.all(workers);
  return out;
}

const cli = process.argv.slice(2);
const list = cli.length
  ? cli
  : [...new Set([...CURRENT, ...CANDIDATES])];

console.log(`探测 ${list.length} 个词，阈值 >= ${MIN_TOTAL} 条，目标 ${BASE}\n`);

const results = await runPool(list);
const ok = results.filter((r) => r.total >= MIN_TOTAL).sort((a, b) => b.total - a.total);
const low = results.filter((r) => r.total >= 0 && r.total < MIN_TOTAL).sort((a, b) => b.total - a.total);
const err = results.filter((r) => r.total < 0);

console.log(`\n=== 达标（>= ${MIN_TOTAL} 条）${ok.length} 个 ===`);
console.log(ok.map((r) => `${r.kw}(${r.total})`).join("  "));

console.log(`\n=== 不合格（< ${MIN_TOTAL} 条）${low.length} 个 —— 应从 sitemap 排除 ===`);
console.log(low.map((r) => `${r.kw}(${r.total})`).join("  "));

if (err.length) {
  console.log(`\n=== 请求失败 ${err.length} 个 ===`);
  console.log(err.map((r) => `${r.kw}[${r.err}]`).join("  "));
}

const currentSet = new Set(CURRENT);
const add = ok.filter((r) => !currentSet.has(r.kw)).map((r) => r.kw);
const drop = low.filter((r) => currentSet.has(r.kw)).map((r) => r.kw);
console.log(`\n【建议】新增进关键词池：${add.length ? add.join(" ") : "无"}`);
console.log(`【建议】从 sitemap 排除：${drop.length ? drop.join(" ") : "无"}`);
