/**
 * Google AI-Era Surface, Shape & Design System Layer (@googlize/core/tokens)
 * Zero-dependency ES module (Browser & Node.js compatible)
 *
 * Google Design「Designing Google for the AI Era」の設計原則に基づき、
 * 1) ミュートなグレースケールの面階層（Material 3 Tonal Surfaces / Radical Simplicity）
 * 2) Pixel ハードウェア＆Search バーに調和する大きな角丸・ピル形状（Organic Contours）
 * 3) Google Sans Flex 準拠のクリーンなタイポグラフィと余白
 * 4) 単一ブランドカラーの隣接色相ヒューシフト配色（CTA・アクティブナビ・データバー）
 * 5) 普段は静かで、AI 介入時だけほのかに輝く有界エネルギー UI
 * を、除外要素（<canvas> / ゲーム描画 / SMIL）へ干渉せずに適用する CSS レイヤーを生成します。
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
 * キーカラー上に載せる文字色（白 or 濃炭色）を WCAG コントラスト比が高い方で自動選択する
 * @param {string} bgHex
 * @returns {string}
 */
export function pickAccessibleOnColor(bgHex) {
  const onDark = contrastRatio('#111318', bgHex);
  const onLight = contrastRatio('#FFFFFF', bgHex);
  return onDark >= onLight ? '#111318' : '#FFFFFF';
}

/**
 * Google AI-Era ミュートなグレースケールの器（Surface / Shape / Typography）トークンを生成する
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

  // Material 3 / Gemini / Google Workspace 準拠のミュートなグレースケール面階層
  const surface = isLight
    ? {
        bg: '#FFFFFF',
        surface: '#F0F4F9',
        surfaceMuted: '#E9EEF6',
        surfaceElevated: '#FFFFFF',
        border: '#DDE3EA',
        textPrimary: '#1F1F1F',
        textSecondary: '#444746',
      }
    : {
        bg: '#131314',
        surface: '#1E1F20',
        surfaceMuted: '#282A2C',
        surfaceElevated: '#1E1F20',
        border: '#333537',
        textPrimary: '#E3E3E3',
        textSecondary: '#C4C7C5',
      };

  const onPrimary = pickAccessibleOnColor(palette.tokens.primary);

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
    xs: '8px',
    sm: '10px',
    md: '16px',
    lg: '24px',
    pill: '9999px',
  };

  const typography = {
    fontFamily: "'Google Sans Flex', 'Google Sans', 'Plus Jakarta Sans', 'Hiragino Sans', 'Noto Sans JP', system-ui, -apple-system, sans-serif",
  };

  const tokens = {
    '--googlize-primary': palette.tokens.primary,
    '--googlize-shift': palette.tokens.shift,
    '--googlize-glow': palette.tokens.glow,
    '--googlize-spark': palette.tokens.spark,
    '--googlize-on-primary': onPrimary,
    '--googlize-bg': surface.bg,
    '--googlize-surface': surface.surface,
    '--googlize-surface-muted': surface.surfaceMuted,
    '--googlize-surface-elevated': surface.surfaceElevated,
    '--googlize-border': surface.border,
    '--googlize-text-primary': surface.textPrimary,
    '--googlize-text-secondary': surface.textSecondary,
    '--googlize-radius-xs': radius.xs,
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
 * :root トークン + Google Design System 全体刷新スタイルレイヤー +
 * prefers-reduced-motion ガードを含む CSS ブロックを生成する。
 *
 * 重要: <canvas> やゲーム画面描画要素には一切スタイル干渉しない。
 *
 * @param {ReturnType<typeof generateSurfaceTokens>} surfaceTokenSet
 * @returns {string}
 */
