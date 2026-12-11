/**
 * 本地抓取豆瓣榜单快照 -> data/douban-snapshot.json
 *
 * 为什么需要：线上服务器（阿里云）访问 movie.douban.com 会被反爬拦截（302/403），
 * 而豆瓣图床 img*.doubanio.com 正常。所以榜单数据在本机（可正常访问）抓好后随代码发布，
 * 线上实时抓取失败时用快照兜底，图仍走 /api/img 代理。
 *
 * 用法：node scripts/sync-douban.mjs
 */
import { load } from "cheerio";
import { writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "data", "douban-snapshot.json");

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getHtml(url, referer) {
  const res = await fetch(url, {
    headers: {
      "user-agent": UA,
      referer: referer || "https://movie.douban.com/",
      "accept-language": "zh-CN,zh;q=0.9",
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.text();
}

const num = (t) => {
  const m = (t || "").match(/\d+/);
  return m ? Number(m[0]) : 0;
};

/** 豆瓣 CDN 实际返回 webp */
const fixCover = (u) => {
  if (!u) return undefined;
  const abs = u.startsWith("//") ? "https:" + u : u;
  return abs.replace(/\.jpg$/i, ".webp");
};

function pickImg($, el) {
  const img = $(el).find("img").first();
  const raw =
    img.attr("data-src") || img.attr("data-original") || img.attr("src") || "";
  if (!raw) return undefined;
  if (/box_new|box_hot|\/pics\/box_|\/f\/vendors\//.test(raw)) return undefined;
  return fixCover(raw);
}

/* ---------- Top250：10 页 ---------- */
async function top250() {
  const all = [];
  for (let p = 0; p < 10; p++) {
    const url = p === 0 ? "https://movie.douban.com/top250" : `https://movie.douban.com/top250?start=${p * 25}`;
    const $ = load(await getHtml(url));
    $(".article ol.grid_view li").each((_, el) => {
      const dom = $(el);
      const href = dom.find(".pic a").attr("href") || "";
      const id = num(href);
      const title = dom.find(".info .title").first().text().trim();
      if (!title) return;
      const score = dom.find(".info .rating_num").text().trim() || "0.0";
      all.push({
        id: id || undefined,
        title: `【${score}】${title}`,
        cover: pickImg($, el),
        desc: dom.find(".info .inq").text().trim() || dom.find(".info .bd p").first().text().split("/")[0].trim(),
        url: href || `https://movie.douban.com/subject/${id}/`,
      });
    });
    console.log(`  top250 page ${p + 1}: 累计 ${all.length}`);
    await sleep(400);
  }
  return all;
}

/* ---------- 新片榜：chart 页 tr.item ---------- */
async function newMovies() {
  const $ = load(await getHtml("https://movie.douban.com/chart"));
  const items = [];
  $(".article tr.item").each((_, el) => {
    const dom = $(el);
    const href = dom.find("a").attr("href") || "";
    const id = num(href);
    const rawTitle = dom.find("a").attr("title") || dom.find(".pl2 a").text().trim();
    if (!rawTitle) return;
    const score = dom.find(".rating_nums").text().trim() || "0.0";
    items.push({
      id: id || undefined,
      title: `【${score}】${rawTitle}`,
      cover: pickImg($, el),
      desc: dom.find("p.pl").text().trim(),
      url: href || `https://movie.douban.com/subject/${id}/`,
    });
  });
  return items;
}

/* ---------- 口碑榜 / 北美票房：chart 页 h2 后的 ul（无图无评分，需按 id 补） ---------- */
async function blockByHeading(keyword) {
  const $ = load(await getHtml("https://movie.douban.com/chart"));
  const items = [];
  $("h2").each((_, h2) => {
    if (!$(h2).text().includes(keyword)) return;
    const list = $(h2).next("ul");
    if (!list.length) return;
    list.find("li").each((_, el) => {
      const dom = $(el);
      const rank = dom.find(".no").text().trim();
      const a = dom.find(".name a, .box_chart a").first();
      const href = a.attr("href") || "";
      const id = num(href);
      const rawTitle = a.text().trim();
      if (!rawTitle) return;

      // 北美票房：票房数字在 .box_chart_num；口碑榜：涨跌幅在 .up/.down
      const box = dom.find(".box_chart_num").text().trim();
      const up = dom.find(".up").text().trim();
      const down = dom.find(".down").text().trim();
      const desc = box
        ? `${box} 美元`
        : up
          ? `排名上升 ${up}`
          : down
            ? `排名下降 ${down}`
            : "";

      items.push({
        id: id || undefined,
        title: `#${rank} ${rawTitle}`,
        cover: pickImg($, el),
        desc,
        url: href || `https://movie.douban.com/subject/${id}/`,
      });
    });
  });
  return items;
}

/* ---------- 按标题查 suggest 接口补封面（详情页对无登录 IP 一律 302，不可用） ---------- */
async function fetchSuggestCover(title, expectId, retry = 2) {
  for (let attempt = 0; attempt <= retry; attempt++) {
    try {
      const res = await fetch(
        `https://movie.douban.com/j/subject_suggest?q=${encodeURIComponent(title)}`,
        {
          headers: {
            "user-agent": UA,
            referer: "https://movie.douban.com/chart",
            "accept-language": "zh-CN,zh;q=0.9",
          },
          redirect: "follow",
        }
      );
      if (res.status === 200) {
        const list = await res.json();
        if (!Array.isArray(list) || !list.length) return undefined;
        const hit = expectId
          ? list.find((x) => String(x.id) === String(expectId)) || list[0]
          : list[0];
        return fixCover(hit?.img);
      }
      // 302/403/429：退避后重试
      await sleep(4000 * (attempt + 1));
    } catch {
      await sleep(4000 * (attempt + 1));
    }
  }
  return undefined;
}

async function enrichCovers(items, label) {
  let done = 0;
  for (const it of items) {
    if (it.cover) continue;
    const clean = it.title.replace(/^#\d+\s*/, "").trim();
    const cover = await fetchSuggestCover(clean, it.id);
    if (cover) it.cover = cover;
    done++;
    await sleep(2500);
    if (done % 5 === 0) process.stdout.write(`  ${label} 补图 ${done}/${items.length}\n`);
  }
  return items;
}

/* ---------- 主流程 ---------- */
const ENRICH_ONLY = process.argv.includes("--enrich-only");

if (ENRICH_ONLY) {
  // 只补封面：读现有快照，把缺图的补上（避免重抓榜单再次触发风控）
  const { readFile } = await import("node:fs/promises");
  const prev = JSON.parse(await readFile(OUT, "utf-8"));
  for (const [key, items] of Object.entries(prev.categories || {})) {
    const missing = items.filter((i) => !i.cover).length;
    if (!missing) continue;
    process.stdout.write(`[enrich] ${key}: ${missing} 条缺图\n`);
    await enrichCovers(items, key);
    console.log(`[enrich] ${key}: 现有封面 ${items.filter((i) => i.cover).length}/${items.length}`);
  }
  prev.updated = new Date().toISOString();
  await writeFile(OUT, JSON.stringify(prev), "utf-8");
  console.log(`[enrich] 已写回 ${OUT}`);
  process.exit(0);
}

const tasks = [
  ["douban-top250", () => top250(), false],
  ["douban-movie", () => newMovies(), false],
  ["douban-weekly", () => blockByHeading("一周口碑榜"), true],
  ["douban-us-box", () => blockByHeading("北美票房榜"), true],
];

const categories = {};
for (const [key, fn, needEnrich] of tasks) {
  process.stdout.write(`[sync] ${key} ...\n`);
  try {
    let items = await fn();
    if (needEnrich && items.length) {
      items = await enrichCovers(items, key);
    }
    categories[key] = items;
    console.log(`[sync] ${key}: ${items.length} 条，有封面 ${items.filter((i) => i.cover).length}`);
  } catch (e) {
    console.warn(`[sync] ${key} 失败:`, e.message);
    categories[key] = [];
  }
  await sleep(600);
}

const payload = {
  updated: new Date().toISOString(),
  source: "movie.douban.com",
  categories,
};

await writeFile(OUT, JSON.stringify(payload), "utf-8");
const total = Object.values(categories).reduce((a, b) => a + b.length, 0);
console.log(`\n[sync] 写入 ${OUT}，共 ${total} 条`);
for (const k of Object.keys(categories)) console.log(`  ${k}: ${categories[k].length}`);
