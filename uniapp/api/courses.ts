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
