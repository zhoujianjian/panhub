/**
 * 从任意分享文案里提取可解析的链接。
 *
 * 用户复制到的往往是整段口令（中文引导语 + 短链 + 后缀说明），
 * 直接把整段文本当 URL 送进解析接口会失败；这里统一抽出一个干净链接。
 */
export function extractShareUrl(text: string): string {
  const raw = String(text == null ? "" : text).trim();
  if (!raw) return "";

  // 1) 带协议的链接：截到空白 / 中文 / 常见包裹标点为止
  const withProtocol = raw.match(/https?:\/\/[^\s\u4e00-\u9fff"'`<>【】（）()]+/i);
  if (withProtocol) return trimTail(withProtocol[0]);

  // 2) 不带协议的域名，例如 xhslink.com/o/xxx、v.douyin.com/xxx
  const bare = raw.match(
    /(?:^|[\s(（【\["'])([a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s\u4e00-\u9fff"'`<>【】（）()]*)?)/i
  );
  if (bare) return "https://" + trimTail(bare[1]);

  return "";
}

/** 去掉链接尾部粘连的中文标点，例如 "…/abc。""…/abc】" */
function trimTail(url: string): string {
  return url.replace(/[，。！？；、,.!?;:）)\]】>»"'`]+$/g, "");
}
