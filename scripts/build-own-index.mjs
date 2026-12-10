#!/usr/bin/env node
/**
 * 把 data/own-index.json 编译成 server/core/plugins/ownindex.data.ts
 *
 * 用法：
 *   pnpm build:own-index
 *   node scripts/build-own-index.mjs [--input data/own-index.json] [--check]
 *
 * --check 只做校验和统计，不写文件（可用于 CI）。
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);

function argOf(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const INPUT = path.resolve(ROOT, argOf("--input", "data/own-index.json"));
const OUTPUT = path.resolve(ROOT, "server/core/plugins/ownindex.data.ts");
const CHECK_ONLY = args.includes("--check");

const PLATFORM_HINTS = [
  ["pan.quark.cn", "quark"],
  ["pan.baidu.com", "baidu"],
  ["alipan.com", "aliyun"],
  ["aliyundrive.com", "aliyun"],
  ["drive.uc.cn", "uc"],
  ["cloud.189.cn", "tianyi"],
  ["115.com", "115"],
  ["xunlei.com", "xunlei"],
  ["123pan", "123"],
  ["caiyun.139.com", "mobile"],
];

function inferPlatform(url) {
  const u = String(url || "").toLowerCase();
  for (const [needle, type] of PLATFORM_HINTS) {
    if (u.includes(needle)) return type;
  }
  return "others";
}

function fail(msg) {
  console.error(`\n✗ ${msg}\n`);
  process.exit(1);
}

if (!fs.existsSync(INPUT)) {
  console.error(`\n找不到 ${path.relative(ROOT, INPUT)}`);
  console.error(`
先创建清单文件。支持 JSON 或 CSV，用 Excel 维护就存成 CSV（首行表头 title,url,password,size,tags,note）。

JSON 格式：

[
  {
    "title": "线性代数 同济第六版 教材+课后习题答案",
    "url": "https://pan.quark.cn/s/xxxxxxxxxxxx",
    "password": "8k2d",
    "size": "128MB",
    "datetime": "2026-12-01T10:00:00.000Z",
    "tags": ["线代", "同济", "教材", "习题答案"],
    "note": "PDF + 习题册手写详解"
  }
]

只填 title 和 url 也能跑，其余字段可选。

CSV 格式（首行必须是表头）：
title,url,password,size,tags,note
线性代数 同济第六版,https://pan.quark.cn/s/xxx,,128MB,线代|同济|教材,PDF+详解

用 CSV 时把 --input 指向那个文件：node scripts/build-own-index.mjs --input data/own-index.csv
`);
  process.exit(1);
}

/** 极简 CSV 解析：支持双引号包裹、字段内逗号、CRLF */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  row.push(cell);
  rows.push(row);
  return rows.filter((r) => r.some((c) => String(c).trim() !== ""));
}

function fromCsv(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => String(h || "").trim().toLowerCase());
  const idx = (name, alt) => {
    const i = head.indexOf(name);
    return i >= 0 ? i : alt ? head.indexOf(alt) : -1;
  };
  const iTitle = idx("title", "标题");
  const iUrl = idx("url", "链接");
  if (iTitle < 0 || iUrl < 0) {
    fail(`CSV 表头必须包含 title 和 url 两列，当前是：${head.join(", ")}`);
  }
  const iPassword = idx("password", "提取码");
  const iSize = idx("size", "体积");
  const iTags = idx("tags", "标签");
  const iNote = idx("note", "说明");
  const iPlatform = idx("platform", "网盘");
  const iDatetime = idx("datetime", "时间");

  return rows.slice(1).map((r) => ({
    title: r[iTitle],
    url: r[iUrl],
    password: iPassword >= 0 ? r[iPassword] : "",
    size: iSize >= 0 ? r[iSize] : "",
    note: iNote >= 0 ? r[iNote] : "",
    platform: iPlatform >= 0 ? r[iPlatform] : "",
    datetime: iDatetime >= 0 ? r[iDatetime] : "",
    tags:
      iTags >= 0 && r[iTags]
        ? String(r[iTags])
            .split(/[|、;；\s]+/)
            .filter(Boolean)
        : [],
  }));
}

let raw;
const text = fs.readFileSync(INPUT, "utf8").replace(/^\uFEFF/, "");
const isCsv = /\.csv$/i.test(INPUT);
try {
  raw = isCsv ? fromCsv(text) : JSON.parse(text);
} catch (e) {
  fail(`${isCsv ? "CSV" : "JSON"} 解析失败：${e.message}`);
}

