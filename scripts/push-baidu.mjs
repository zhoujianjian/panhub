#!/usr/bin/env node
/**
 * 百度普通收录 · 主动推送
 *
 * 用法：
 *   node scripts/push-baidu.mjs --dry-run     # 只打印计划，不真推（先跑这个）
 *   node scripts/push-baidu.mjs               # 推送未推送过的 URL（自动按配额截断）
 *   node scripts/push-baidu.mjs --all         # 忽略推送记录，重新按 sitemap 顺序推
 *
 * token 读取顺序：命令行 --token=xxx > 环境变量 BAIDU_TOKEN > .env.baidu 文件
 * 每天的配额由百度返回的 remain 决定（新站通常 10 条/天），脚本不会超发。
 */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const SITE = "https://mctd.online";
const SITEMAP = `${SITE}/sitemap.xml`;
const PUSH_API = "http://data.zz.baidu.com/urls";
const RECORD_PATH = resolve(process.cwd(), "data/baidu-pushed.json");

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const PUSH_ALL = args.includes("--all");
const cliToken = args.find((a) => a.startsWith("--token="))?.split("=")[1];

/** 落地页优先级：搜索量大的排在前面，配额有限时先推这些 */
const PRIORITY = [
  "电影", "电视剧", "动漫", "综艺", "纪录片",
  "音乐", "无损音乐", "电子书", "有声书",
  "考研", "四六级", "雅思", "少儿英语", "幼儿启蒙", "高中数学",
  "Python教程", "Excel教程", "PPT模板",
  "AI绘画", "视频剪辑", "设计素材", "摄影教程",
  "软件下载", "系统镜像", "游戏资源",
  "篮球", "健身",
  "WordPress建站", "小红书运营", "副业项目",
];

function loadToken() {
  if (cliToken) return cliToken;
  if (process.env.BAIDU_TOKEN) return process.env.BAIDU_TOKEN;
  const envPath = resolve(process.cwd(), ".env.baidu");
  if (existsSync(envPath)) {
    const m = readFileSync(envPath, "utf8").match(/BAIDU_TOKEN\s*=\s*(\S+)/);
    if (m) return m[1].trim();
  }
  return "";
}

async function fetchSitemapUrls() {
  const res = await fetch(SITEMAP, {
    headers: { "user-agent": "Mozilla/5.0 (compatible; 5i-share-push/1.0)" },
  });
  if (!res.ok) throw new Error(`拉取 sitemap 失败: ${res.status}`);
  const xml = await res.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
}

function rank(url) {
  if (url === `${SITE}/`) return -1;
  const decoded = decodeURIComponent(url);
  const idx = PRIORITY.findIndex((k) => decoded.endsWith(`/s/${k}`));
  return idx === -1 ? 999 : idx;
}

function loadRecord() {
  if (!existsSync(RECORD_PATH)) return { pushed: {} };
  try {
    const raw = JSON.parse(readFileSync(RECORD_PATH, "utf8"));
    return { pushed: raw.pushed || {} };
  } catch {
    return { pushed: {} };
  }
}

function saveRecord(record) {
  writeFileSync(RECORD_PATH, JSON.stringify(record, null, 2), "utf8");
}

async function main() {
  const token = loadToken();
  if (!token) {
    console.error("缺少 token。用 --token=xxx，或写 .env.baidu（BAIDU_TOKEN=xxx）");
    process.exit(1);
  }

  const all = await fetchSitemapUrls();
  const record = loadRecord();

  let targets = PUSH_ALL
    ? all
    : all.filter((u) => !record.pushed[u]);
  targets.sort((a, b) => rank(a) - rank(b));

  console.log(`sitemap 共 ${all.length} 条，待推送 ${targets.length} 条`);
  if (!targets.length) {
    console.log("全部推送过了，无需操作。");
    return;
  }

  // 单次最多 10 条，保守起见一次只推 10 条，剩余留给明天
  const batch = targets.slice(0, 10);
  console.log(`本次推送 ${batch.length} 条：`);
  for (const u of batch) console.log("  " + decodeURIComponent(u));

  if (DRY_RUN) {
    console.log("\n[dry-run] 未实际发送。");
    return;
  }

  const res = await fetch(
    `${PUSH_API}?site=${encodeURIComponent(SITE)}&token=${encodeURIComponent(token)}`,
    {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: batch.join("\n"),
    }
  );

  const text = await res.text();
  console.log("\n接口返回:", text);

  let data = {};
  try {
    data = JSON.parse(text);
  } catch {}

  if (data.error) {
    console.error(`推送失败，错误码 ${data.error}: ${data.message || ""}`);
    process.exit(2);
  }

  const ok = data.success || 0;
  console.log(`成功 ${ok} 条，今日剩余配额 ${data.remain ?? "未知"}`);

  const now = new Date().toISOString();
  for (const u of batch.slice(0, ok)) record.pushed[u] = now;
  saveRecord(record);
  console.log(`推送记录已更新：${Object.keys(record.pushed).length}/${all.length} 条已推`);
}

main().catch((e) => {
  console.error("执行失败:", e.message);
  process.exit(1);
});
