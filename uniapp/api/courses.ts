import { apiRequest } from "../utils/request";
import {
  FALLBACK_CATEGORIES,
  FALLBACK_COURSES,
  type CourseItem,
} from "../config/courses.data";

export interface CoursesResult {
  categories: string[];
  items: CourseItem[];
  /** 数据来自线上接口还是本地兜底 */
  source: "remote" | "fallback";
}

export interface UnlockResult {
  id: string;
  title: string;
  type: string;
  typeLabel: string;
  url: string;
  code: string;
}

/**
 * 拉取「技能学习」课程列表
 *
 * 接口异常时回落到本地兜底数据，保证页面可渲染；前端不需要区分错误类型。
 */
export async function fetchCourses(apiBase: string): Promise<CoursesResult> {
  try {
    const res = await apiRequest<any>({
      apiBase,
      path: "courses",
      method: "GET",
      timeoutMs: 8000,
    });
    const data = res?.data?.data;
    if (data && Array.isArray(data.items) && data.items.length) {
      return {
        categories:
          Array.isArray(data.categories) && data.categories.length
            ? data.categories
            : FALLBACK_CATEGORIES,
        items: data.items as CourseItem[],
        source: "remote",
      };
    }
    return { categories: FALLBACK_CATEGORIES, items: FALLBACK_COURSES, source: "fallback" };
  } catch {
    return { categories: FALLBACK_CATEGORIES, items: FALLBACK_COURSES, source: "fallback" };
  }
}

/** 单条详情（分享进入、没有列表缓存时用），失败返回 null 由页面回落到本地兜底 */
export async function fetchCourseDetail(
  apiBase: string,
  id: string
): Promise<CourseItem | null> {
  try {
    const res = await apiRequest<any>({
      apiBase,
      path: `courses/detail?id=${encodeURIComponent(id)}`,
      method: "GET",
      timeoutMs: 8000,
    });
    const data = res?.data?.data;
    return data && data.id ? (data as CourseItem) : null;
  } catch {
    return null;
  }
}

/**
 * 领取网盘链接（看完广告后调用）
 *
 * 列表接口里没有网盘地址，只能通过这里拿。失败返回 null，由页面提示。
 */
export async function unlockCourse(
  apiBase: string,
  id: string
): Promise<UnlockResult | null> {
  try {
    const res = await apiRequest<any>({
      apiBase,
      path: "courses/unlock",
      method: "POST",
      data: { id },
      timeoutMs: 10000,
    });
    const body = res?.data;
    if (body && body.code === 0 && body.data?.url) {
      return body.data as UnlockResult;
    }
    return null;
  } catch {
    return null;
  }
}
