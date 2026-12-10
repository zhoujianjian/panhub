export interface ClientConfig {
  announcement: string;
  opsMode: string;
  featureFlags: {
    allowUserPickSources: boolean;
    allowUserSetApiBase: boolean;
    enableTg: boolean;
  };
  ads: {
    weixinBannerUnitId: string;
    uniadBannerAdpid: string;
  };
}

