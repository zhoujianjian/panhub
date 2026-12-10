/**
 * 极简二维码编码器（无第三方依赖，可直接在小程序 / H5 里运行）
 *
 * 范围：字节模式（UTF-8），版本 1-10，纠错等级 M。
 * 版本 10 的 M 级容量约 213 字节，足够放下普通链接与短文本。
 *
 * 说明：文件内不写 TS 类型标注，方便用 node 直接跑解码验证。
 */

/* ---------------- GF(256) 有限域 ---------------- */

const EXP = new Array(512);
const LOG = new Array(256);

(function initGf() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function gmul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function polyMul(a, b) {
  const out = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      out[i + j] ^= gmul(a[i], b[j]);
    }
  }
  return out;
}

function rsGenPoly(n) {
  let p = [1];
  for (let i = 0; i < n; i++) p = polyMul(p, [1, EXP[i]]);
  return p;
}

function rsEncode(data, ecLen) {
  const gen = rsGenPoly(ecLen);
  const buf = data.concat(new Array(ecLen).fill(0));
  for (let i = 0; i < data.length; i++) {
    const coef = buf[i];
    if (coef === 0) continue;
    for (let j = 0; j < gen.length; j++) {
      buf[i + j] ^= gmul(gen[j], coef);
    }
  }
  return buf.slice(data.length);
}

/* ---------------- 分块表（纠错等级 M，版本 1-10） ---------------- */
/** 每项为若干 [块数, 总码字数, 数据码字数] */
const RS_BLOCKS_M = [
  [[1, 26, 16]],
  [[1, 44, 28]],
  [[1, 70, 44]],
  [[2, 50, 32]],
  [[2, 67, 43]],
  [[4, 43, 27]],
  [[4, 49, 31]],
  [[2, 60, 38], [2, 61, 39]],
  [[3, 58, 36], [2, 59, 37]],
  [[4, 69, 43], [1, 70, 44]],
];

/** 纠错图形中心坐标（版本 1-10） */
const ALIGN_POS = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

const MAX_VERSION = 10;

function dataCodewords(version) {
  let sum = 0;
  for (const [count, , dc] of RS_BLOCKS_M[version - 1]) sum += count * dc;
  return sum;
}

function capacityBytes(version) {
  const lenBits = version >= 10 ? 16 : 8;
  return Math.floor((dataCodewords(version) * 8 - 4 - lenBits) / 8);
}

/* ---------------- UTF-8 ---------------- */

function utf8Bytes(str) {
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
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

/* ---------------- 数据码字 ---------------- */

function createDataCodewords(text, version) {
  const bytes = utf8Bytes(text);
  const totalBits = dataCodewords(version) * 8;
  const bits = [];

  const push = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  push(4, 4); // 字节模式
  push(bytes.length, version >= 10 ? 16 : 8);
  for (const b of bytes) push(b, 8);

  for (let i = 0; i < 4 && bits.length < totalBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const out = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    out.push(b);
  }

  let pad = 0;
  while (out.length < dataCodewords(version)) {
    out.push(pad % 2 === 0 ? 0xec : 0x11);
    pad++;
  }
  return out;
}

function createCodewords(text, version) {
  const data = createDataCodewords(text, version);
  const blocks = [];
  let offset = 0;

  for (const [count, total, dc] of RS_BLOCKS_M[version - 1]) {
    for (let i = 0; i < count; i++) {
      const d = data.slice(offset, offset + dc);
      offset += dc;
      blocks.push({ d, ec: rsEncode(d, total - dc) });
    }
  }

  const maxD = Math.max(...blocks.map((b) => b.d.length));
  const maxE = Math.max(...blocks.map((b) => b.ec.length));
  const out = [];

  for (let i = 0; i < maxD; i++) {
    for (const b of blocks) if (i < b.d.length) out.push(b.d[i]);
  }
  for (let i = 0; i < maxE; i++) {
    for (const b of blocks) if (i < b.ec.length) out.push(b.ec[i]);
  }
  return out;
}

/* ---------------- 矩阵构造 ---------------- */

const G15 = 0x537;
const G15_MASK = 0x5412;
const G18 = 0x1f25;

function bchDigit(v) {
  let d = 0;
  while (v !== 0) {
    d++;
    v >>>= 1;
  }
  return d;
}

function bchTypeInfo(data) {
  let d = data << 10;
  while (bchDigit(d) - bchDigit(G15) >= 0) {
    d ^= G15 << (bchDigit(d) - bchDigit(G15));
  }
  return ((data << 10) | d) ^ G15_MASK;
}

function bchTypeNumber(data) {
  let d = data << 12;
  while (bchDigit(d) - bchDigit(G18) >= 0) {
    d ^= G18 << (bchDigit(d) - bchDigit(G18));
  }
  return (data << 12) | d;
}

function maskFn(pattern, i, j) {
  switch (pattern) {
    case 0:
      return (i + j) % 2 === 0;
    case 1:
      return i % 2 === 0;
    case 2:
      return j % 3 === 0;
    case 3:
      return (i + j) % 3 === 0;
    case 4:
      return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
    case 5:
      return ((i * j) % 2) + ((i * j) % 3) === 0;
    case 6:
      return (((i * j) % 2) + ((i * j) % 3)) % 2 === 0;
    default:
      return (((i + j) % 2) + ((i * j) % 3)) % 2 === 0;
  }
}

function setupProbe(m, row, col, size) {
  for (let r = -1; r <= 7; r++) {
    if (row + r < 0 || row + r >= size) continue;
    for (let c = -1; c <= 7; c++) {
      if (col + c < 0 || col + c >= size) continue;
      m[row + r][col + c] =
        (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
        (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
        (r >= 2 && r <= 4 && c >= 2 && c <= 4);
    }
  }
}

function buildMatrix(version, codewords, mask) {
  const size = version * 4 + 17;
  const m = [];
  for (let i = 0; i < size; i++) m.push(new Array(size).fill(null));

  setupProbe(m, 0, 0, size);
  setupProbe(m, size - 7, 0, size);
  setupProbe(m, 0, size - 7, size);

  // 校正图形必须先于定位图形绘制：
  // 版本 7 起 (6,22)、(22,6) 这类位置不与探测图形重叠，若先画定位图形会被误判为已占用而漏画
  const pos = ALIGN_POS[version - 1];
  for (const row of pos) {
    for (const col of pos) {
      if (m[row][col] !== null) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          m[row + r][col + c] = r === -2 || r === 2 || c === -2 || c === 2 || (r === 0 && c === 0);
        }
      }
    }
  }

  // 定位图形
  for (let r = 8; r < size - 8; r++) {
    if (m[r][6] === null) m[r][6] = r % 2 === 0;
  }
  for (let c = 8; c < size - 8; c++) {
    if (m[6][c] === null) m[6][c] = c % 2 === 0;
  }

  // 版本信息（版本 7 及以上）
  if (version >= 7) {
    const bits = bchTypeNumber(version);
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >> i) & 1) === 1;
      m[Math.floor(i / 3)][(i % 3) + size - 8 - 3] = dark;
      m[(i % 3) + size - 8 - 3][Math.floor(i / 3)] = dark;
    }
  }

  // 格式信息（纠错等级 M → 0）
  const fmt = bchTypeInfo((0 << 3) | mask);
  for (let i = 0; i < 15; i++) {
    const dark = ((fmt >> i) & 1) === 1;
    if (i < 6) m[i][8] = dark;
    else if (i < 8) m[i + 1][8] = dark;
    else m[size - 15 + i][8] = dark;

    if (i < 8) m[8][size - i - 1] = dark;
    else if (i < 9) m[8][15 - i - 1 + 1] = dark;
    else m[8][15 - i - 1] = dark;
  }
  m[size - 8][8] = true;

  // 数据填充
  let inc = -1;
  let row = size - 1;
  let bitIndex = 7;
  let byteIndex = 0;

  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (;;) {
      for (let c = 0; c < 2; c++) {
        if (m[row][col - c] === null) {
          let dark = false;
          if (byteIndex < codewords.length) {
            dark = ((codewords[byteIndex] >>> bitIndex) & 1) === 1;
          }
          if (maskFn(mask, row, col - c)) dark = !dark;
          m[row][col - c] = dark;
          bitIndex--;
          if (bitIndex === -1) {
            byteIndex++;
            bitIndex = 7;
          }
        }
      }
      row += inc;
      if (row < 0 || row >= size) {
        row -= inc;
        inc = -inc;
        break;
      }
    }
  }

  return m;
}