if (!Array.isArray(raw)) fail("顶层必须是数组，不允许是对象或单个条目");

const seen = new Set();
const valid = [];
const problems = [];

raw.forEach((item, i) => {
  const at = `第 ${i + 1} 条`;
  if (!item || typeof item !== "object") {
    problems.push(`${at}：不是对象，已跳过`);
    return;
  }
  const title = String(item.title || "").trim();
  const url = String(item.url || "").trim();
  if (!title) {
    problems.push(`${at}：缺少 title，已跳过`);
    return;
  }
  if (!/^https?:\/\//i.test(url)) {
    problems.push(`${at}「${title}」：url 不是 http(s) 链接，已跳过`);
    return;
  }
  if (seen.has(url)) {
    problems.push(`${at}「${title}」：链接重复，已去重`);
    return;
  }
  seen.add(url);

  const tags = Array.isArray(item.tags)
    ? item.tags.map((t) => String(t || "").trim()).filter(Boolean)
    : [];

  valid.push({
    title,
    url,
    password: String(item.password || "").trim(),
    platform: String(item.platform || "").trim() || inferPlatform(url),
    note: String(item.note || "").trim(),
    size: String(item.size || "").trim(),
    datetime: String(item.datetime || "").trim() || new Date().toISOString(),
    tags,
  });
});

const byPlatform = valid.reduce((acc, x) => {
  acc[x.platform] = (acc[x.platform] || 0) + 1;
  return acc;
}, {});

console.log(`\n读入 ${raw.length} 条 → 有效 ${valid.length} 条`);
if (valid.length) {
  console.log("网盘分布：" + Object.entries(byPlatform).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(" · "));
}
if (problems.length) {
  console.log(`\n跳过了 ${problems.length} 条：`);
  for (const p of problems.slice(0, 12)) console.log("  - " + p);
  if (problems.length > 12) console.log(`  …还有 ${problems.length - 12} 条`);
}

const noPassword = valid.filter((x) => !x.password && x.platform === "baidu").length;
if (noPassword > 0) {
  console.log(`\n提示：有 ${noPassword} 条百度链接没填提取码，用户点开会被要求输入。`);
}

if (valid.length === 0) {
  fail("没有一条有效数据，未生成索引");
}

if (CHECK_ONLY) {
  console.log("\n--check 模式，未写入文件。\n");
  process.exit(0);
}

const header = `/**
 * 自有索引数据（由 scripts/build-own-index.mjs 生成，请勿手改）
 *
 * 数据来源：data/own-index.json —— 你自己网盘里文件的清单
 * 生成命令：pnpm build:own-index
 * 生成时间：${new Date().toISOString()}
 * 条目数量：${valid.length}
 *
 * 为什么用 TS 模块而不是运行时读 JSON：
 * 本项目默认部署 preset 是 cloudflare-module（Workers），没有文件系统。
 * 打包成模块后，Node / Docker / Vercel / CF Workers 四种部署都能直接跑。
 */

export interface OwnIndexItem {
  /** 展示标题（建议保留版本、年份等可检索信息） */
  title: string;
  /** 你自己的分享链接，必须是可转存的 /s/ 形式 */
  url: string;
  /** 提取码，没有就留空 */
  password?: string;
  /** 网盘类型：quark / baidu / aliyun / uc / 115 / xunlei 等 */
  platform?: string;
  /** 补充说明，会显示在结果副标题 */
  note?: string;
  /** 体积，如 128MB */
  size?: string;
  /** 收录时间，ISO 字符串 */
  datetime?: string;
  /** 检索用的别名/标签，例如 ["线代", "同济", "教材"] */
  tags?: string[];
}

export const OWN_INDEX: OwnIndexItem[] = `;

const body = JSON.stringify(valid, null, 2);
fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
fs.writeFileSync(OUTPUT, `${header}${body};\n`, "utf8");

const kb = (fs.statSync(OUTPUT).size / 1024).toFixed(1);
console.log(`\n✓ 已写入 ${path.relative(ROOT, OUTPUT)}（${valid.length} 条，${kb} KB）`);
console.log("  重新启动 dev server 或重新构建后生效。\n");
