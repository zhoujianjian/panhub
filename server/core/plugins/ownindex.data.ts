/**
 * 自有索引数据（由 scripts/build-own-index.mjs 生成，请勿手改）
 *
 * 数据来源：data/own-index.json —— 你自己网盘里文件的清单
 * 生成命令：pnpm build:own-index
 * 生成时间：2026-12-10T07:05:50.727Z
 * 条目数量：3
 *
 * 为什么用 TS 模块而不是运行时读 JSON：
 * 本项目默认部署 preset 是 cloudflare-module（Workers），没有文件系统。
 * 打包成模块后，Node / Docker / Vercel / CF Workers 四种部署都能直接跑。
 */

export interface OwnIndexItem {
  /** 展示标题（建议保留版本、年份等可检索信息） */
  title: string;
  /** 你自己的分享链接，必须是可转存的 /s/ 形式 */
  url: string;
  /** 提取码，没有就留空 */
  password?: string;
  /** 网盘类型：quark / baidu / aliyun / uc / 115 / xunlei 等 */
  platform?: string;
  /** 补充说明，会显示在结果副标题 */
  note?: string;
  /** 体积，如 128MB */
  size?: string;
  /** 收录时间，ISO 字符串 */
  datetime?: string;
  /** 检索用的别名/标签，例如 ["线代", "同济", "教材"] */
  tags?: string[];
}

export const OWN_INDEX: OwnIndexItem[] = [];

// 说明：这里是空的。填好 data/own-index.json（或 .csv）后运行
//   pnpm build:own-index
// 会整体覆盖本文件。示例见 data/own-index.example.json。
