export const PLATFORM_INFO: Record<
  string,
  { name: string; color: string; icon: string }
> = {
  aliyun: { name: "阿里云盘", color: "#7c3aed", icon: "/static/icons/aliyun.png" },
  quark: { name: "夸克网盘", color: "#6366f1", icon: "/static/icons/quark.png" },
  baidu: { name: "百度网盘", color: "#2563eb", icon: "/static/icons/baidu.png" },
  "115": { name: "115网盘", color: "#f59e0b", icon: "/static/icons/115.png" },
  xunlei: { name: "迅雷云盘", color: "#fbbf24", icon: "/static/icons/xunlei.png" },
  uc: { name: "UC网盘", color: "#ef4444", icon: "/static/icons/uc.png" },
  tianyi: { name: "天翼云盘", color: "#ec4899", icon: "/static/icons/tianyi.png" },
  "123": { name: "123网盘", color: "#10b981", icon: "/static/icons/123.png" },
  mobile: { name: "移动云盘", color: "#0ea5e9", icon: "/static/icons/mobile.png" },
  // 后端可能返回非网盘类型，单独命名，避免统统被归成「其他网盘」造成误解
  magnet: { name: "磁力链接", color: "#0f766e", icon: "/static/icons/others.png" },
  ed2k: { name: "电驴链接", color: "#0f766e", icon: "/static/icons/others.png" },
  torrent: { name: "BT 种子", color: "#0f766e", icon: "/static/icons/others.png" },
  others: { name: "其他网盘", color: "#6b7280", icon: "/static/icons/others.png" }
};

export function normalizePlatform(type: string): string {
  const t = String(type || "").toLowerCase().trim();
  if (t && PLATFORM_INFO[t]) return t;
  return "others";
}

export function platformName(type: string): string {
  return PLATFORM_INFO[normalizePlatform(type)]?.name || "其他网盘";
}

export function platformColor(type: string): string {
  return PLATFORM_INFO[normalizePlatform(type)]?.color || "#6b7280";
}

export function platformIcon(type: string): string {
  return PLATFORM_INFO[normalizePlatform(type)]?.icon || "/static/icons/others.png";
}

