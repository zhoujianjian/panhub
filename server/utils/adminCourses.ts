import { promises as fsp } from "node:fs";
import { dirname, join } from "node:path";

/**
 * 「技能学习」课程数据的公共逻辑
 *
 * - 存储：data/courses.json（纯 JSON 文件，不用数据库，几百条足够）
 * - 后台写入走 /api/admin/courses，鉴权复用 adminResources 的 tokenMatches
 * - 小程序 / 网页前台只读 /api/courses，只返回已上架条目
 * - 网盘链接不随列表下发，必须走 /api/courses/unlock 领取（看广告后才有）
 */

/** 解锁方式：限时免费 / 解锁有奖 / 分享有奖 / VIP专享 */
export type UnlockType = "free" | "ad" | "share" | "vip";

export const UNLOCK_TYPES: UnlockType[] = ["free", "ad", "share", "vip"];

export const UNLOCK_LABELS: Record<UnlockType, string> = {
  free: "限时免费",
  ad: "解锁有奖",
  share: "分享有奖",
  vip: "VIP专享",
};

/** 网盘类型，前端按类型显示图标与文案 */
export type NetdiskType =
  | "quark"
  | "baidu"
  | "aliyun"
  | "uc"
  | "xunlei"
  | "115"
  | "other";

export const NETDISK_TYPES: NetdiskType[] = [
  "quark",
  "baidu",
  "aliyun",
  "uc",
  "xunlei",
  "115",
  "other",
];

export const NETDISK_LABELS: Record<NetdiskType, string> = {
  quark: "夸克网盘",
  baidu: "百度网盘",
  aliyun: "阿里云盘",
  uc: "UC 网盘",
  xunlei: "迅雷云盘",
  "115": "115 网盘",
  other: "网盘",
};

/** 对前台下发的课程（已剔除网盘地址与提取码） */
export interface CourseItem {
  id: string;
  title: string;
  /** 分类名，取值来自顶层的 categories */
  category: string;
  /** 封面图地址，留空时前端用渐变兜底，避免依赖外链图 */
  coverUrl: string;
  /** 封面渐变编号 1-8，coverUrl 为空时使用 */
  cover: number;
  /** 解锁方式 */
  unlockType: UnlockType;
  /** 一句话卖点，卡片和详情页顶部使用 */
  desc: string;
  /** 详情页正文，换行分段 */
  content: string;
  /** 网盘类型 */
  netdiskType: NetdiskType;
  /** 是否有网盘链接（真实地址不下发，领取接口才返回） */
  hasNetdisk: boolean;
  /** 浏览量 */
  views: number;
  tags: string[];
  /** 是否在首页主推位 */
  featured?: boolean;
  /** 1 上架，0 下架 */
  status: number;
  sort?: number;
  /** 兼容旧字段：不再展示价格，保留避免老数据丢失 */
  price?: number;
  originPrice?: number;
  sales?: number;
  link?: string;
}

/** 完整的存储条目（含网盘明文，只给后台和领取接口用） */
export interface CourseRecord extends CourseItem {
  netdiskUrl: string;
  netdiskCode: string;
}

export interface CoursesFile {
  version: number;
  updatedAt: number;
  categories: string[];
  items: CourseRecord[];
}

export const DEFAULT_CATEGORIES = [
  "副业变现",
  "创业开店",
  "技能进阶",
  "英语启蒙",
  "学习资料",
  "免费专区",
];

export function coursesFile(): string {
  return (
    process.env.PANHUB_COURSES_FILE ||
    join(process.cwd(), "data", "courses.json")
  );
}

function emptyFile(): CoursesFile {
  return {
    version: 1,
    updatedAt: Date.now(),
    categories: [...DEFAULT_CATEGORIES],
    items: [],
  };
}

export async function readCourses(): Promise<CoursesFile> {
  try {
    const raw = await fsp.readFile(coursesFile(), "utf-8");
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed?.items) ? parsed.items : [];
    const categories =
      Array.isArray(parsed?.categories) && parsed.categories.length
        ? parsed.categories.map((x: unknown) => String(x))
        : [...DEFAULT_CATEGORIES];
    return {
      version: Number(parsed?.version || 1),
      updatedAt: Number(parsed?.updatedAt || Date.now()),
      categories,
      items: items
        .map((x: unknown) => normalizeCourse(x))
        .filter((x): x is CourseRecord => !!x),
    };
  } catch {
    return emptyFile();
  }
}

