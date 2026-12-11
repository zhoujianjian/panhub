import { apiRequest } from "../utils/request";
import type { MyResourceItem } from "../config/myResources.data";

export interface RemoteMyResources {
  items: MyResourceItem[];
  total: number;
  version: number;
  updatedAt: number;
}

/** 拉取管理员在网页端维护的资源清单（接口地址不变，复用现有 token 请求层） */
export async function fetchRemoteMyResources(apiBase: string): Promise<RemoteMyResources | null> {
  try {
    const res = await apiRequest<any>({
      apiBase,
      path: "my-resources",
      method: "GET",
      timeoutMs: 8000,
    });
    const data = res?.data?.data;
    if (!data || !Array.isArray(data.items)) return null;
    return {
      items: data.items,
      total: Number(data.total || data.items.length),
      version: Number(data.version || 0),
      updatedAt: Number(data.updatedAt || 0),
    };
  } catch {
    return null;
  }
}
