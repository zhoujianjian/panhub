#!/usr/bin/env node
/**
 * 网盘分享链接批量体检
 *
 * 用途：把一批网盘分享链接（夸克 / UC / 百度 / 阿里云盘）批量跑一遍，
 *      判断是否有效、抓出标题与分享者、输出可对账的 CSV 台账。
 *
 * 用法：
 *   node scripts/check-share-links.mjs links.txt
 *   node scripts/check-share-links.mjs links.txt --out 台账.csv --concurrency 3
 *   node scripts/check-share-links.mjs links.csv --json        # 输出 JSON 便于程序消费
 *
 * 输入：纯文本或 CSV，每行/每处只要出现链接即可，其他文字会被忽略。
 * 输出：默认在当前目录生成 share-link-report-<时间戳>.csv（UTF-8 BOM，Excel 直接开）。
 *
 * 无第三方依赖，Node 18+ 的全局 fetch 即可运行。
 */

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const STATUS = {
  OK: "有效",
  LOCKED: "有效(需提取码)",
  DEAD: "失效",
  UNKNOWN: "未判定",
};

// ---------- 参数解析 ----------
function parseArgs(argv) {
  const opts = { input: null, out: null, json: false, concurrency: 3, timeout: 15000 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") opts.out = argv[++i];
    else if (a === "--json") opts.json = true;
    else if (a === "--concurrency") opts.concurrency = Math.max(1, Number(argv[++i]) || 3);
    else if (a === "--timeout") opts.timeout = Number(argv[++i]) || 15000;
    else if (!a.startsWith("--")) opts.input = a;
  }
  return opts;
}

// ---------- 链接识别 ----------
const PATTERNS = [
  { pan: "夸克", re: /https?:\/\/pan\.quark\.cn\/s\/([0-9a-zA-Z]{8,})/g, codeIndex: 1 },
  { pan: "UC", re: /https?:\/\/(?:drive|fast\.uc)\.(?:uc\.cn|cn)\/s\/([0-9a-zA-Z]{8,})/g, codeIndex: 1 },
  { pan: "百度", re: /https?:\/\/pan\.baidu\.com\/s\/(1[0-9a-zA-Z_-]{8,})/g, codeIndex: 1 },
  { pan: "阿里", re: /https?:\/\/(?:www\.)?(?:aliyundrive|alipan)\.com\/s\/([0-9a-zA-Z]{8,})/g, codeIndex: 1 },
];

function extractLinks(text) {
  const found = new Map();
  for (const { pan, re } of PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      const code = m[1];
      const key = `${pan}:${code}`;
      if (found.has(key)) continue;
      // 提取码：优先取链接同行的 pwd=，其次取同行出现的 4 位提取码
      const lineEnd = text.indexOf("\n", m.index);
      const line = text.slice(m.index, lineEnd === -1 ? text.length : lineEnd);
      const pwdMatch =
        line.match(/[?&]pwd=([0-9a-zA-Z]{4})/) ||
        line.match(/(?:提取码|密码|pwd|code)\s*[:：=]?\s*([0-9a-zA-Z]{4})/i);
      found.set(key, {
        pan,
        code,
        url: m[0],
        pwd: pwdMatch ? pwdMatch[1] : "",
      });
    }
  }
  return [...found.values()];
}

