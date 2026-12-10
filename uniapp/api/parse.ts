/**
 * 视频解析服务（parse）接口封装
 *
 * 服务端统一入口：GET <base>/parse?url=<分享链接>
 * 功能开关：      GET <base>/config  → data.videoParseEnabled
 *
 * 认证：/api/parse 强制校验 wx-auth token，网页通道走 Cookie，
 * 小程序通道走 Authorization: Bearer <token>。这里预留 Bearer 通道，
 * 令牌由用户在工具页内手动填入（本地保存，不上传）。
 */
import { apiRequest } from "../utils/request";
import { getString, setString } from "../utils/storage";

const TOKEN_KEY = "panhub_uni.wxAuthToken";

export interface ParseData {
  type?: string;
  title?: string;
  desc?: string;
  author?: string;
  authorId?: string;
  avatar?: string;
  cover?: string;
  url?: string;
  audioUrl?: string;
  images?: string[];
  duration?: number;
  name?: string;
  lyrics?: string;
  liveStatus?: number;
  liveViewerCount?: string;
  totalEpisodes?: number;
  videos?: Array<{ title?: string; url?: string; cover?: string; duration?: number }>;
  [key: string]: any;
}

export interface ParseResponse {
  code: number;
  msg?: string;
  platform?: string;
  data?: ParseData;
}

export function getWxAuthToken(): string {
  return getString(TOKEN_KEY, "");
}

export function setWxAuthToken(token: string): void {
  setString(TOKEN_KEY, (token || "").trim());
}

function authHeaders(): Record<string, string> {
  const token = getWxAuthToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}

/** 读取服务端功能开关；请求失败时交给调用方决定兜底策略 */
export async function fetchParseConfig(
  apiBase: string
): Promise<{ videoParseEnabled: boolean }> {
  const res = await apiRequest<{
    code: number;
    data?: { videoParseEnabled?: boolean };
  }>({
    apiBase,
    path: "config",
    method: "GET",
    headers: authHeaders(),
    timeoutMs: 10000,
  });
  return { videoParseEnabled: res.data?.data?.videoParseEnabled === true };
}

/** 解析分享链接，统一把 HTTP 错误转成可展示的 code/msg */
export async function parseShareLink(
  apiBase: string,
  url: string
): Promise<ParseResponse> {
  const path = `parse?url=${encodeURIComponent(url)}`;
  try {
    const res = await apiRequest<ParseResponse>({
      apiBase,
      path,
      method: "GET",
      headers: authHeaders(),
      timeoutMs: 30000,
    });
    return res.data || { code: -1, msg: "接口返回为空" };
  } catch (e: any) {
    if (e?.statusCode === 401) {
      return {
        code: 401,
        msg: e?.data?.msg || "登录状态已失效，请重新进入小程序后重试",
      };
    }
    return {
      code: typeof e?.statusCode === "number" ? e.statusCode : -1,
      msg: e?.data?.msg || e?.message || "请求失败，请稍后重试",
    };
  }
}
