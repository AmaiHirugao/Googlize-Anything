/**
 * Muted Grayscale Surface & Shape Token Engine (@googlize/core/tokens)
 * Zero-dependency ES module (Browser & Node.js compatible)
 *
 * Google Design「Designing Google for the AI Era」の設計原則に基づき、
 * 動的エネルギーが際立つ「ミュートなグレースケールの器（Surface / Radius / Typography）」を
 * CSS カスタムプロパティ（:root）として生成します。
 * すべてのテキスト／背景ペアで WCAG 2.1 AA（4.5:1 以上）のコントラスト比を保証します。
 */

import { hexToRgb } from './palette.js';

/**
 * WCAG 2.1 の相対輝度（0..1）を計算する
 * @param {string} hex
 * @returns {number}
 */
export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * 2 色間の WCAG 2.1 コントラスト比（1..21）を計算する
 * @param {string} hexA
 * @param {string} hexB
 * @returns {number}
 */
export function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * ミュートなグレースケールの器（Surface / Radius / Typography）トークンを生成する
 *
 * @param {{
 *   palette: { tokens: { primary: string, shift: string, glow: string, spark: string } },
 *   colorScheme?: 'dark' | 'light',
 *   mode?: 'utility' | 'dialogue',
 * }} options
 */
export function generateSurfaceTokens(options) {
  const { palette, colorScheme = 'dark', mode = 'utility' } = options;
  const isLight = colorScheme === 'light';

  const surface = isLight
    ? {
        bg: '#F8F9FA',
        surface: '#FFFFFF',
        surfaceMuted: '#F1F3F4',
        border: '#DADCE0',
        textPrimary: '#1F1F1F',
        textSecondary: '#444746',
      }
    : {
        bg: '#0E1014',
        surface: '#14171F',
        surfaceMuted: '#1B1F2A',
        border: '#2C313D',
        textPrimary: '#F1F3F4',
        textSecondary: '#BDC1C6',
      };

  // 文字コントラスト比（4.5:1 以上）の自動検証
  const primaryOnBg = contrastRatio(surface.textPrimary, surface.bg);
  const primaryOnSurface = contrastRatio(surface.textPrimary, surface.surface);
  const secondaryOnSurface = contrastRatio(surface.textSecondary, surface.surface);

  const contrastCheck = {
    primaryOnBg,
    primaryOnSurface,
    secondaryOnSurface,
    meetsAA: primaryOnBg >= 4.5 && primaryOnSurface >= 4.5 && secondaryOnSurface >= 4.5,
  };

  const radius = {
    sm: '12px',
    md: '18px',
    lg: '24px',
    pill: '9999px',
  };

  const typography = {
    fontFamily: "'Google Sans Flex', 'Google Sans', 'Inter', system-ui, -apple-system, sans-serif",
  };

  const tokens = {
    '--googlize-primary': palette.tokens.primary,
    '--googlize-shift': palette.tokens.shift,
    '--googlize-glow': palette.tokens.glow,
    '--googlize-spark': palette.tokens.spark,
    '--googlize-bg': surface.bg,
    '--googlize-surface': surface.surface,
    '--googlize-surface-muted': surface.surfaceMuted,
    '--googlize-border': surface.border,
    '--googlize-text-primary': surface.textPrimary,
    '--googlize-text-secondary': surface.textSecondary,
    '--googlize-radius-sm': radius.sm,
    '--googlize-radius-md': radius.md,
    '--googlize-radius-lg': radius.lg,
    '--googlize-radius-pill': radius.pill,
    '--googlize-font-sans': typography.fontFamily,
    '--googlize-mode': mode,
  };

  return {
    colorScheme,
    mode,
    surface,
    radius,
    typography,
    contrastCheck,
    tokens,
  };
}

/**
 * :root CSS カスタムプロパティと prefers-reduced-motion ガードを含む CSS ブロックを生成する
 *
 * @param {ReturnType<typeof generateSurfaceTokens>} surfaceTokenSet
 * @returns {string}
 */
export function renderSurfaceTokensCss(surfaceTokenSet) {
  const lines = Object.entries(surfaceTokenSet.tokens).map(
    ([key, val]) => `  ${key}: ${val};`,
  );

  return [
    '/* Googlize AI-Era Surface & Energy Tokens (managed) */',
    ':root {',
    ...lines,
    '}',
    '',
    'energy-bar[data-googlize-managed="true"] {',
    '  flex: 1 1 auto;',
    '  min-width: 0;',
    '  --e-surface: var(--googlize-surface);',
    '  --e-border: var(--googlize-border);',
    '  --e-radius: var(--googlize-radius-lg);',
    '}',
    '',
    '@media (prefers-reduced-motion: reduce) {',
    '  [data-googlize-managed="true"],',
    '  [data-googlize-managed="true"] * {',
    '    animation-duration: 0.001ms !important;',
    '    animation-iteration-count: 1 !important;',
    '    transition-duration: 0.001ms !important;',
    '  }',
    '}',
  ].join('\n');
}
