import { defineEventHandler, getQuery } from "h3";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

interface EnglishItem {
  id: number;
  name: string;
  desc: string;
  cover: string;
  kw: string;
}

interface Payload {
  updated?: string;
  source?: string;
  items: EnglishItem[];
}

// 数据来自抓取的静态清单（data/english-enlightenment.json），进程内缓存一次即可
let cache: Payload | null = null;

async function load(): Promise<Payload> {
  if (cache) return cache;
  const file =
    process.env.PANHUB_ENGLISH_FILE ||
    join(process.cwd(), "data", "english-enlightenment.json");
  try {
    cache = JSON.parse(await readFile(file, "utf-8")) as Payload;
  } catch (error) {
    console.error("[english-enlightenment] 读取清单失败:", error);
    cache = { items: [] };
  }
  return cache;
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const page = Math.max(1, parseInt((query.page as string) || "1", 10));
  const limit = Math.min(50, Math.max(1, parseInt((query.limit as string) || "25", 10)));

  const payload = await load();
  const all = payload.items || [];
  const slice = all.slice((page - 1) * limit, page * limit);

  return {
    code: 0,
    message: "success",
    data: {
      category: "english-enlighten",
      updated: payload.updated || "",
      source: payload.source || "",
      total: all.length,
      hasMore: page * limit < all.length,
      page,
      limit,
      items: slice.map((it) => ({
        id: it.id,
        title: it.name,
        desc: it.desc,
        cover: it.cover,
        kw: it.kw,
      })),
    },
  };
});
