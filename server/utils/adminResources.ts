import { promises as fsp } from "node:fs";
import { createHash, timingSafeEqual } from "node:crypto";
import { dirname, join } from "node:path";

/**
 * 资源库后台的公共逻辑
 *
 * - 令牌：环境变量 ADMIN_TOKEN（缺省给一个可用的初始值，部署时请改掉）
 * - 数据：PANHUB_RESOURCES_FILE，缺省 <cwd>/data/my-resources.json
 *   与 ownindex 插件读取的是同一个文件，保存后立即参与搜索
 */

const DEFAULT_TOKEN = "5i-admin-2026";

export function adminToken(): string {
  return (
    process.env.ADMIN_TOKEN ||
    process.env.PANHUB_ADMIN_TOKEN ||
    DEFAULT_TOKEN
  );
}

export function resourcesFile(): string {
  return (
    process.env.PANHUB_RESOURCES_FILE ||
    join(process.cwd(), "data", "my-resources.json")
  );
}

function digest(input: string): Buffer {
  return createHash("sha256").update(String(input)).digest();
}

export function tokenMatches(input: unknown): boolean {
  const given = String(input ?? "");
  if (!given) return false;
  const a = digest(given);
  const b = digest(adminToken());
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface ResourceItem {
  title: string;
  url: string;
  password?: string;
  platform?: string;
  tags?: string[];
  note?: string;
  size?: string;
  datetime?: string;
}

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

/** 正规化单条资源，返回 null 表示无效 */
export function normalizeItem(raw: any): ResourceItem | null {
  const title = String(raw?.title || "").trim();
  const url = String(raw?.url || "").trim();
  if (!title || !/^https?:\/\//i.test(url)) return null;
  const tags = Array.isArray(raw?.tags)
    ? raw.tags.map((t: any) => String(t || "").trim()).filter(Boolean)
    : String(raw?.tags || "")
        .split(/[|、,;；\s]+/)
        .map((t) => t.trim())
        .filter(Boolean);
  const item: ResourceItem = {
    title,
    url,
    platform: String(raw?.platform || inferPlatform(url)),
    tags,
  };
  if (raw?.password) item.password = String(raw.password).trim();
  if (raw?.note) item.note = String(raw.note).trim();
  if (raw?.size) item.size = String(raw.size).trim();
  if (raw?.datetime) item.datetime = String(raw.datetime);
  return item;
}

/** 纯文本批量导入：每行「标题 + 链接（+ 可选提取码）」 */
export function parseText(text: string): { items: ResourceItem[]; skipped: number } {
  const items: ResourceItem[] = [];
  let skipped = 0;
  for (const line of String(text || "").split(/\r?\n/)) {
    const row = line.trim();
    if (!row) continue;
    const m = row.match(/https?:\/\/[^\s，,、"'）)]+/i);
    if (!m) {
      skipped += 1;
      continue;
    }
    const url = m[0];
    let title = (row.slice(0, m.index) + row.slice((m.index || 0) + url.length))
      .replace(/[\t|｜]+/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim();
    if (!title) title = url;
    const item = normalizeItem({ title, url });
    if (item) items.push(item);
    else skipped += 1;
  }
  return { items, skipped };
}

export async function readItems(): Promise<ResourceItem[]> {
  try {
    const raw = await fsp.readFile(resourcesFile(), "utf-8");
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : parsed?.items;
    if (!Array.isArray(arr)) return [];
    return arr
      .map(normalizeItem)
      .filter((x: ResourceItem | null): x is ResourceItem => !!x);
  } catch {
    return [];
  }
}

export async function writeItems(items: ResourceItem[]): Promise<void> {
  const file = resourcesFile();
  const dir = dirname(file);
  await fsp.mkdir(dir, { recursive: true });
  const payload = {
    version: 3,
    updatedAt: new Date().toISOString(),
    count: items.length,
    items,
  };
  const tmp = `${file}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(payload, null, 2), "utf-8");
  await fsp.rename(tmp, file);
}

export function dedupe(items: ResourceItem[]): ResourceItem[] {
  const seen = new Set<string>();
  const out: ResourceItem[] = [];
  for (const it of items) {
    if (seen.has(it.url)) continue;
    seen.add(it.url);
    out.push(it);
  }
  return out;
}
