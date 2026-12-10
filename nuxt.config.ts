// https://nuxt.com/docs/api/configuration/nuxt-config
import channelsConfig from "./config/channels.json";

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: { enabled: false },
  // 本地联调：允许 uniapp H5(dev server 端口) 跨域访问 /api/*
  // 线上同域部署不需要这段
  devServer: {
    cors: {
      origin: [/^https?:\/\/(?:(?:[^:]+\.)?localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/],
      credentials: false,
    },
  },
  app: {
    head: {
      htmlAttrs: { lang: "zh-CN" },
      title: "PanHub · 全网网盘搜索",
      titleTemplate: "%s · PanHub",
      meta: [
        {
          name: "viewport",
          content:
            "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover",
        },
        {
          name: "description",
          content:
            "PanHub：聚合多个来源的网盘资源搜索工具，支持实时检索分享链接与资源信息。",
        },
        {
          name: "keywords",
          content:
            "网盘搜索, 阿里云盘, 夸克, 百度网盘, 115, 迅雷, 资源搜索, 盘搜, panhub",
        },
        { name: "theme-color", content: "#111111" },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "PanHub" },
      ],
      link: [{ rel: "icon", type: "image/x-icon", href: "/favicon.ico" }],
    },
  },
  nitro: {
    // 根据环境变量动态选择部署 preset
    preset: process.env.VERCEL
      ? "vercel"
      : process.env.NITRO_PRESET || "cloudflare-module",
    // Vercel serverless function 最大执行时间（Pro: 60s, Hobby: 10s）
    vercel: {
      functions: {
        maxDuration: 60,
      },
    },
  },
  routeRules: {
    // 本地开发：允许跨域访问 API（uniapp H5 dev server 等）
    "/api/**": { cors: true },
    // 热搜接口不缓存，否则 POST 写入后 GET 仍返回旧数据
    "/api/hot-searches": { swr: false, cache: false, cors: true },
    // 豆瓣热搜不做 SWR（服务端已有 cache 逻辑）
    "/api/douban-hot": { swr: false, cache: false, cors: true },
    // 密码门接口不缓存，确保 POST body 正常处理
    "/api/auth/**": { swr: false, cache: false, cors: true },
    // 搜索接口依赖 Cookie 鉴权，禁止缓存避免 401 被缓存
    "/api/search": { swr: false, cache: false, cors: true },
    // 图片代理不做 SWR，避免错误响应被缓存
    "/api/img": { swr: false, cache: false, cors: true },
    "/**": { swr: 3600 },
  },
  runtimeConfig: {
    // server-only 配置
    searchPassword: process.env.SEARCH_PASSWORD || "",
    priorityChannels: channelsConfig.priorityChannels,
    defaultChannels: channelsConfig.defaultChannels,
    defaultConcurrency: channelsConfig.defaultConcurrency,
    pluginTimeoutMs: channelsConfig.pluginTimeoutMs,
    cacheEnabled: true,
    cacheTtlMinutes: channelsConfig.cacheTtlMinutes,
    public: {
      apiBase: "/api",
      siteUrl: "https://panhub.shenzjd.com",
      // 向前端暴露默认频道清单
      tgDefaultChannels: channelsConfig.defaultChannels,

      // 小程序/运营端可通过 /api/client-config 动态下发配置
      opsMode: process.env.OPS_MODE || "prod",
      announcement: process.env.ANNOUNCEMENT || "",
      // 默认不让普通用户改 API Base（运营版建议内置）
      allowUserSetApiBase: process.env.ALLOW_USER_SET_API_BASE === "true",
      // 默认不展示“来源/插件/频道”复杂设置（运营版建议收口）
      allowUserPickSources: process.env.ALLOW_USER_PICK_SOURCES === "true",
      // 合规考虑：默认关闭 TG 来源（需要时再开）
      enableTg: process.env.ENABLE_TG === "true",
      // 广告位（可选）
      weixinBannerUnitId: process.env.WEIXIN_BANNER_UNIT_ID || "",
      uniadBannerAdpid: process.env.UNIAD_BANNER_ADPID || "",
    },
  },
});

