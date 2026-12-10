import { describe, expect, it } from "vitest";
import {
  filterMergedLinksForMiniapp,
  filterSearchResultsForMiniapp,
  isMiniappBlockedKeyword,
} from "../../server/core/utils/miniappSafety";
import type { SearchResult } from "../../server/core/types/models";

describe("miniapp safety filters", () => {
  it("blocks risky media keywords", () => {
    expect(isMiniappBlockedKeyword("高中")).toBe(false);
    expect(isMiniappBlockedKeyword("电影")).toBe(true);
    expect(isMiniappBlockedKeyword("日剧 资源")).toBe(true);
  });

  it("filters risky result titles and link types", () => {
    const results: SearchResult[] = [
      {
        message_id: "1",
        unique_id: "safe-1",
        channel: "safe",
        datetime: new Date("2026-01-01T00:00:00.000Z").toISOString(),
        title: "高中数学 必修一 讲义",
        content: "safe",
        links: [{ type: "quark", url: "https://example.com/quark/1", password: "" }],
      },
      {
        message_id: "2",
        unique_id: "bad-1",
        channel: "bad",
        datetime: new Date("2026-01-01T00:00:00.000Z").toISOString(),
        title: "[Lilith-Raws] 动漫全集 [1080p][MP4]",
        content: "bad",
        links: [{ type: "magnet", url: "magnet:?xt=urn:btih:abc", password: "" }],
      },
    ];

    const filtered = filterSearchResultsForMiniapp(results);
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.title).toContain("高中数学");
  });

  it("filters merged links by safe cloud types and safe note", () => {
    const merged = {
      quark: [
        {
          url: "https://example.com/quark/1",
          password: "",
          note: "高中英语作文 模板",
          datetime: new Date("2026-01-01T00:00:00.000Z").toISOString(),
        },
      ],
      magnet: [
        {
          url: "magnet:?xt=urn:btih:abc",
          password: "",
          note: "动漫全集",
          datetime: new Date("2026-01-01T00:00:00.000Z").toISOString(),
        },
      ],
    };

    const filtered = filterMergedLinksForMiniapp(merged);
    expect(Object.keys(filtered)).toEqual(["quark"]);
    expect(filtered.quark).toHaveLength(1);
  });
});