/** 原子写入：先写临时文件再 rename，避免写入中断留下半个 JSON */
export async function writeCourses(data: CoursesFile): Promise<void> {
  const file = coursesFile();
  await fsp.mkdir(dirname(file), { recursive: true });
  const payload: CoursesFile = {
    version: Number(data.version || 1) + 1,
    updatedAt: Date.now(),
    categories: data.categories.length ? data.categories : [...DEFAULT_CATEGORIES],
    items: data.items,
  };
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  await fsp.writeFile(tmp, JSON.stringify(payload, null, 2), "utf-8");
  await fsp.rename(tmp, file);
}

function str(v: unknown, max = 200): string {
  return String(v ?? "").trim().slice(0, max);
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toUnlockType(v: unknown): UnlockType {
  const s = String(v ?? "").trim();
  return (UNLOCK_TYPES as string[]).includes(s) ? (s as UnlockType) : "free";
}

function toNetdiskType(v: unknown): NetdiskType {
  const s = String(v ?? "").trim().toLowerCase();
  return (NETDISK_TYPES as string[]).includes(s) ? (s as NetdiskType) : "other";
}

/** 规范化单条课程，非法条目返回 null 由调用方过滤 */
export function normalizeCourse(input: unknown): CourseRecord | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const title = str(raw.title, 120);
  if (!title) return null;

  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((t) => str(t, 16)).filter(Boolean).slice(0, 4)
    : String(raw.tags || "")
        .split(/[,，、\s]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 4);

  const cover = Math.min(8, Math.max(1, Math.round(num(raw.cover, 1))));

  const netdiskUrl = str(raw.netdiskUrl ?? raw.link, 500);
  const netdiskCode = str(raw.netdiskCode, 20);

  return {
    id: str(raw.id, 40) || `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    category: str(raw.category, 20) || DEFAULT_CATEGORIES[0],
    coverUrl: str(raw.coverUrl, 500),
    cover,
    unlockType: toUnlockType(raw.unlockType),
    desc: str(raw.desc, 300),
    content: str(raw.content, 4000),
    netdiskType: toNetdiskType(raw.netdiskType),
    hasNetdisk: !!netdiskUrl,
    netdiskUrl,
    netdiskCode,
    views: Math.max(0, Math.round(num(raw.views, 0))),
    tags,
    featured: raw.featured === true || raw.featured === "true" || raw.featured === 1,
    status: num(raw.status, 1) === 0 ? 0 : 1,
    sort: Math.round(num(raw.sort, 999)),
    price: Math.max(0, Math.round(num(raw.price, 0))) || undefined,
    originPrice: Math.max(0, Math.round(num(raw.originPrice, 0))) || undefined,
    sales: Math.max(0, Math.round(num(raw.sales, 0))) || undefined,
    link: str(raw.link, 500) || undefined,
  };
}

/** 剔掉网盘明文，前台只能看到「有没有链接」，拿不到地址 */
export function maskCourse(item: CourseRecord): CourseItem {
  const { netdiskUrl, netdiskCode, ...rest } = item;
  return { ...rest, hasNetdisk: !!netdiskUrl };
}

/** 前台可见条目：只上架，按 featured 优先 + sort + 浏览量排序 */
export function publicCourses(file: CoursesFile): CourseItem[] {
  return file.items
    .filter((x) => x.status === 1)
    .sort((a, b) => {
      if (!!b.featured !== !!a.featured) return b.featured ? 1 : -1;
      const sa = a.sort ?? 999;
      const sb = b.sort ?? 999;
      if (sa !== sb) return sa - sb;
      return b.views - a.views;
    })
    .map(maskCourse);
}

/** 后台可见条目：包含网盘明文，用于编辑 */
export function adminCourses(file: CoursesFile): CourseRecord[] {
  return [...file.items].sort((a, b) => {
    if (!!b.featured !== !!a.featured) return b.featured ? 1 : -1;
    const sa = a.sort ?? 999;
    const sb = b.sort ?? 999;
    if (sa !== sb) return sa - sb;
    return b.views - a.views;
  });
}
