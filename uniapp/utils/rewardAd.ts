/**
 * 激励视频广告封装
 *
 * 微信小程序的激励视频广告需要开通「流量主」（累计 1000 独立访客）后
 * 在后台创建广告位，拿到 adunit-xxxx 填到下面对应的常量里。
 *
 * 没填时 showRewardAd() 会返回 { ok: false, reason: "not-configured" }，
 * 页面据此走自建的「广告倒计时」弹层，功能不被阻塞。
 * 以后开通了流量主，只改这里一个常量即可切到真实广告，不用动页面。
 */

/** 激励视频广告位 ID（微信小程序后台 → 流量主 → 广告位管理 → 激励式广告） */
export const REWARD_AD_UNIT_ID = "";

/** 平台是否支持激励视频（仅微信小程序） */
export function supportRewardAd(): boolean {
  // #ifdef MP-WEIXIN
  return typeof (uni as any).createRewardedVideoAd === "function";
  // #endif
  // #ifndef MP-WEIXIN
  return false;
  // #endif
}

export function canUseRealAd(): boolean {
  return !!REWARD_AD_UNIT_ID && supportRewardAd();
}

export interface RewardAdResult {
  /** 是否满足解锁条件（看完广告 / 未配置广告位时由页面降级处理） */
  ok: boolean;
  /** not-configured：没配广告位；load-failed：广告拉取失败；closed-early：用户提前关闭 */
  reason?: "not-configured" | "unsupported" | "load-failed" | "closed-early" | "error";
}

let adInstance: any = null;
let loadingPromise: Promise<boolean> | null = null;

function ensureAd(): Promise<any> | null {
  if (!REWARD_AD_UNIT_ID) return null;
  try {
    if (adInstance) return Promise.resolve(adInstance);
    if (loadingPromise) return loadingPromise.then(() => adInstance);
    loadingPromise = new Promise<boolean>((resolve) => {
      try {
        adInstance = (uni as any).createRewardedVideoAd({
          adUnitId: REWARD_AD_UNIT_ID,
        });
        adInstance.onError(() => resolve(false));
        adInstance.onLoad(() => resolve(true));
        // 兜底：3 秒内没有回调也当作可用，交给 show() 判断
        setTimeout(() => resolve(!!adInstance), 3000);
      } catch {
        resolve(false);
      }
    });
    return loadingPromise.then(() => adInstance);
  } catch {
    return null;
  }
}

/**
 * 播放激励视频。只有用户完整看完才 resolve ok=true。
 * 未配置广告位 / 非微信端 / 拉取失败都返回 ok=false，由调用方走降级。
 */
export async function showRewardAd(): Promise<RewardAdResult> {
  if (!REWARD_AD_UNIT_ID) return { ok: false, reason: "not-configured" };
  if (!supportRewardAd()) return { ok: false, reason: "unsupported" };

  const adPromise = ensureAd();
  if (!adPromise) return { ok: false, reason: "not-configured" };

  let ad: any;
  try {
    ad = await adPromise;
  } catch {
    return { ok: false, reason: "load-failed" };
  }
  if (!ad) return { ok: false, reason: "load-failed" };

  return new Promise<RewardAdResult>((resolve) => {
    let settled = false;
    const finish = (r: RewardAdResult) => {
      if (settled) return;
      settled = true;
      try {
        ad.offClose(onClose);
        ad.offError(onError);
      } catch {
        /* 老版本没有 off 方法，忽略 */
      }
      resolve(r);
    };

    const onClose = (res: any) => {
      // 部分低版本不返回 res，按看完处理（微信官方推荐的兼容写法）
      if (res && res.isEnded === false) finish({ ok: false, reason: "closed-early" });
      else finish({ ok: true });
    };
    const onError = () => finish({ ok: false, reason: "load-failed" });

    ad.onClose(onClose);
    ad.onError(onError);

    ad.show().catch(() => {
      // 首次 show 失败通常是还没加载好，重新 load 一次再试
      ad.load()
        .then(() => ad.show())
        .catch(() => finish({ ok: false, reason: "load-failed" }));
    });
  });
}
