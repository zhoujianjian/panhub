#!/usr/bin/env node
/**
 * 「能不能直接读我网盘上的资源？」——半自动同步工具。
 *
 * 能做到的：对清单里已有的**分享链接**调用夸克公开 sharepage/token 接口，
 *           读回真实标题、分享者、是否失效、到期时间，并把失效链接标出来。
 * 做不到的：列出你网盘账号里尚未分享的文件、自动生成新的分享链接。
 *           那需要登录 Cookie + 非官方 clouddrive 接口，有风控/封号风险，这里不做。
 *
 * 用法：
 *   node scripts/sync-my-resources.mjs                # 只体检，输出 CSV，不改清单
 *   node scripts/sync-my-resources.mjs --limit 10     # 只体检前 10 条（试跑）
 *   node scripts/sync-my-resources.mjs --write-back   # 用接口返回的真实标题回填清单
 *
 * 写完清单后需重新生成索引：node scripts/build-my-resources.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TXT = path.join(ROOT, "data/my-resources.txt");
const CSV = path.join(ROOT, "data/my-resources.checked.csv");

const args = process.argv.slice(2);
const writeBack = args.includes("--write-back");
const limitArg = args.indexOf("--limit");
const limit = limitArg >= 0 ? Number(args[limitArg + 1]) || 0 : 0;
const CONCURRENCY = 3;
const TIMEOUT_MS = 12000;

function parseList() {
  return fs
    .readFileSync(TXT, "utf8")
    .split(/\r?\n/)
    .map((line) => {
      const m = line.match(/(https?:\/\/[^\s\t]+)/);
      if (!m) return null;
      const url = m[1].trim();
      const title = line.slice(0, line.indexOf(url)).split(/\t+/)[0].trim();
      return { title, url };
    })
    .filter(Boolean);
}

async function postJson(url, body, timeout = TIMEOUT_MS) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Origin: "https://pan.quark.cn",
        Referer: "https://pan.quark.cn/",
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
      },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    const text = await res.text();
    try {
      return { status: res.status, json: JSON.parse(text) };
    } catch {
      return { status: res.status, json: null, raw: text.slice(0, 120) };
    }
  } catch (e) {
    return { status: 0, json: null, error: e?.name === "AbortError" ? "超时" : String(e?.message || e) };
  } finally {
    clearTimeout(timer);
  }
}

async function checkQuark(url) {
  const code = (url.match(/pan\.quark\.cn\/s\/([0-9a-zA-Z]+)/) || [])[1] || "";
  if (!code) return { status: "不支持", realTitle: "", owner: "", expire: "", note: "非夸克链接" };
  const r = await postJson(
    "https://drive-pc.quark.cn/1/clouddrive/share/sharepage/token?pr=ucpro&fr=pc&uc_param_str=",
    { pwd_id: code, passcode: "" }
  );
  if (r.error) return { status: "未知", realTitle: "", owner: "", expire: "", note: r.error };
  if (r.status === 429) return { status: "未知", realTitle: "", owner: "", expire: "", note: "被限流(429)" };
  const d = r.json;
  if (!d) return { status: "未知", realTitle: "", owner: "", expire: "", note: `非 JSON HTTP ${r.status}` };
  if (d.code === 0) {
    const data = d.data || {};
    const exp = Number(data.expired_at);
    const expired = Number.isFinite(exp) && exp > 0 && exp < Date.now();
    return {
      status: expired ? "已过期" : "有效",
      realTitle: String(data.title || ""),
      owner: String(data.author?.nick_name || ""),
      expire: exp > 0 ? new Date(exp).toISOString().slice(0, 10) : "长期",
      note: expired ? "已过期" : "",
    };
  }
  if (d.code === 41006 || d.code === 41004) {
    return { status: "已失效", realTitle: "", owner: "", expire: "", note: d.message || `code ${d.code}` };
  }
  if (d.code === 41010 || d.code === 41008) {
    return { status: "需提取码", realTitle: "", owner: "", expire: "", note: d.message || `code ${d.code}` };
  }
  return { status: "未知", realTitle: "", owner: "", expire: "", note: `${d.message || ""} (code ${d.code})` };
}

function csvCell(v) {
  return `"${String(v ?? "").replace(/"/g, '""')}"`;
}

async function main() {
  if (!fs.existsSync(TXT)) {
    console.error("缺少清单：", TXT);
    process.exit(1);
  }
  let list = parseList();
  if (limit > 0) list = list.slice(0, limit);
  console.log(`体检 ${list.length} 条（并发 ${CONCURRENCY}）…`);

  const results = new Array(list.length);
  let cursor = 0;
  async function worker() {
    while (cursor < list.length) {
      const i = cursor++;
      results[i] = await checkQuark(list[i].url);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, worker));

  const rows = list.map((item, i) => ({ ...item, ...results[i] }));
  const summary = {};
  for (const r of rows) summary[r.status] = (summary[r.status] || 0) + 1;
  console.log("结果汇总：", JSON.stringify(summary));

  const csv = [
    ["标题", "链接", "状态", "接口真实标题", "分享者", "到期", "备注"].map(csvCell).join(","),
    ...rows.map((r) =>
      [r.title, r.url, r.status, r.realTitle, r.owner, r.expire, r.note].map(csvCell).join(",")
    ),
  ].join("\n") + "\n";
  fs.writeFileSync(CSV, csv, "utf8");
  console.log("已写出 ", CSV);

  if (writeBack) {
    let changed = 0;
    const next = list.map((item, i) => {
      const r = results[i];
      if (r.status === "有效" && r.realTitle && r.realTitle !== item.title) {
        changed++;
        return `${r.realTitle}\t${item.url}`;
      }
      return `${item.title}\t${item.url}`;
    });
    // 仅当全量体检时才回写整份清单，避免 --limit 试跑截断数据
    if (limit === 0) {
      fs.writeFileSync(TXT, next.join("\n") + "\n", "utf8");
      console.log(`已回填 ${changed} 条真实标题到 ${TXT}`);
      console.log("请重新生成索引： node scripts/build-my-resources.mjs");
    } else {
      console.log("试跑模式未回写；去掉 --limit 后再加 --write-back 才会写清单");
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