/** 掩码惩罚分，分数越低越容易识别 */
function penalty(m) {
  const size = m.length;
  let score = 0;

  for (let i = 0; i < size; i++) {
    let runRow = 1;
    let runCol = 1;
    for (let j = 1; j < size; j++) {
      if (m[i][j] === m[i][j - 1]) runRow++;
      else runRow = 1;
      if (runRow === 5) score += 3;
      else if (runRow > 5) score += 1;

      if (m[j][i] === m[j - 1][i]) runCol++;
      else runCol = 1;
      if (runCol === 5) score += 3;
      else if (runCol > 5) score += 1;
    }
  }

  for (let i = 0; i < size - 1; i++) {
    for (let j = 0; j < size - 1; j++) {
      const v = m[i][j];
      if (v === m[i][j + 1] && v === m[i + 1][j] && v === m[i + 1][j + 1]) score += 3;
    }
  }

  const pattern = [true, false, true, true, true, false, true];
  const scan = (get) => {
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size - 6; j++) {
        let hit = true;
        for (let k = 0; k < 7; k++) {
          if (get(i, j + k) !== pattern[k]) {
            hit = false;
            break;
          }
        }
        if (!hit) continue;
        let before = true;
        let after = true;
        for (let k = 1; k <= 4; k++) {
          if (j - k >= 0 && get(i, j - k)) before = false;
          if (j + 6 + k < size && get(i, j + 6 + k)) after = false;
        }
        if (before || after) score += 40;
      }
    }
  };
  scan((i, j) => m[i][j]);
  scan((i, j) => m[j][i]);

  let dark = 0;
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) if (m[i][j]) dark++;
  }
  const ratio = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(ratio - 50) / 5) * 10;

  return score;
}

/**
 * 生成二维码点阵
 * @param {string} text 要编码的文本（UTF-8）
 * @returns {boolean[][]} 行优先的二维布尔数组，true 表示深色模块
 */
export function createQrMatrix(text) {
  const src = String(text == null ? "" : text);
  if (!src) throw new Error("内容不能为空");
  if (src.length > 1200) throw new Error("内容过长");

  let version = 1;
  const need = utf8Bytes(src).length;
  while (version <= MAX_VERSION && capacityBytes(version) < need) version++;
  if (version > MAX_VERSION) throw new Error("内容过长，请精简后再试");

  const codewords = createCodewords(src, version);

  let best = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const m = buildMatrix(version, codewords, mask);
    const s = penalty(m);
    if (s < bestScore) {
      bestScore = s;
      best = m;
    }
  }
  return best;
}

/** 生成 SVG 字符串，便于 H5 或调试时直接查看 */
export function createQrSvg(text, size) {
  const m = createQrMatrix(text);
  const n = m.length;
  const quiet = 4;
  const total = n + quiet * 2;
  const px = size || 240;
  let path = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (m[r][c]) path += `M${c + quiet} ${r + quiet}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}
