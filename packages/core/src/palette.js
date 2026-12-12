/**
 * Google AI-Era Hue-Shifted Palette Engine (@googlize/core/palette)
 * Zero-dependency ES module (Browser & Node.js compatible)
 *
 * カラーパレットの 2 モード原則を実装します。
 *   - Mode 1: リファレンス準拠モード（デフォルト）
 *     元ロゴ／ブランドカラーをキーカラー（面積比 約 65-75%）に固定し、
 *     白混色のチョーク調を避けて隣接色相へヒューシフトさせた 4 層トークンを生成。
 *   - Mode 2: 自由テーマモード（theme 指定時）
 *     指定されたテーマ・ムードに応じて高彩度な隣接スペクトラム配色を自由に構築。
 */

export const REFERENCE_ANCHOR_PALETTES = {
  blue: {
    family: 'blue',
    name: 'Blue -> Periwinkle',
    primary: '#2B7FFF',
    shift: '#5BA4FF',
    glow: '#A8B5FF',
    spark: '#7B61FF', // 「1 + 1 = 3」加算発光色
  },
  red: {
    family: 'red',
    name: 'Red -> Coral Magenta',
    primary: '#FF2E3B',
    shift: '#FF2E63',
    glow: '#FF4D8D',
    spark: '#FF6B2B',
  },
  yellow: {
    family: 'yellow',
    name: 'Yellow -> Blush Pink',
    primary: '#FFCE0A',
    shift: '#FFDF6B',
    glow: '#FFC2E2',
    spark: '#FF7EA8',
  },
  green: {
    family: 'green',
    name: 'Green -> Mint Cyan',
    primary: '#0FBC5F',
    shift: '#1ED77A',
    glow: '#7EE8FA',
    spark: '#00D2FF',
  },
  violet: {
    family: 'violet',
    name: 'Violet -> Periwinkle Ice',
    primary: '#6E48FF',
    shift: '#8C7BFF',
    glow: '#A3C8FF',
    spark: '#B87BFF',
  },
  neutral: {
    family: 'neutral',
    name: 'Cool Slate -> Periwinkle Accent',
    primary: '#3C4252',
    shift: '#6C7A9C',
    glow: '#B5C4FF',
    spark: '#7B8DFF',
  },
  platform: {
    family: 'platform',
    name: '4-Color Google Platform Spectrum',
    primary: '#2B7FFF',
    shift: '#0FBC5F',
    glow: '#FFCE0A',
    spark: '#FF4B55',
  },
  rainbow: {
    family: 'rainbow',
    name: 'Google AI Mode Rainbow Wave',
    primary: '#4285F4',
    shift: '#34A853',
    glow: '#FBBC05',
    spark: '#EA4335',
    accentViolet: '#A142F4',
  },
};

const FREE_THEME_PRESETS = [
  {
    keywords: ['sunset', 'warm', 'solar', 'flame', 'fire', '夕焼け', '暖色', '太陽'],
    palette: {
      name: 'Free Theme: Sunset Energy',
      primary: '#FF4B3E',
      shift: '#FF8B18',
      glow: '#FFCE0A',
      spark: '#FF4D8D',
    },
  },
  {
    keywords: ['cosmic', 'space', 'aurora', 'prism', 'galaxy', 'night', '宇宙', 'オーロラ'],
    palette: {
      name: 'Free Theme: Cosmic Horizon',
      primary: '#6E48FF',
      shift: '#2B7FFF',
      glow: '#00D2FF',
      spark: '#B57BFF',
    },
  },
  {
    keywords: ['botanical', 'forest', 'eco', 'mint', 'nature', 'emerald', '森', '植物', '緑'],
    palette: {
      name: 'Free Theme: Botanical Glow',
      primary: '#0FBC5F',
      shift: '#2CE39B',
      glow: '#7EE8FA',
      spark: '#8BE22B',
    },
  },
  {
    keywords: ['ocean', 'cool', 'ice', 'sky', 'cyan', 'water', '海', '寒色', '空'],
    palette: {
      name: 'Free Theme: Electric Ocean',
      primary: '#1A93FF',
      shift: '#00C4E8',
      glow: '#A3E8FF',
      spark: '#7B61FF',
    },
  },
  {
    keywords: ['berry', 'magenta', 'creative', 'bloom', 'sakura', 'pink', '桜', 'ベリー'],
    palette: {
      name: 'Free Theme: Magenta Bloom',
      primary: '#FF2E63',
      shift: '#FF5A9D',
      glow: '#FFC2E2',
      spark: '#FF8B18',
    },
  },
  {
    keywords: ['platform', 'rainbow', 'google', 'spectrum', '4color', 'マルチ'],
    palette: {
      name: 'Free Theme: Platform Spectrum',
      primary: '#2B7FFF',
      shift: '#0FBC5F',
      glow: '#FFCE0A',
      spark: '#FF4B55',
    },
  },
];

