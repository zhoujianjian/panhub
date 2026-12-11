// 插件名称常量
//
// ⚠️ 必须与 server/core/services/index.ts 里 registerGlobalPlugin 注册的插件一一对应。
// 网页端是「一个插件一个请求」并发搜索的，这里漏掉的插件在网页上就永远搜不出结果
// （小程序走的是一次性全源请求，不受这份名单影响 —— 两边结果数不一致通常就是这里没同步）。
export const ALL_PLUGIN_NAMES = [
  "ownindex",
  "pansearch",
  "qupansou",
  "panta",
  "hunhepan",
  "jikepan",
  "labi",
  "thepiratebay",
  "duoduo",
  "xuexizhinan",
  "nyaa",
  "muou",
  "susu",
  "dapanso",
  "kkkba",
] as const;

// 平台信息配置 — icon 为官方 favicon 图片路径
export const PLATFORM_INFO: Record<
  string,
  { name: string; color: string; icon: string }
> = {
  aliyun: { name: "阿里云盘", color: "#7c3aed", icon: "/icons/aliyun.png" },
  quark: { name: "夸克网盘", color: "#6366f1", icon: "/icons/quark.png" },
  baidu: { name: "百度网盘", color: "#2563eb", icon: "/icons/baidu.png" },
  "115": { name: "115网盘", color: "#f59e0b", icon: "/icons/115.png" },
  xunlei: { name: "迅雷云盘", color: "#fbbf24", icon: "/icons/xunlei.png" },
  uc: { name: "UC网盘", color: "#ef4444", icon: "/icons/uc.png" },
  tianyi: { name: "天翼云盘", color: "#ec4899", icon: "/icons/tianyi.png" },
  "123": { name: "123网盘", color: "#10b981", icon: "/icons/123.png" },
  mobile: { name: "移动云盘", color: "#0ea5e9", icon: "/icons/mobile.png" },
  others: { name: "其他网盘", color: "#6b7280", icon: "/icons/others.png" },
};

// 默认用户设置
export const DEFAULT_USER_SETTINGS = {
  enabledPlugins: [...ALL_PLUGIN_NAMES],
  concurrency: 4,
  pluginTimeoutMs: 5000,
} as const;

// 本地存储键名
export const STORAGE_KEYS = {
  settings: "panhub.settings",
  searchMode: "searchMode",
} as const;