// ---------- 各网盘探测 ----------
async function postJson(url, body, extraHeaders = {}, timeout = 15000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": UA,
        Accept: "application/json, text/plain, */*",
        ...extraHeaders,
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
      redirect: "follow",
    });
    const text = await res.text();
    try {
      return { ok: true, status: res.status, json: JSON.parse(text) };
    } catch {
      return { ok: true, status: res.status, text };
    }
  } catch (err) {
    return { ok: false, error: err?.name === "AbortError" ? "超时" : String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

async function getJson(url, timeout = 15000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json, text/plain, */*" },
      signal: ctrl.signal,
      redirect: "follow",
    });
    const text = await res.text();
    try {
      return { ok: true, status: res.status, json: JSON.parse(text) };
    } catch {
      return { ok: true, status: res.status, text };
    }
  } catch (err) {
    return { ok: false, error: err?.name === "AbortError" ? "超时" : String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

/** 夸克 / UC 共用同一套 clouddrive 接口（不同 host 前缀） */
async function checkQuarkLike(link, timeout) {
  const isUC = link.pan === "UC";
  const host = isUC ? "https://pc-api.uc.cn" : "https://drive-pc.quark.cn";
  const query = isUC ? "pr=UCBrowser&fr=pc" : "pr=ucpro&fr=pc&uc_param_str=";
  const r = await postJson(
    `${host}/1/clouddrive/share/sharepage/token?${query}`,
    { pwd_id: link.code, passcode: link.pwd || "" },
    { Origin: isUC ? "https://drive.uc.cn" : "https://pan.quark.cn", Referer: isUC ? "https://drive.uc.cn/" : "https://pan.quark.cn/" },
    timeout
  );

  if (!r.ok) return { status: STATUS.UNKNOWN, note: r.error };
  if (r.status === 429) return { status: STATUS.UNKNOWN, note: "被限流(429)，降低并发" };

  const d = r.json;
  if (!d) return { status: STATUS.UNKNOWN, note: `非 JSON 响应 HTTP ${r.status}` };

  const code = d.code;
  if (code === 0) {
    const data = d.data || {};
    const exp = Number(data.expired_at);
    const expired = Number.isFinite(exp) && exp > 0 && exp < Date.now();
    return {
      status: expired ? STATUS.DEAD : STATUS.OK,
      title: data.title || "",
      owner: data.author?.nick_name || "",
      expireAt: exp > 0 ? new Date(exp).toISOString().slice(0, 10) : "长期",
      note: expired ? "已过期" : "",
    };
  }
  // 41006 分享不存在；41004 分享已取消；41010 提取码错误/需要提取码
  if (code === 41006 || code === 41004) {
    return { status: STATUS.DEAD, note: d.message || `code ${code}` };
  }
  if (code === 41010 || code === 41008) {
    return { status: STATUS.LOCKED, note: "需要正确提取码" };
  }
  return { status: STATUS.UNKNOWN, note: `${d.message || "未知"} (code ${code})` };
}

/** 百度：errno 0=公开有效；-9=有效但需提取码；140=链接不存在 */
async function checkBaidu(link, timeout) {
  const url =
    `https://pan.baidu.com/api/shorturlinfo?shorturl=${encodeURIComponent(link.code)}` +
    (link.pwd ? `&pwd=${encodeURIComponent(link.pwd)}` : "");
  const r = await getJson(url, timeout);
  if (!r.ok) return { status: STATUS.UNKNOWN, note: r.error };
  const d = r.json;
  if (!d) return { status: STATUS.UNKNOWN, note: `非 JSON 响应 HTTP ${r.status}` };

  if (d.errno === 0) {
    return {
      status: STATUS.OK,
      title: d.title || d.server_filename || "",
      owner: d.uk ? `uk:${d.uk}` : "",
      expireAt: "",
      note: "",
    };
  }
  if (d.errno === -9) {
    return { status: STATUS.LOCKED, owner: d.uk ? `uk:${d.uk}` : "", note: "有提取码，需人工带码确认" };
  }
  if (d.errno === 140) return { status: STATUS.DEAD, note: "链接出错/不存在" };
  return { status: STATUS.UNKNOWN, note: `errno ${d.errno} ${d.show_msg || ""}`.trim() };
}

/** 阿里云盘：get_share_by_anonymous，失效返回 ShareLink.Cancelled */
async function checkAli(link, timeout) {
  const r = await postJson(
    "https://api.aliyundrive.com/adrive/v3/share_link/get_share_by_anonymous",
    { share_id: link.code },
    {
      Origin: "https://www.alipan.com",
      Referer: "https://www.alipan.com/",
      "x-canary": "client=web,app=share,version=v2.3.1",
    },
    timeout
  );
  if (!r.ok) return { status: STATUS.UNKNOWN, note: r.error };
  const d = r.json;
  if (!d) return { status: STATUS.UNKNOWN, note: `非 JSON 响应 HTTP ${r.status}` };

  if (d.share_name || d.share_title) {
    return { status: STATUS.OK, title: d.share_name || d.share_title, owner: d.creator_name || "", expireAt: d.expiration || "" };
  }
  const code = d.code || "";
  if (/Cancelled|NotFound|ShareLink/i.test(code)) return { status: STATUS.DEAD, note: code };
  if (/Forbidden|Expired/i.test(code)) return { status: STATUS.DEAD, note: code };
  return { status: STATUS.UNKNOWN, note: code || d.message || "未知" };
}

const CHECKERS = { 夸克: checkQuarkLike, UC: checkQuarkLike, 百度: checkBaidu, 阿里: checkAli };

// ---------- 并发池 ----------
async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await worker(items[i], i);
    }
  });
  await Promise.all(runners);
  return results;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- CSV ----------