/**
 * HEX 文字列を正規化（#RRGGBB 大文字）する
 * @param {string} hex
 * @returns {string|null}
 */
export function normalizeHex(hex) {
  if (typeof hex !== 'string') return null;
  const trimmed = hex.trim();
  const match = trimmed.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (!match) return null;
  let raw = match[1];
  if (raw.length === 3) {
    raw = raw.split('').map((c) => c + c).join('');
  }
  return `#${raw.toUpperCase()}`;
}

/**
 * HEX を RGB (0..255) に変換する
 * @param {string} hex
 * @returns {{ r: number, g: number, b: number }}
 */
export function hexToRgb(hex) {
  const norm = normalizeHex(hex) || '#2B7FFF';
  const num = parseInt(norm.slice(1), 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

/**
 * RGB (0..255) を HSL (h: 0..360, s: 0..100, l: 0..100) に変換する
 */
export function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

/**
 * HSL を #RRGGBB 形式に変換する
 */
export function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

/**
 * 指定 HEX がどの色相ファミリーに属するか判定する
 * @param {string} hex
 * @returns {'blue'|'red'|'yellow'|'green'|'violet'|'neutral'}
 */
export function classifyHueFamily(hex) {
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);
  if (s < 14 || l < 10 || l > 94) return 'neutral';
  if (h >= 330 || h < 22) return 'red';
  if (h >= 22 && h < 72) return 'yellow';
  if (h >= 72 && h < 175) return 'green';
  if (h >= 175 && h < 252) return 'blue';
  return 'violet';
}

/**
 * 任意のキーカラー（HEX）から、白混色を避けた隣接色相ヒューシフト 4 層トークンを導出する。
 * Google Design（Designing Google for the AI Era）の方向性に準拠：
 *   - 青 -> ペリウィンクル／シアン（+24〜+36°）
 *   - 赤 -> コーラルピンク／マゼンタ（-22〜-34°）
 *   - 黄 -> ピーチ／ブラッシュピンク（-28〜-45°）
 *   - 緑 -> ミント／スカイシアン（+28〜+42°）
 *   - 紫 -> ペリウィンクル／アイスブルー（-26°）
 *   - 無彩色 -> クールスレート＋ペリウィンクル発光アクセント
 *
 * @param {string} hex
 * @returns {{ primary: string, shift: string, glow: string, spark: string, family: string, anchorWeight: number, name: string }}
 */
export function deriveHueShiftedPalette(hex) {
  const norm = normalizeHex(hex) || '#2B7FFF';
  const family = classifyHueFamily(norm);

  if (family === 'neutral') {
    return {
      ...REFERENCE_ANCHOR_PALETTES.neutral,
      primary: norm,
      anchorWeight: 0.7,
      name: `Reference-Anchored Neutral (${norm})`,
    };
  }

  const { r, g, b } = hexToRgb(norm);
  const { h, s, l } = rgbToHsl(r, g, b);
  const baseSat = Math.max(s, 76);
  const baseLum = Math.max(44, Math.min(58, l));

  let shiftDeg = 28;
  let sparkDeg = -28;
  if (family === 'blue') {
    shiftDeg = 26; // ペリウィンクル方向
    sparkDeg = 42; // バイオレット加算発光
  } else if (family === 'red') {
    shiftDeg = -24; // コーラルマゼンタ方向
    sparkDeg = 22; // ウォームオレンジ発光
  } else if (family === 'yellow') {
    shiftDeg = -32; // ピーチ→ブラッシュピンク方向
    sparkDeg = -52; // ウォームピンク発光
  } else if (family === 'green') {
    shiftDeg = 34; // ミント→スカイシアン方向
    sparkDeg = 52; // アクアシアン発光
  } else if (family === 'violet') {
    shiftDeg = -26; // ペリウィンクル・アイスブルー方向
    sparkDeg = 24; // ルミナスバイオレット発光
  }

  return {
    family,
    name: `Reference-Anchored ${family.toUpperCase()} (${norm})`,
    primary: norm,
    shift: hslToHex(h + shiftDeg * 0.65, Math.min(98, baseSat + 6), Math.min(68, baseLum + 12)),
    glow: hslToHex(h + shiftDeg * 1.35, Math.min(96, baseSat + 4), Math.min(82, baseLum + 24)),
    spark: hslToHex(h + sparkDeg, Math.min(100, baseSat + 10), Math.min(66, baseLum + 10)),
    anchorWeight: 0.7, // 65–75% アンカー色維持原則
  };
}

/**
 * 任意のプライマリ色とユーザー指定の shift カラー（HEX）から、調和する 4 層パレットを構築する。
 * `googlize -p #HEX <PATH>` に対応。
 *
 * @param {string} primaryHex
 * @param {string} shiftHex
 */
export function deriveCustomShiftPalette(primaryHex, shiftHex) {
  const normPrimary = normalizeHex(primaryHex) || '#2B7FFF';
  const normShift = normalizeHex(shiftHex);
  if (!normShift) {
    throw new Error(`Invalid HEX shift color "${shiftHex}". Expected #RGB or #RRGGBB.`);
  }

  const pRgb = hexToRgb(normPrimary);
  const sRgb = hexToRgb(normShift);
  const pHsl = rgbToHsl(pRgb.r, pRgb.g, pRgb.b);
  const sHsl = rgbToHsl(sRgb.r, sRgb.g, sRgb.b);

  // shift カラーを明るく柔らかく拡張した glow と、primary と shift の中間加算発光色 spark を算出
  const glow = hslToHex(
    sHsl.h + 12,
    Math.min(98, Math.max(sHsl.s, 72)),
    Math.min(86, Math.max(sHsl.l + 18, 72)),
  );
  let deltaH = ((sHsl.h - pHsl.h + 540) % 360) - 180;
  const sparkHue = (pHsl.h + deltaH * 0.55 + 360) % 360;
  const spark = hslToHex(
    sparkHue,
    Math.min(100, Math.max(sHsl.s + 8, 82)),
    Math.min(68, Math.max(sHsl.l + 6, 56)),
  );

  return {
    family: classifyHueFamily(normPrimary),
    name: `Custom Shift (${normPrimary} -> ${normShift})`,
    primary: normPrimary,
    shift: normShift,
    glow,
    spark,
    anchorWeight: 0.7,
  };
}

/**
 * 静的アセット（SVG fill / CSS ブランド変数 / meta theme-color）から支配色（キーカラー）を自動抽出する。
 *
 * @param {Array<{ path: string, content?: string }>} files
 * @param {Array<{ path: string, classification?: string }>} [staticItems]
 * @returns {{ keyColor: string, source: string }}
 */
export function extractKeyColorFromFiles(files = [], staticItems = []) {
  const staticPathSet = new Set(staticItems.map((i) => i.path));
  const scores = new Map();
  const sources = new Map();

  const recordColor = (rawHex, weight, sourcePath) => {
    const norm = normalizeHex(rawHex);
    if (!norm) return;
    const family = classifyHueFamily(norm);
    // 無彩色は有彩色より低い優先度（ブランドロゴがモノクロの場合のフォールバック用）
    const chromaticFactor = family === 'neutral' ? 0.15 : 1.0;
    const prev = scores.get(norm) || 0;
    scores.set(norm, prev + weight * chromaticFactor);
    if (!sources.has(norm)) sources.set(norm, sourcePath);
  };

  for (const file of files) {
    const content = typeof file.content === 'string' ? file.content : '';
    if (!content) continue;
    const isStaticTarget = staticPathSet.size === 0 || staticPathSet.has(file.path);
    const isBrandFile = /(logo|icon|brand|favicon|mark)/i.test(file.path);

    // 1. CSS ブランドカラー変数（最優先）
    const cssVarRe = /--(brand|primary|accent|key)[-_]?(color)?\s*:\s*(#[0-9a-fA-F]{3,6})\b/gi;
    let m;
    while ((m = cssVarRe.exec(content)) !== null) {
      recordColor(m[3], 12, `${file.path} (--${m[1]})`);
    }

    // 2. HTML meta theme-color
    const metaRe = /<meta\b[^>]*name\s*=\s*["']theme-color["'][^>]*content\s*=\s*["'](#[0-9a-fA-F]{3,6})["']/gi;
    while ((m = metaRe.exec(content)) !== null) {
      recordColor(m[1], 10, `${file.path} (meta[theme-color])`);
    }

    // 3. SVG の fill / stroke / stop-color（特にブランドアイコン）
    if (/\.svg$/i.test(file.path) || (isStaticTarget && /<svg\b/i.test(content))) {
      const svgColorRe = /\b(fill|stroke|stop-color)\s*=\s*["'](#[0-9a-fA-F]{3,6})["']/gi;
      const baseWeight = isBrandFile ? 8 : 4;
      while ((m = svgColorRe.exec(content)) !== null) {
        recordColor(m[2], baseWeight, `${file.path} (SVG ${m[1]})`);
      }
    }
  }

  let bestColor = null;
  let bestScore = -1;
  for (const [hex, score] of scores.entries()) {
    if (score > bestScore || (score === bestScore && hex < bestColor)) {
      bestScore = score;
      bestColor = hex;
    }
  }

  if (bestColor) {
    return {
      keyColor: bestColor,
      source: sources.get(bestColor) || 'auto-extracted',
    };
  }

  return {
    keyColor: REFERENCE_ANCHOR_PALETTES.blue.primary,
    source: 'default-google-blue',
  };
}

/**
 * 自由テーマ文字列から決定論的にパレットを構築する（Mode 2）
 * @param {string} theme
 */
export function resolveFreeThemePalette(theme) {
  const lower = String(theme || '').toLowerCase();
  for (const preset of FREE_THEME_PRESETS) {
    if (preset.keywords.some((kw) => lower.includes(kw))) {
      return {
        ...preset.palette,
        family: classifyHueFamily(preset.palette.primary),
        anchorWeight: 0.68,
        paletteMode: 'free-theme',
        theme,
      };
    }
  }

  // 未知テーマでも決定論的に高彩度の隣接色相パレットを生成
  let hash = 0;
  for (let i = 0; i < lower.length; i++) {
    hash = (hash * 31 + lower.charCodeAt(i)) >>> 0;
  }
  const primaryHue = hash % 360;
  const primary = hslToHex(primaryHue, 86, 52);
  const derived = deriveHueShiftedPalette(primary);
  return {
    ...derived,
    name: `Free Theme: ${theme}`,
    paletteMode: 'free-theme',
    theme,
  };
}

/**
 * Stage 2: カラーパレット解決（2モード原則対応）
 *
 * @param {{
 *   keyColor?: string,
 *   theme?: string,
 *   files?: Array<{ path: string, content?: string }>,
 *   staticItems?: Array<object>,
 * }} options
 */
export function resolveDesignPalette(options = {}) {
  const {
    keyColor,
    shiftColor,
    rainbowWave = false,
    theme,
    files = [],
    staticItems = [],
  } = options;

  const isRainbow = Boolean(rainbowWave);
  let resolvedShiftColor = null;
  if (shiftColor !== undefined && shiftColor !== null && String(shiftColor).trim().length > 0) {
    resolvedShiftColor = normalizeHex(String(shiftColor));
    if (!resolvedShiftColor) {
      throw new Error(`Invalid HEX color "${shiftColor}". Expected #RGB or #RRGGBB.`);
    }
  }

  let base;
  // Mode 2: ユーザーが明示的にテーマを指定した場合は自由テーマモード
  if (theme && String(theme).trim().length > 0 && !keyColor) {
    const free = resolveFreeThemePalette(theme.trim());
    base = {
      paletteMode: 'free-theme',
      theme: theme.trim(),
      keyColor: free.primary,
      keyColorSource: `theme:${theme.trim()}`,
      anchorWeight: free.anchorWeight,
      tokens: {
        primary: free.primary,
        shift: free.shift,
        glow: free.glow,
        spark: free.spark,
      },
      family: free.family,
      name: free.name,
    };
  } else {
    // Mode 1: リファレンス準拠モード（デフォルト）
    let resolvedKeyColor = normalizeHex(keyColor);
    let keyColorSource = resolvedKeyColor ? 'explicit-key-color' : '';

    if (!resolvedKeyColor) {
      const extracted = extractKeyColorFromFiles(files, staticItems);
      resolvedKeyColor = extracted.keyColor;
      keyColorSource = extracted.source;
    }

    const derived = deriveHueShiftedPalette(resolvedKeyColor);
    base = {
      paletteMode: 'reference-anchored',
      theme: theme || null,
      keyColor: derived.primary,
      keyColorSource,
      anchorWeight: derived.anchorWeight,
      tokens: {
        primary: derived.primary,
        shift: derived.shift,
        glow: derived.glow,
        spark: derived.spark,
      },
      family: derived.family,
      name: derived.name,
    };
  }

  // `-p #HEX` 指定時: shift color を任意の色へ変更し、調和する glow / spark を再導出
  if (resolvedShiftColor) {
    const customShift = deriveCustomShiftPalette(base.keyColor, resolvedShiftColor);
    base = {
      ...base,
      paletteMode: base.paletteMode === 'free-theme' ? 'free-theme-custom-shift' : 'custom-shift',
      name: customShift.name,
      tokens: {
        primary: customShift.primary,
        shift: customShift.shift,
        glow: customShift.glow,
        spark: customShift.spark,
      },
    };
  }

  return {
    ...base,
    shiftColor: resolvedShiftColor,
    rainbowWave: isRainbow,
    energyPalette: isRainbow ? 'rainbow' : null,
  };
}

/**
 * 静的 SVG に対して Google AI 時代の 45 度ヒューシフトグラデーション＋「1 + 1 = 3」加算発光を適用する。
 * すでに `data-googlize-managed="true"` が存在する場合は一切変更しない（冪等性保証）。
 *
 * @param {string} svgContent
 * @param {{ tokens: { primary: string, shift: string, glow: string, spark: string }, keyColor?: string }} palette
 * @param {{ idPrefix?: string }} [options]
 * @returns {{ content: string, changed: boolean }}
 */
export function applyGradientToSvg(svgContent, palette, options = {}) {
  if (typeof svgContent !== 'string' || !/<svg\b/i.test(svgContent)) {
    return { content: svgContent, changed: false };
  }
  // 冪等性チェック：既に管理済みなら変更しない
  if (/data-googlize-managed\s*=\s*["']true["']/i.test(svgContent)) {
    return { content: svgContent, changed: false };
  }
  // SMIL アニメーション・スクリプト含む SVG は安全のため変更しない
  if (/<(animate|animateTransform|animateMotion|script)\b/i.test(svgContent)) {
    return { content: svgContent, changed: false };
  }

  const { primary, shift, glow, spark } = palette.tokens;
  const gradId = options.idPrefix ? `${options.idPrefix}-grad` : 'googlize-hue-grad';
  const bloomId = options.idPrefix ? `${options.idPrefix}-bloom` : 'googlize-spark-bloom';

  // アンカー色（primary）を 0%〜68% で維持しつつ隣接色相へシフトする 45 度グラデーション定義
  const defsBlock = [
    `<defs data-googlize-managed="true">`,
    `  <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `    <stop offset="0%" stop-color="${primary}" />`,
    `    <stop offset="68%" stop-color="${primary}" />`,
    `    <stop offset="86%" stop-color="${shift}" />`,
    `    <stop offset="100%" stop-color="${glow}" />`,
    `  </linearGradient>`,
    `  <radialGradient id="${bloomId}" cx="78%" cy="22%" r="60%">`,
    `    <stop offset="0%" stop-color="${spark}" stop-opacity="0.42" />`,
    `    <stop offset="100%" stop-color="${glow}" stop-opacity="0" />`,
    `  </radialGradient>`,
    `</defs>`,
  ].join('\n');

  let updated = svgContent.replace(
    /<svg\b([^>]*)>/i,
    (full, attrs) =>
      `<svg${attrs} data-googlize-managed="true" data-googlize-key-color="${primary}">\n${defsBlock}`,
  );

  // SVG 内に有彩色のブランド塗りが存在する場合、白・黒・極端な背景抜き色（カットアウト）は保持してシルエットを守る
  // ただし currentColor や var(...) はロゴ本体の単色指定としてグラデーション置換対象とする
  const fillMatches = Array.from(
    updated.matchAll(/\bfill\s*=\s*["'](?!none\b|transparent\b|url\()([^"']+)["']/gi),
  );
  const hasChromaticFill = fillMatches.some((m) => {
    const norm = normalizeHex(m[1]);
    return norm && classifyHueFamily(norm) !== 'neutral';
  });

  // 単色の fill 属性（fill="none" や url(...) 以外）をヒューシフトグラデーションへ置換
  let replacedFillCount = 0;
  updated = updated.replace(
    /\bfill\s*=\s*["'](?!none\b|transparent\b|url\()([^"']+)["']/gi,
    (full, colorVal) => {
      const trimmed = colorVal.trim();
      if (hasChromaticFill && !/^currentColor$/i.test(trimmed) && !/^var\(/i.test(trimmed)) {
        const norm = normalizeHex(trimmed);
        if (norm && classifyHueFamily(norm) === 'neutral') {
          return full;
        }
      }
      replacedFillCount++;
      return `fill="url(#${gradId})"`;
    },
  );

  // fill 指定が一切ない図形要素があればデフォルト fill としてグラデーションを適用
  if (replacedFillCount === 0) {
    updated = updated.replace(
      /<(path|circle|rect|polygon|ellipse)\b((?![^>]*\bfill=)[^>]*)(\/?)>/i,
      `<$1$2 fill="url(#${gradId})"$3>`,
    );
  }

  return {
    content: updated,
    changed: updated !== svgContent,
  };
}
