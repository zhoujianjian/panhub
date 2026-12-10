/**
 * 全站最近搜索词规整逻辑单元测试
 */

import { describe, it, expect } from "vitest";
import { normalizeRecentTerms, RECENT_LIMIT } from "../../uniapp/utils/recentTerms";

describe("normalizeRecentTerms", () => {
  it("按返回顺序保留、去重、去掉空值", () => {
    const out = normalizeRecentTerms([
      { term: "高等数学", lastSearched: 3 },
      { term: "  线性代数  " },
      { term: "高等数学", lastSearched: 1 },
      { term: "" },
      { term: null },
      null,
      "英语四级"
    ]);
    expect(out).toEqual(["高等数学", "线性代数", "英语四级"]);
  });

  it("过滤小程序不可展示的敏感词", () => {
    const out = normalizeRecentTerms([{ term: "某电影全集" }, { term: "Excel 教程" }]);
    expect(out).toEqual(["Excel 教程"]);
  });

  it("最多保留 50 条", () => {
    const input = Array.from({ length: 80 }, (_, i) => ({ term: `词${i}` }));
    const out = normalizeRecentTerms(input);
    expect(out.length).toBe(RECENT_LIMIT);
    expect(out[0]).toBe("词0");
    expect(out[49]).toBe("词49");
  });

  it("非数组输入返回空数组", () => {
    expect(normalizeRecentTerms(undefined)).toEqual([]);
    expect(normalizeRecentTerms({ terms: [] })).toEqual([]);
  });
});
