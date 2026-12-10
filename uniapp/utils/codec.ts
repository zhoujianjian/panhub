/**
 * 编码工具：UTF-8 / Base64 互转（无第三方依赖，小程序与 H5 通用）
 *
 * 小程序环境没有 btoa / atob，也没有 Buffer，所以这里手写实现。
 * 文件内不写 TS 类型标注，便于用 node 直接对照 Buffer 校验。
 */

const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_LOOKUP = (() => {
  const map = {};
  for (let i = 0; i < B64_CHARS.length; i++) map[B64_CHARS[i]] = i;
  // 兼容 URL 安全的 base64
  map["-"] = 62;
  map["_"] = 63;
  return map;
})();

/** 字符串 → UTF-8 字节数组 */
export function utf8ToBytes(str) {
  const s = String(str == null ? "" : str);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let code = s.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < s.length) {
      const next = s.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = ((code - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
        i++;
      }
    }
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }
  return out;
}

/** UTF-8 字节数组 → 字符串（非法字节用替换符占位，避免抛错卡住页面） */
export function bytesToUtf8(bytes) {
  const arr = bytes || [];
  let out = "";
  let i = 0;
  while (i < arr.length) {
    const b = arr[i];
    let code = -1;
    let need = 0;
    if (b < 0x80) {
      code = b;
      need = 0;
    } else if (b >= 0xc0 && b < 0xe0) {
      code = b & 0x1f;
      need = 1;
    } else if (b >= 0xe0 && b < 0xf0) {
      code = b & 0x0f;
      need = 2;
    } else if (b >= 0xf0 && b < 0xf8) {
      code = b & 0x07;
      need = 3;
    }

    if (code === -1) {
      out += "\ufffd";
      i++;
      continue;
    }
    if (need > 0 && i + need >= arr.length) {
      out += "\ufffd";
      break;
    }
    let ok = true;
    for (let k = 1; k <= need; k++) {
      const nb = arr[i + k];
      if (nb === undefined || (nb & 0xc0) !== 0x80) {
        ok = false;
        break;
      }
      code = (code << 6) | (nb & 0x3f);
    }
    if (!ok) {
      out += "\ufffd";
      i++;
      continue;
    }
    if (code > 0xffff) {
      const c = code - 0x10000;
      out += String.fromCharCode(0xd800 + (c >> 10), 0xdc00 + (c & 0x3ff));
    } else {
      out += String.fromCharCode(code);
    }
    i += need + 1;
  }
  return out;
}

/** UTF-8 文本 → Base64 */
export function base64Encode(text) {
  const bytes = utf8ToBytes(text);
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 0x03) << 4) | ((b1 === undefined ? 0 : b1) >> 4)];
    out += b1 === undefined ? "=" : B64_CHARS[((b1 & 0x0f) << 2) | ((b2 === undefined ? 0 : b2) >> 6)];
    out += b2 === undefined ? "=" : B64_CHARS[b2 & 0x3f];
  }
  return out;
}

/** Base64 → UTF-8 文本（非法字符会被忽略，长度不合法时抛错） */
export function base64Decode(text) {
  const s = String(text == null ? "" : text).replace(/\s+/g, "");
  const clean = s.replace(/=+$/, "");
  if (clean.length % 4 === 1) throw new Error("Base64 长度不合法");

  const bytes = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < clean.length; i++) {
    const v = B64_LOOKUP[clean[i]];
    if (v === undefined) throw new Error(`包含非法字符：${clean[i]}`);
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return bytesToUtf8(bytes);
}

/** 字节数格式化成 B / KB / MB */
export function formatBytes(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return "0 B";
  if (v < 1024) return `${Math.round(v)} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / 1024 / 1024).toFixed(2)} MB`;
}
