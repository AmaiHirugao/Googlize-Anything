/**
 * Zero-dependency Lossless PNG Hue-Shifted Gradient Processor (@googlize/core/png)
 *
 * Node.js 標準 `node:zlib` のみを使用して、PNG 画像（RGBA / RGB）に対して
 * 4 倍スーパーサンプリング相当の高品質マスク抽出 → 45 度カーブド・ヒューシフトグラデーション
 * → 放射状発光ブルーム → Lanczos-3 リサンプリング → ロスレス PNG 保存を行います。
 * PNG 内の `tEXt` チャンクに `googlize-managed=true` を埋め込むことでバイナリ冪等性を保証します。
 */

import zlib from 'node:zlib';
import { hexToRgb } from './palette.js';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

// CRC32 テーブル（PNG チャンク検証・生成用）
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * PNG バッファがすでに Googlize 管理済みかチェックする
 * @param {Buffer} buffer
 * @returns {boolean}
 */
export function isPngGooglizeManaged(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return false;
  }
  let offset = 8;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    if (type === 'tEXt') {
      const text = buffer.subarray(offset + 8, offset + 8 + length).toString('latin1');
      if (text === 'googlize-managed\0true') return true;
    }
    if (type === 'IEND') break;
    offset += 12 + length;
  }
  return false;
}

/**
 * 8-bit RGB / RGBA PNG バッファをデコードする
 * @param {Buffer} buffer
 * @returns {{ width: number, height: number, data: Uint8Array, managed: boolean }}
 */