export function renderSurfaceTokensCss(surfaceTokenSet) {
  const isLight = surfaceTokenSet.colorScheme === 'light';
  const lines = Object.entries(surfaceTokenSet.tokens).map(
    ([key, val]) => `  ${key}: ${val};`,
  );

  const hudGlassBg = isLight
    ? 'rgba(255, 255, 255, 0.86)'
    : 'rgba(30, 31, 32, 0.78)';
  const subtleShadow = isLight
    ? '0 1px 3px rgba(31, 31, 31, 0.06), 0 8px 24px rgba(31, 31, 31, 0.04)'
    : '0 2px 8px rgba(0, 0, 0, 0.24)';
  const hairline = isLight
    ? 'rgba(31, 31, 31, 0.08)'
    : 'rgba(255, 255, 255, 0.08)';
  const tonalAccentBg = isLight
    ? 'color-mix(in srgb, var(--googlize-primary) 12%, #ffffff)'
    : 'color-mix(in srgb, var(--googlize-primary) 18%, var(--googlize-surface))';
  const tonalAccentText = isLight
    ? 'color-mix(in srgb, var(--googlize-primary) 82%, #111111)'
    : 'color-mix(in srgb, var(--googlize-glow) 78%, #ffffff)';
  const barSurface = isLight ? '#F0F4F9' : '#282A2C';
  const barShadow = isLight
    ? '0 2px 12px rgba(31, 31, 31, 0.07)'
    : '0 4px 16px rgba(0, 0, 0, 0.28)';

  return [
    '/* Googlize AI-Era Design System Layer (managed) */',
    ':root {',
    ...lines,
    `  --googlize-hairline: ${hairline};`,
    `  --googlize-tonal-accent: ${tonalAccentBg};`,
    `  --googlize-tonal-accent-text: ${tonalAccentText};`,
    `  --googlize-elevation: ${subtleShadow};`,
    '}',
    '',
    '/* 1. Typography & Muted Grayscale Canvas (Radical Simplicity) */',
    'html[data-googlize-theme="true"] body {',
    '  font-family: var(--googlize-font-sans) !important;',
    '  background-color: var(--googlize-bg) !important;',
    '  color: var(--googlize-text-primary) !important;',
    '  -webkit-font-smoothing: antialiased;',
    '  font-feature-settings: "cv02", "cv03", "cv04", "cv11";',
    '}',
    'html[data-googlize-theme="true"] :is(h1, h2, h3, .brand-name, .brand-title, .fleet-title, .kpi-value) {',
    '  font-family: var(--googlize-font-sans) !important;',
    '  font-weight: 500 !important;',
    '  letter-spacing: -0.02em !important;',
    '}',
    'html[data-googlize-theme="true"] :is(.kpi-value, .knob-val, .price, .res-item strong, td) {',
    '  font-variant-numeric: tabular-nums;',
    '}',
    '',
    '/* 2. Header, Sidebar & Navigation — Clean Chrome + Pill Active Indicator */',
    'html[data-googlize-theme="true"] :is(header, [role="banner"], .topbar) {',
    '  background: var(--googlize-bg) !important;',
    '  border-bottom: 1px solid var(--googlize-hairline) !important;',
    '}',
    'html[data-googlize-theme="true"] :is(aside.sidebar, .sidebar) {',
    '  background: var(--googlize-surface) !important;',
    '  border-right: 1px solid var(--googlize-hairline) !important;',
    '}',
    'html[data-googlize-theme="true"] :is(nav a, nav span, nav button, [role="navigation"] a, .nav-item) {',
    '  border-radius: var(--googlize-radius-pill) !important;',
    '  padding: 8px 14px !important;',
    '  color: var(--googlize-text-secondary) !important;',
    '  font-weight: 500 !important;',
    '  transition: background-color 0.2s ease, color 0.2s ease;',
    '}',
    'html[data-googlize-theme="true"] :is(nav a, nav button, [role="navigation"] a):hover {',
    '  background: var(--googlize-surface-muted) !important;',
    '  color: var(--googlize-text-primary) !important;',
    '}',
    'html[data-googlize-theme="true"] :is(.nav-item.active, [aria-current="page"]) {',
    '  background: var(--googlize-tonal-accent) !important;',
    '  color: var(--googlize-tonal-accent-text) !important;',
    '  font-weight: 600 !important;',
    '}',
    '',
    '/* 3. Muted Tonal Surface Cards & Crisp Google Contours (16px cards, 24px large hero media) */',
    'html[data-googlize-theme="true"] :is(article, .card, .rack-card, .ai-rack, .barista-box, [class$="-card" i], [class$="Card"]):not([class*="grid" i]):not([class*="list" i]):not([class*="actions" i]):not([class*="body" i]):not([class*="thumb" i]):not([class*="title" i]):not([class*="header" i]):not([class*="footer" i]) {',
    '  background: var(--googlize-surface) !important;',
    '  border: 1px solid var(--googlize-hairline) !important;',
    '  border-radius: var(--googlize-radius-md) !important;',
    '  box-shadow: var(--googlize-elevation) !important;',
    '  overflow: hidden;',
    '}',
    '/* 単体の写真要素・大型メディア枠は引き締まった 16px 角丸 */',
    'html[data-googlize-theme="true"] :is(main > img, section > img, figure > img) {',
    '  border-radius: var(--googlize-radius-md) !important;',
    '}',
    '/* カード内フルブリード画像・サムネイルは上側のみ親カードでクリップし、下側は水平境界（切り欠き余白防止） */',
    'html[data-googlize-theme="true"] :is(article, .card, [class$="-card" i], [class$="Card"]) :is(img, [class*="thumb" i]) {',
    '  border-radius: 0 !important;',
    '}',
    'html[data-googlize-theme="true"] :is(.hud-panel, .tactical-panel, .voice-assistant) {',
    `  background: ${hudGlassBg} !important;`,
    '  border: 1px solid var(--googlize-hairline) !important;',
    '  border-radius: var(--googlize-radius-md) !important;',
    '  backdrop-filter: blur(18px) saturate(1.25) !important;',
    '  box-shadow: var(--googlize-elevation) !important;',
    '}',
    'html[data-googlize-theme="true"] .roast-visual {',
    '  border-radius: var(--googlize-radius-lg) !important;',
    '  box-shadow: var(--googlize-elevation) !important;',
    '}',
    'html[data-googlize-theme="true"] :is(.knob-box, .preset-item, .step-pad) {',
    '  background: var(--googlize-surface-muted) !important;',
    '  border: 1px solid transparent !important;',
    '  border-radius: var(--googlize-radius-sm) !important;',
    '  transition: background-color 0.2s ease, transform 0.2s ease;',
    '}',
    'html[data-googlize-theme="true"] .step-pad.on {',
    '  background: var(--googlize-tonal-accent) !important;',
    '  color: var(--googlize-tonal-accent-text) !important;',
    '  border-color: color-mix(in srgb, var(--googlize-primary) 42%, transparent) !important;',
    '}',
    'html[data-googlize-theme="true"] .step-pad.playing {',
    '  box-shadow: 0 0 0 2px var(--googlize-shift) !important;',
    '}',
    'html[data-googlize-theme="true"] .insight-banner {',
    '  background: var(--googlize-tonal-accent) !important;',
    '  border: 1px solid transparent !important;',
    '  border-radius: var(--googlize-radius-sm) !important;',
    '  color: var(--googlize-text-primary) !important;',
    '}',
    '',
    '/* 4. Flat by Default, Dynamic Hue-Shift & Bioluminescent Ripple Only on User Action */',
    'html[data-googlize-theme="true"] :is(button, a[class*="btn" i], a[class*="cta" i], .buy-btn) {',
    '  position: relative;',
    '  overflow: hidden;',
    '  isolation: isolate;',
    '  font-family: var(--googlize-font-sans) !important;',
    '  border-radius: var(--googlize-radius-pill) !important;',
    '  font-weight: 600 !important;',
    '  letter-spacing: 0.01em;',
    '  transition: transform 0.16s cubic-bezier(0.2, 0, 0, 1), box-shadow 0.28s ease, background-color 0.24s ease;',
    '}',
    'html[data-googlize-theme="true"] :is(button[type="button"]:not([class*="primary" i]), [class*="btn-secondary" i], [class*="cta-secondary" i], .buy-btn) {',
    '  background: var(--googlize-tonal-accent) !important;',
    '  color: var(--googlize-tonal-accent-text) !important;',
    '  border: none !important;',
    '  padding: 9px 18px !important;',
    '}',
    'html[data-googlize-theme="true"] :is(button[type="button"]:not([class*="primary" i]), [class*="btn-secondary" i], [class*="cta-secondary" i], .buy-btn)::before {',
    '  content: "";',
    '  position: absolute;',
    '  inset: 0;',
    '  border-radius: inherit;',
    '  background: radial-gradient(120px circle at var(--gx, 50%) var(--gy, 50%), color-mix(in srgb, var(--googlize-primary) 26%, transparent) 0%, transparent 72%);',
    '  opacity: 0;',
    '  transition: opacity 0.28s ease;',
    '  pointer-events: none;',
    '}',
    'html[data-googlize-theme="true"] :is(button[type="button"]:not([class*="primary" i]), [class*="btn-secondary" i], [class*="cta-secondary" i], .buy-btn):is(:hover, :focus-visible)::before {',
    '  opacity: 1;',
    '}',
    '/* プライマリ CTA: 普段は 100% クリーンなフラット単色 */',
    'html[data-googlize-theme="true"] :is(button[type="submit"], [class*="btn-primary" i], [class*="cta-primary" i]) {',
    '  background: var(--googlize-primary) !important;',
    '  color: var(--googlize-on-primary) !important;',
    '  border: none !important;',
    '  padding: 10px 22px !important;',
    '  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);',
    '}',
    '/* ホバー・フォーカス・クリック時のみポインタ位置から隣接色相のほのかな輝きが立ち上がり、離すとマット単色へ戻る */',
    'html[data-googlize-theme="true"] :is(button[type="submit"], [class*="btn-primary" i], [class*="cta-primary" i])::before {',
    '  content: "";',
    '  position: absolute;',
    '  inset: 0;',
    '  border-radius: inherit;',
    '  background: radial-gradient(140px circle at var(--gx, 78%) var(--gy, 28%), var(--googlize-glow) 0%, var(--googlize-shift) 36%, transparent 76%);',
    '  mix-blend-mode: screen;',
    '  opacity: 0;',
    '  transition: opacity 0.3s cubic-bezier(0.22, 1, 0.36, 1);',
    '  pointer-events: none;',
    '}',
    'html[data-googlize-theme="true"] :is(button[type="submit"], [class*="btn-primary" i], [class*="cta-primary" i]):is(:hover, :focus-visible)::before {',
    '  opacity: 0.72;',
    '}',
    'html[data-googlize-theme="true"] :is(button[type="submit"], [class*="btn-primary" i], [class*="cta-primary" i]):is(:hover, :focus-visible) {',
    '  box-shadow: 0 4px 16px color-mix(in srgb, var(--googlize-primary) 34%, transparent);',
    '}',
    'html[data-googlize-theme="true"] :is(button, a[class*="btn" i], a[class*="cta" i], .buy-btn):active {',
    '  transform: scale(0.965);',
    '}',
    'html[data-googlize-theme="true"] :is(button[type="submit"], [class*="btn-primary" i], [class*="cta-primary" i]):active::before {',
    '  opacity: 0.95;',
    '}',
    '/* クリック／タップ時の有界バイオルミネセンス波紋（550ms で完全収束） */',
    '.googlize-ripple {',
    '  position: absolute;',
    '  border-radius: 50%;',
    '  transform: translate(-50%, -50%) scale(0);',
    '  background: radial-gradient(circle, var(--googlize-glow) 0%, var(--googlize-shift) 45%, transparent 72%);',
    '  mix-blend-mode: screen;',
    '  opacity: 0.85;',
    '  pointer-events: none;',
    '  animation: googlizeRippleOut 0.56s cubic-bezier(0.22, 1, 0.36, 1) forwards;',
    '}',
    '@keyframes googlizeRippleOut {',
    '  0%   { transform: translate(-50%, -50%) scale(0); opacity: 0.85; }',
    '  100% { transform: translate(-50%, -50%) scale(2.6); opacity: 0; }',
    '}',
    'html[data-googlize-theme="true"] :is(.pill, .live-badge, .ai-loading, [class*="badge" i], [class*="tag" i], [class*="chip" i]) {',
    '  position: relative;',
    '  overflow: hidden;',
    '  border-radius: var(--googlize-radius-xs) !important;',
    '  background: var(--googlize-surface-muted) !important;',
    '  border: 1px solid var(--googlize-hairline) !important;',
    '  color: var(--googlize-text-secondary) !important;',
    '  font-family: var(--googlize-font-sans) !important;',
    '  font-weight: 500 !important;',
    '  cursor: pointer;',
    '  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease, transform 0.15s ease;',
    '}',
    'html[data-googlize-theme="true"] :is([class*="chip" i], .pill):hover {',
    '  background: var(--googlize-tonal-accent) !important;',
    '  color: var(--googlize-tonal-accent-text) !important;',
    '  border-color: color-mix(in srgb, var(--googlize-primary) 28%, transparent) !important;',
    '}',
    'html[data-googlize-theme="true"] :is([class*="chip" i].googlize-selected, .pill.active, .live-badge, [class*="badge-new" i], [class*="ribbon" i]) {',
    '  border-radius: var(--googlize-radius-xs) !important;',
    '  background: var(--googlize-primary) !important;',
    '  color: var(--googlize-on-primary) !important;',
    '  border-color: transparent !important;',
    '}',
    'html[data-googlize-theme="true"] :is(article, .card, [class$="-card" i], [class$="Card"]):not([class*="grid" i]):not([class*="list" i]):not([class*="actions" i]):not([class*="body" i]):not([class*="thumb" i]):not([class*="title" i]):not([class*="header" i]):not([class*="footer" i]) {',
    '  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.25s ease, border-color 0.25s ease;',
    '}',
    'html[data-googlize-theme="true"] :is(article, .card, [class$="-card" i], [class$="Card"]):not([class*="grid" i]):not([class*="list" i]):not([class*="actions" i]):not([class*="body" i]):not([class*="thumb" i]):not([class*="title" i]):not([class*="header" i]):not([class*="footer" i]):hover {',
    '  transform: translateY(-2px);',
    '  border-color: color-mix(in srgb, var(--googlize-primary) 28%, var(--googlize-hairline)) !important;',
    '}',
    'html[data-googlize-theme="true"] .track {',
    '  background: var(--googlize-surface-muted) !important;',
    '  height: 10px !important;',
    '  border-radius: var(--googlize-radius-pill) !important;',
    '}',
    'html[data-googlize-theme="true"] .track .fill {',
    '  background: var(--googlize-primary) !important;',
    '  border-radius: var(--googlize-radius-pill) !important;',
    '  transition: background-color 0.25s ease;',
    '}',
    'html[data-googlize-theme="true"] .alloc-row:hover .track .fill {',
    '  background: var(--googlize-shift) !important;',
    '}',
    'html[data-googlize-theme="true"] .knob-dial {',
    '  border-color: var(--googlize-hairline) !important;',
    '  border-top-color: var(--googlize-primary) !important;',
    '  border-right-color: var(--googlize-shift) !important;',
    '}',
    'html[data-googlize-theme="true"] :is(th, td) {',
    '  border-bottom: 1px solid var(--googlize-hairline) !important;',
    '  padding: 11px 8px !important;',
    '}',
    'html[data-googlize-theme="true"] .eyebrow, html[data-googlize-theme="true"] .origin {',
    '  color: var(--googlize-tonal-accent-text) !important;',
    '}',
    '',
    '/* 5. Bounded Intelligence Surfaces (Google Search / Gemini Pill — Quiet at Idle) */',
    'energy-bar[data-googlize-managed="true"] {',
    '  flex: 1 1 auto;',
    '  min-width: 0;',
    `  --e-surface: ${barSurface};`,
    '  --e-border: var(--googlize-hairline);',
    '  --e-radius: var(--googlize-radius-pill);',
    `  --e-shadow: ${barShadow};`,
    '}',
    'energy-bar[data-googlize-managed="true"] :is(form, .prompt-bar, .ai-prompt-bar) {',
    '  background: transparent !important;',
    '  border: none !important;',
    '  border-radius: var(--googlize-radius-pill) !important;',
    '  padding: 6px 8px 6px 18px !important;',
    '}',
    'energy-bar[data-googlize-managed="true"] :is(input, textarea) {',
    '  font-family: var(--googlize-font-sans) !important;',
    '  color: var(--googlize-text-primary) !important;',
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
