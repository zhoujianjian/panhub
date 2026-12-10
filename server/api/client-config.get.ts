import { defineEventHandler } from "h3";

export default defineEventHandler(() => {
  const config = useRuntimeConfig();
  const pub: any = config.public || {};

  return {
    code: 0,
    message: "success",
    data: {
      announcement: String(pub.announcement || ""),
      opsMode: String(pub.opsMode || "prod"),
      // 运营期间建议默认隐藏/收口“来源选择”，避免配置复杂度与合规风险
      featureFlags: {
        allowUserPickSources: !!pub.allowUserPickSources,
        allowUserSetApiBase: !!pub.allowUserSetApiBase,
        enableTg: !!pub.enableTg,
      },
      ads: {
        // 微信流量主 banner unit-id（在微信小程序后台申请）
        weixinBannerUnitId: String(pub.weixinBannerUnitId || ""),
        // uni-ad banner adpid（在 DCloud uni-ad 后台申请）
        uniadBannerAdpid: String(pub.uniadBannerAdpid || ""),
      },
    },
  };
});