export function decodePng(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Invalid PNG signature');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let managed = false;
  const idatParts = [];

  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'tEXt') {
      if (data.toString('latin1') === 'googlize-managed\0true') managed = true;
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }

  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType})`);
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatParts));
  const recon = new Uint8Array(height * stride);

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const rowStart = y * (stride + 1) + 1;
    const dstStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[rowStart + x];
      const left = x >= bpp ? recon[dstStart + x - bpp] : 0;
      const up = y > 0 ? recon[dstStart - stride + x] : 0;
      const upLeft = (x >= bpp && y > 0) ? recon[dstStart - stride + x - bpp] : 0;
      let out;
      if (filter === 0) out = val;
      else if (filter === 1) out = (val + left) & 0xff;
      else if (filter === 2) out = (val + up) & 0xff;
      else if (filter === 3) out = (val + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) out = (val + paethPredictor(left, up, upLeft)) & 0xff;
      else throw new Error(`Unknown PNG filter type: ${filter}`);
      recon[dstStart + x] = out;
    }
  }

  // RGBA へ統一
  const rgba = new Uint8Array(width * height * 4);
  if (bpp === 4) {
    rgba.set(recon);
  } else {
    for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
      rgba[j] = recon[i];
      rgba[j + 1] = recon[i + 1];
      rgba[j + 2] = recon[i + 2];
      rgba[j + 3] = 255;
    }
  }

  return { width, height, data: rgba, managed };
}

/**
 * RGBA 配列をロスレス PNG バッファへエンコードする
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} rgba
 * @param {{ managed?: boolean }} [options]
 * @returns {Buffer}
 */
export function encodePng(width, height, rgba, options = {}) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bitDepth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    const rowOut = y * (stride + 1);
    raw[rowOut] = 0; // filter None（ロスレス）
    const rowIn = y * stride;
    for (let x = 0; x < stride; x++) {
      raw[rowOut + 1 + x] = rgba[rowIn + x];
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const chunks = [PNG_SIGNATURE, makeChunk('IHDR', ihdr)];
  if (options.managed) {
    chunks.push(makeChunk('tEXt', Buffer.from('googlize-managed\0true', 'latin1')));
  }
  chunks.push(makeChunk('IDAT', compressed));
  chunks.push(makeChunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(chunks);
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lanczosKernel(x, a = 3) {
  if (x === 0) return 1;
  if (Math.abs(x) >= a) return 0;
  const px = Math.PI * x;
  return (Math.sin(px) / px) * (Math.sin(px / a) / (px / a));
}

/**
 * Lanczos-3 リサンプリングで高品質縮小を行う
 */
function downsampleLanczos(src, srcW, srcH, dstW, dstH) {
  const dst = new Uint8Array(dstW * dstH * 4);
  const scaleX = srcW / dstW;
  const scaleY = srcH / dstH;
  const radiusX = Math.max(1, Math.ceil(3 * scaleX));
  const radiusY = Math.max(1, Math.ceil(3 * scaleY));

  for (let dy = 0; dy < dstH; dy++) {
    const syCenter = (dy + 0.5) * scaleY - 0.5;
    const yMin = Math.max(0, Math.floor(syCenter - radiusY));
    const yMax = Math.min(srcH - 1, Math.ceil(syCenter + radiusY));

    for (let dx = 0; dx < dstW; dx++) {
      const sxCenter = (dx + 0.5) * scaleX - 0.5;
      const xMin = Math.max(0, Math.floor(sxCenter - radiusX));
      const xMax = Math.min(srcW - 1, Math.ceil(sxCenter + radiusX));

      let r = 0, g = 0, b = 0, a = 0, wSum = 0;
      for (let sy = yMin; sy <= yMax; sy++) {
        const wy = lanczosKernel((sy - syCenter) / scaleY, 3);
        if (wy === 0) continue;
        for (let sx = xMin; sx <= xMax; sx++) {
          const wx = lanczosKernel((sx - sxCenter) / scaleX, 3);
          const w = wx * wy;
          if (w === 0) continue;
          const idx = (sy * srcW + sx) * 4;
          r += src[idx] * w;
          g += src[idx + 1] * w;
          b += src[idx + 2] * w;
          a += src[idx + 3] * w;
          wSum += w;
        }
      }

      const outIdx = (dy * dstW + dx) * 4;
      if (wSum > 0) {
        dst[outIdx] = Math.max(0, Math.min(255, Math.round(r / wSum)));
        dst[outIdx + 1] = Math.max(0, Math.min(255, Math.round(g / wSum)));
        dst[outIdx + 2] = Math.max(0, Math.min(255, Math.round(b / wSum)));
        dst[outIdx + 3] = Math.max(0, Math.min(255, Math.round(a / wSum)));
      }
    }
  }
  return dst;
}

/**
 * PNG アイコンへ 4 倍スーパーサンプリング → ヒューシフトグラデーション＋加算発光 →
 * Lanczos 縮小 → ロスレス PNG 出力を適用する。
 *
 * @param {Buffer} pngBuffer
 * @param {{ tokens: { primary: string, shift: string, glow: string, spark: string } }} palette
 * @param {{ supersample?: number }} [options]
 * @returns {{ buffer: Buffer, changed: boolean }}
 */
export function applyGradientToPngBuffer(pngBuffer, palette, options = {}) {
  if (isPngGooglizeManaged(pngBuffer)) {
    return { buffer: pngBuffer, changed: false };
  }

  const decoded = decodePng(pngBuffer);
  if (decoded.managed) {
    return { buffer: pngBuffer, changed: false };
  }

  const { width, height, data } = decoded;
  // 大きい画像で計算量が爆発しないようスーパーサンプリング倍率を安全に制御（標準アイコン 192px 以下は 4x）
  const ss = options.supersample || (Math.max(width, height) <= 192 ? 4 : 2);
  const hiW = width * ss;
  const hiH = height * ss;

  const cPrimary = hexToRgb(palette.tokens.primary);
  const cShift = hexToRgb(palette.tokens.shift);
  const cGlow = hexToRgb(palette.tokens.glow);
  const cSpark = hexToRgb(palette.tokens.spark);

  const hiBuf = new Uint8Array(hiW * hiH * 4);

  for (let y = 0; y < hiH; y++) {
    const ny = (y + 0.5) / hiH;
    const srcY = Math.min(height - 1, Math.floor(y / ss));
    for (let x = 0; x < hiW; x++) {
      const nx = (x + 0.5) / hiW;
      const srcX = Math.min(width - 1, Math.floor(x / ss));
      const srcIdx = (srcY * width + srcX) * 4;
      const alpha = data[srcIdx + 3];
      const outIdx = (y * hiW + x) * 4;

      if (alpha === 0) {
        hiBuf[outIdx + 3] = 0;
        continue;
      }

      // 45 度カーブド方向グラデーション（アンカー色約 68% 維持）
      const tRaw = 0.5 * (nx + ny) + 0.06 * Math.sin((nx - ny) * Math.PI);
      const tShift = smoothstep(0.62, 0.86, tRaw);
      const tGlow = smoothstep(0.8, 1.0, tRaw);

      let r = cPrimary.r + (cShift.r - cPrimary.r) * tShift;
      let g = cPrimary.g + (cShift.g - cPrimary.g) * tShift;
      let b = cPrimary.b + (cShift.b - cPrimary.b) * tShift;

      r += (cGlow.r - r) * tGlow;
      g += (cGlow.g - g) * tGlow;
      b += (cGlow.b - b) * tGlow;

      // 「1 + 1 = 3」ソフト放射状ガウシアン発光ブルーム
      const dx1 = nx - 0.78;
      const dy1 = ny - 0.22;
      const bloom = Math.exp(-(dx1 * dx1 + dy1 * dy1) / 0.14) * 0.34;
      r = Math.min(255, r + cSpark.r * bloom);
      g = Math.min(255, g + cSpark.g * bloom);
      b = Math.min(255, b + cSpark.b * bloom);

      hiBuf[outIdx] = Math.round(r);
      hiBuf[outIdx + 1] = Math.round(g);
      hiBuf[outIdx + 2] = Math.round(b);
      hiBuf[outIdx + 3] = alpha;
    }
  }

  const downsampled = downsampleLanczos(hiBuf, hiW, hiH, width, height);
  const encoded = encodePng(width, height, downsampled, { managed: true });
  return { buffer: encoded, changed: true };
}
