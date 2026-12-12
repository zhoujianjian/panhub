import { promises as fsp } from "node:fs";
import { dirname, join } from "node:path";

/**
 * 「技能学习」课程数据的公共逻辑
 *
 * - 存储：data/courses.json（纯 JSON 文件，不用数据库，几百条足够）
 * - 后台写入走 /api/admin/courses，鉴权复用 adminResources 的 tokenMatches
 * - 小程序 / 网页前台只读 /api/courses，只返回已上架条目
 */

export interface CourseItem {
  id: string;
  title: string;
  /** 分类名，取值来自顶层的 categories */
  category: string;
  /** 封面渐变编号 1-8，前端按编号取一套渐变色，避免依赖外链图片 */
  cover: number;
  /** 售价，0 表示免费 */
  price: number;
  /** 划线原价，0 或缺省表示不展示 */
  originPrice?: number;
  sales: number;
  tags: string[];
  desc: string;
  /** 购买 / 查看链接，空字符串表示暂未接入 */
  link: string;
  /** 是否在首页 Banner 位推荐 */
  featured?: boolean;
  /** 1 上架，0 下架 */
  status: number;
  sort?: number;
}

export interface CoursesFile {
  version: number;
  updatedAt: number;
  categories: string[];
  items: CourseItem[];
}

export const DEFAULT_CATEGORIES = [
  "副业变现",
  "创业开店",
  "技能进阶",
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
      items: items.map((x: unknown) => normalizeCourse(x)).filter(
        (x): x is CourseItem => !!x
      ),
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

/** 规范化单条课程，非法条目返回 null 由调用方过滤 */
export function normalizeCourse(input: unknown): CourseItem | null {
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

  return {
    id: str(raw.id, 40) || `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    category: str(raw.category, 20) || DEFAULT_CATEGORIES[0],
    cover,
    price: Math.max(0, Math.round(num(raw.price, 0))),
    originPrice: Math.max(0, Math.round(num(raw.originPrice, 0))) || undefined,
    sales: Math.max(0, Math.round(num(raw.sales, 0))),
    tags,
    desc: str(raw.desc, 300),
    link: str(raw.link, 500),
    featured: raw.featured === true || raw.featured === "true" || raw.featured === 1,
    status: num(raw.status, 1) === 0 ? 0 : 1,
    sort: Math.round(num(raw.sort, 999)),
  };
}

/** 前台可见条目：只上架，按 featured 优先 + sort + 销量排序 */
export function publicCourses(file: CoursesFile): CourseItem[] {
  return file.items
    .filter((x) => x.status === 1)
    .sort((a, b) => {
      if (!!b.featured !== !!a.featured) return b.featured ? 1 : -1;
      const sa = a.sort ?? 999;
      const sb = b.sort ?? 999;
      if (sa !== sb) return sa - sb;
      return b.sales - a.sales;
    });
}
