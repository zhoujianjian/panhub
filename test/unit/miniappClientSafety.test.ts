/**
 * 可选的客户端展示规则过滤单元测试
 *
 * 这套能力默认不启用（config/ops.ts 的 enforceMiniappSafe = false）：
 * 后端是自有服务时，返回什么就展示什么，不再由客户端替用户删结果。
 * 下面的测试锁定「一旦开启过滤，磁力/影视标题会被剔除」这一行为，
 * 供提审前需要收紧展示时使用。
 */

import { describe, it, expect } from "vitest";
import {
  isMiniappSafeLinkType,
  isMiniappSafeTitle,
  filterMergedLinksForClient,
} from "../../uniapp/utils/miniappSafety";
import { OPS_DEFAULT } from "../../uniapp/config/ops";

describe("默认展示策略", () => {
  it("默认关闭展示规则过滤，自有后端结果原样展示", () => {
    expect(OPS_DEFAULT.enforceMiniappSafe).toBe(false);
  });

  it("关闭过滤时，客户端不应删除任何类型或标题的结果", () => {
    // 页面在 SAFE_MODE=false 时直接透传 merged_by_type，这里用工具函数
    // 对照说明：过滤一旦被调用就会删掉 magnet，因此默认路径必须绕过它。
    const merged = {
      magnet: [{ note: "斗破苍穹 第4季 (web)", url: "magnet:?xt=1" }],
      quark: [{ note: "线性代数 教材", url: "https://pan.quark.cn/s/a" }],
    };
    const passthrough = OPS_DEFAULT.enforceMiniappSafe
      ? filterMergedLinksForClient(merged)
      : { data: merged, removed: 0 };
    expect(passthrough.removed).toBe(0);
    expect(Object.keys(passthrough.data).sort()).toEqual(["magnet", "quark"]);
  });
});

describe("isMiniappSafeLinkType", () => {
  it("应放行主流网盘类型", () => {
    for (const t of ["quark", "baidu", "aliyun", "uc", "115", "xunlei", "tianyi", "123", "mobile"]) {
      expect(isMiniappSafeLinkType(t)).toBe(true);
    }
  });

  it("应拦截磁力、电驴、种子与未知类型", () => {
    for (const t of ["magnet", "ed2k", "torrent", "others", "", undefined]) {
      expect(isMiniappSafeLinkType(t)).toBe(false);
    }
  });

  it("大小写与空格不应绕过", () => {
    expect(isMiniappSafeLinkType("  MAGNET ")).toBe(false);
    expect(isMiniappSafeLinkType("Quark")).toBe(true);
  });
});

describe("isMiniappSafeTitle", () => {
  it("应放行学习办公类标题", () => {
    expect(isMiniappSafeTitle("线性代数 同济第六版 教材 PDF")).toBe(true);
    expect(isMiniappSafeTitle("Python 数据分析入门练习集")).toBe(true);
    expect(isMiniappSafeTitle("教资笔试 综合素质 复习提纲")).toBe(true);
  });

  it("应拦截影视动漫与压制组标记", () => {
    expect(isMiniappSafeTitle("斗破苍穹 第4季 全集 4K")).toBe(false);
    expect(isMiniappSafeTitle("[GM-Team][国漫][斗破苍穹 第5季]")).toBe(false); // 含「国漫」不拦截？见下
    expect(isMiniappSafeTitle("[SanKyuu] 斗破苍穹 第4季 [1080p HEVC AAC] [Batch]")).toBe(false); // AAC
    expect(isMiniappSafeTitle("某某电影 未删减版")).toBe(false);
    expect(isMiniappSafeTitle("纪录片 全集")).toBe(false);
  });

  it("空标题应视为不安全", () => {
    expect(isMiniappSafeTitle("")).toBe(false);
    expect(isMiniappSafeTitle(undefined)).toBe(false);
  });
});

describe("filterMergedLinksForClient", () => {
  it("实测场景：75 条 magnet 必须全部隐藏，且 removed=75", () => {
    const items = Array.from({ length: 75 }, (_, i) => ({
      note: `Battle Through The Heavens - Q small theater / 斗破苍穹 第${i}话 (web) [Chinese]`,
      url: `magnet:?xt=urn:btih:${i}`,
    }));
    const { data, removed } = filterMergedLinksForClient({ magnet: items });
    expect(removed).toBe(75);
    expect(Object.keys(data)).toHaveLength(0);
  });

  it("应保留网盘结果，只剔除不安全的标题", () => {
    const merged = {
      quark: [
        { note: "线性代数 同济第六版 教材", url: "https://pan.quark.cn/s/a" },
        { note: "某某电影 全集 未删减", url: "https://pan.quark.cn/s/b" },
      ],
      baidu: [{ note: "教资笔试 复习提纲", url: "https://pan.baidu.com/s/c" }],
      magnet: [{ note: "BT 种子", url: "magnet:?xt=1" }],
    };
    const { data, removed } = filterMergedLinksForClient(merged);
    expect(removed).toBe(2);
    expect(Object.keys(data).sort()).toEqual(["baidu", "quark"]);
    expect(data.quark).toHaveLength(1);
    expect(data.quark[0].url).toBe("https://pan.quark.cn/s/a");
    expect(data.baidu).toHaveLength(1);
  });

  it("空输入应返回空对象与 0", () => {
    expect(filterMergedLinksForClient(undefined)).toEqual({ data: {}, removed: 0 });
    expect(filterMergedLinksForClient({})).toEqual({ data: {}, removed: 0 });
  });

  it("source / password 等字段应原样保留", () => {
    const merged = {
      quark: [
        {
          note: "线性代数 教材",
          url: "https://pan.quark.cn/s/x",
          password: "8k2d",
          source: "ownindex",
          datetime: "2026-12-01T00:00:00.000Z",
        },
      ],
    };
    const { data } = filterMergedLinksForClient(merged);
    expect(data.quark[0]).toEqual(merged.quark[0]);
  });
});