function csvEscape(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(rows, headers) {
  const head = headers.join(",");
  const body = rows.map((r) => headers.map((h) => csvEscape(r[h])).join(",")).join("\n");
  return `\uFEFF${head}\n${body}\n`;
}

// ---------- 主流程 ----------
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.input) {
    console.error(
      [
        "用法: node scripts/check-share-links.mjs <links.txt> [--out 台账.csv] [--concurrency 3] [--json]",
        "",
        "示例:",
        "  node scripts/check-share-links.mjs links.txt --out 失效巡检.csv",
      ].join("\n")
    );
    process.exit(1);
  }

  const raw = await readFile(opts.input, "utf8");
  const links = extractLinks(raw);
  if (links.length === 0) {
    console.error("没有从输入文件里识别到任何网盘分享链接。");
    process.exit(1);
  }

  console.log(`识别到 ${links.length} 条分享链接，开始体检（并发 ${opts.concurrency}）...\n`);

  const checkedAt = new Date().toISOString().slice(0, 19).replace("T", " ");
  let done = 0;
  const rows = await pool(links, opts.concurrency, async (link) => {
    const checker = CHECKERS[link.pan];
    const res = checker
      ? await checker(link, opts.timeout)
      : { status: STATUS.UNKNOWN, note: "暂不支持的网盘" };
    done++;
    const mark = res.status === STATUS.OK ? "√" : res.status === STATUS.LOCKED ? "?" : res.status === STATUS.DEAD ? "×" : "-";
    process.stdout.write(
      `[${String(done).padStart(String(links.length).length)}/${links.length}] ${mark} ${link.pan} ${link.code} ${res.status}${res.note ? ` (${res.note})` : ""}\n`
    );
    await sleep(120); // 轻量节流，避免触发风控
    return {
      网盘: link.pan,
      分享码: link.code,
      状态: res.status,
      标题: res.title || "",
      分享者: res.owner || "",
      过期时间: res.expireAt || "",
      提取码: link.pwd || "",
      原链接: link.url + (link.pwd ? `?pwd=${link.pwd}` : ""),
      备注: res.note || "",
      检查时间: checkedAt,
    };
  });

  const order = { [STATUS.OK]: 0, [STATUS.LOCKED]: 1, [STATUS.UNKNOWN]: 2, [STATUS.DEAD]: 3 };
  rows.sort((a, b) => (order[a.状态] ?? 9) - (order[b.状态] ?? 9) || a.网盘.localeCompare(b.网盘));

  const summary = rows.reduce((acc, r) => {
    acc[r.状态] = (acc[r.状态] || 0) + 1;
    return acc;
  }, {});

  console.log("\n===== 汇总 =====");
  for (const k of Object.values(STATUS)) {
    if (summary[k]) console.log(`  ${k}: ${summary[k]}`);
  }
  const deadRate = ((summary[STATUS.DEAD] || 0) / rows.length) * 100;
  console.log(`  失效率: ${deadRate.toFixed(1)}%`);

  if (opts.json) {
    const jsonPath = opts.out
      ? opts.out.replace(/\.csv$/i, "") + ".json"
      : path.join("share-link-report-" + Date.now() + ".json");
    await writeFile(jsonPath, JSON.stringify({ checkedAt, summary, rows }, null, 2), "utf8");
    console.log(`\nJSON 已写入 ${jsonPath}`);
  } else {
    const headers = ["网盘", "分享码", "状态", "标题", "分享者", "过期时间", "提取码", "原链接", "备注", "检查时间"];
    const outPath = opts.out || `share-link-report-${Date.now()}.csv`;
    await writeFile(outPath, toCsv(rows, headers), "utf8");
    console.log(`\n台账已写入 ${outPath}`);
  }
}

main().catch((err) => {
  console.error("执行失败:", err);
  process.exit(1);
});
