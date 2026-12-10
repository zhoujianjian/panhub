import { describe, it, expect } from "vitest";
import { extractShareUrl } from "../../uniapp/utils/parseLink";

describe("extractShareUrl", () => {
  it("从小红书整段分享文案中提取短链", () => {
    const text =
      "90后老阿姨，不懂代码，纯靠ai开发游戏上线了\n" +
      "https://xhslink.com/o/5R63tinyZri4 先复制一下，再到【小红书】打开查看笔记。";
    expect(extractShareUrl(text)).toBe("https://xhslink.com/o/5R63tinyZri4");
  });

  it("去掉链接尾部粘连的中文标点", () => {
    expect(extractShareUrl("看看这个 https://v.douyin.com/abc123。")).toBe(
      "https://v.douyin.com/abc123"
    );
    expect(extractShareUrl("【https://xhslink.com/o/xyz】")).toBe(
      "https://xhslink.com/o/xyz"
    );
  });

  it("纯链接原样返回", () => {
    expect(extractShareUrl("https://www.bilibili.com/video/BV1xx411c7mD")).toBe(
      "https://www.bilibili.com/video/BV1xx411c7mD"
    );
  });

  it("不带协议的域名补全 https", () => {
    expect(extractShareUrl("复制到 xhslink.com/o/abc 打开看看")).toBe(
      "https://xhslink.com/o/abc"
    );
  });

  it("没有链接时返回空串", () => {
    expect(extractShareUrl("")).toBe("");
    expect(extractShareUrl("先复制一下，再到【小红书】打开查看笔记。")).toBe("");
  });
});
