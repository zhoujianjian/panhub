export const STORAGE_KEYS = {
  apiBase: "panhub_uni.apiBase",
  authCookie: "panhub_uni.authCookie",
  password: "panhub_uni.password",
  history: "panhub_uni.searchHistory",
  settings: "panhub_uni.settings",
  runtime: "panhub_uni.runtime",
  clientConfig: "panhub_uni.clientConfig",
  /** 用户关闭后不再展示「添加到我的小程序」引导 */
  dismissAddMiniTip: "panhub_uni.dismissAddMiniTip",
  /** 跨 tab 传参：发现页点榜单后，首页 onShow 取这个词发起搜索 */
  pendingSearchTerm: "panhub_uni.pendingSearchTerm",
} as const;

export function getString(key: string, fallback = ""): string {
  try {
    const v = uni.getStorageSync(key);
    return typeof v === "string" && v.length > 0 ? v : fallback;
  } catch {
    return fallback;
  }
}

export function setString(key: string, value: string): void {
  try {
    uni.setStorageSync(key, value);
  } catch {}
}

export function getJson<T>(key: string, fallback: T): T {
  try {
    const v = uni.getStorageSync(key);
    return (v as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export function setJson(key: string, value: any): void {
  try {
    uni.setStorageSync(key, value);
  } catch {}
}
