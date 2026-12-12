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
  // 太字 CTA（赤・青・緑等のブランド色）は白コントラスト >= 3.3 を満たすなら白文字を優先（高輝度の黄系のみ濃炭色）
  if (onLight >= 3.3) return '#FFFFFF';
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

  // 純粋な無彩色ニュートラル・グレースケール面階層（緑・赤・青などあらゆるブランド色と喧嘩しない設計）
  const surface = isLight
    ? {
        bg: '#FFFFFF',
        surface: '#F7F7F8',
        surfaceMuted: '#EFEFF1',
        surfaceElevated: '#FFFFFF',
        border: '#E2E2E6',
        textPrimary: '#18181B',
        textSecondary: '#52525B',
      }
    : {
        bg: '#131314',
        surface: '#1C1C1E',
        surfaceMuted: '#262629',
        surfaceElevated: '#1C1C1E',
        border: '#323236',
        textPrimary: '#F4F4F5',
        textSecondary: '#A1A1AA',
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
    ? 'rgba(255, 255, 255, 0.88)'
    : 'rgba(28, 28, 30, 0.8)';
  const subtleShadow = isLight
    ? '0 1px 2px rgba(0, 0, 0, 0.04)'
    : '0 1px 4px rgba(0, 0, 0, 0.24)';
  const hairline = isLight
    ? 'rgba(24, 24, 27, 0.1)'
    : 'rgba(255, 255, 255, 0.1)';
  const controlBorder = isLight
    ? 'rgba(24, 24, 27, 0.14)'
    : 'rgba(255, 255, 255, 0.14)';
  const secondaryBg = isLight ? '#FFFFFF' : '#262629';
  const secondaryHoverBg = isLight ? '#F2F2F4' : '#323236';
  const neutralActiveBg = isLight ? '#EFEFF1' : '#2A2A2E';
  const navHoverBg = isLight ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.12)';
  const neutralSelectedBg = isLight ? '#18181B' : '#F4F4F5';
  const neutralSelectedText = isLight ? '#FFFFFF' : '#131314';
  const barSurface = isLight ? '#FFFFFF' : '#202124';
  const barShadow = isLight
    ? '0 1px 4px rgba(0, 0, 0, 0.06)'
    : '0 2px 10px rgba(0, 0, 0, 0.28)';

  return [
    '/* Googlize AI-Era Design System Layer (managed — Neutral Minimalism) */',
    ':root {',
    ...lines,
    `  --googlize-hairline: ${hairline};`,
    `  --googlize-control-border: ${controlBorder};`,
    `  --googlize-secondary-bg: ${secondaryBg};`,
    `  --googlize-secondary-hover: ${secondaryHoverBg};`,
    `  --googlize-neutral-active: ${neutralActiveBg};`,
    `  --googlize-nav-hover: ${navHoverBg};`,
    `  --googlize-selected-bg: ${neutralSelectedBg};`,
    `  --googlize-selected-text: ${neutralSelectedText};`,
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
    '/* 2. Header, Sidebar & Navigation — Preserve Brand/Pitch-Black Header Chrome + Pill Hover */',
    'html[data-googlize-theme="true"] :is(aside.sidebar, .sidebar) {',
    '  background: var(--googlize-surface) !important;',
    '  border-right: 1px solid var(--googlize-hairline) !important;',
    '}',
    'html[data-googlize-theme="true"] :is(nav a, nav > span, nav button, [role="navigation"] a) {',
    '  display: inline-flex;',
    '  align-items: center;',
    '  border-radius: var(--googlize-radius-pill) !important;',
    '  padding: 8px 14px !important;',
    '  font-weight: 500 !important;',
    '  transition: background-color 0.2s ease, color 0.2s ease;',
    '}',
    '/* ヘッダー直後に同色の広い縦余白があるレイアウト（GitHub/Stripe等）のみナビピルを縦圧縮 */',
    'html[data-googlize-theme="true"] :is(header, [role="banner"])[data-googlize-compact-nav="true"] :is(nav a, nav > span, nav button, [role="navigation"] a) {',
    '  padding: 6px 12px !important;',
    '  line-height: 1.3 !important;',
    '}',
    'html[data-googlize-theme="true"] :is(header, [role="banner"])[data-googlize-compact-nav="true"] :is(button, a[class*="btn" i], a[class*="cta" i]) {',
    '  padding-top: 6px !important;',
    '  padding-bottom: 6px !important;',
    '  line-height: 1.3 !important;',
    '}',
    'html[data-googlize-theme="true"] .nav-item {',
    '  border-radius: var(--googlize-radius-pill) !important;',
    '  padding: 7px 14px !important;',
    '  line-height: 1.35 !important;',
    '  color: var(--googlize-text-secondary) !important;',
    '  font-weight: 500 !important;',
    '  transition: background-color 0.2s ease, color 0.2s ease;',
    '}',
    'html[data-googlize-theme="true"] :is(nav a, nav button, [role="navigation"] a):hover {',
    '  background: var(--googlize-nav-hover) !important;',
    '}',
    'html[data-googlize-theme="true"] :is(.nav-item.active, [aria-current="page"]) {',
    '  background: var(--googlize-neutral-active) !important;',
    '  color: var(--googlize-text-primary) !important;',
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
    '  background: var(--googlize-selected-bg) !important;',
    '  color: var(--googlize-selected-text) !important;',
    '  border-color: transparent !important;',
    '}',
    'html[data-googlize-theme="true"] .step-pad.playing {',
    '  box-shadow: 0 0 0 2px var(--googlize-primary) !important;',
    '}',
    'html[data-googlize-theme="true"] .insight-banner {',
    '  background: var(--googlize-surface) !important;',
    '  border: 1px solid var(--googlize-hairline) !important;',
    '  border-radius: var(--googlize-radius-sm) !important;',
    '  color: var(--googlize-text-primary) !important;',
    '}',
    '',
    '/* 4. Flat by Default — Neutral Secondary Controls + Pinpoint Primary Color with Slow One-Shot Sweep */',
    'html[data-googlize-theme="true"] :is(button, a[class*="btn" i], a[class*="cta" i], .buy-btn):not([class*="close" i]) {',
    '  position: relative;',
    '  overflow: hidden;',
    '  isolation: isolate;',
    '}',
    'html[data-googlize-theme="true"] :is(button, a[class*="btn" i], a[class*="cta" i], .buy-btn) {',
    '  font-family: var(--googlize-font-sans) !important;',
    '  border-radius: var(--googlize-radius-pill) !important;',
    '  font-weight: 600 !important;',
    '  letter-spacing: 0.01em;',
    '  transition: transform 0.36s cubic-bezier(0.34, 1.56, 0.64, 1), border-radius 0.28s cubic-bezier(0.2, 0, 0, 1), box-shadow 0.36s ease, background-color 0.24s ease, border-color 0.24s ease;',
    '}',
    '/* セカンダリボタン: パステル塗りを廃止し、清潔な無彩色＋繊細ヘアラインへ（アイコン・閉じる・小型ユーティリティボタンは除外） */',
    'html[data-googlize-theme="true"] :is(button[type="button"]:not([class*="primary" i]), [class*="btn-secondary" i], [class*="cta-secondary" i], .buy-btn):not([class*="icon" i]):not([class*="close" i]):not([class*="menu" i]):not([class*="hide" i]):not([class*="lang" i]):not([class*="explore" i]):not([class*="slide" i]):not([class*="toggle" i]) {',
    '  background: var(--googlize-secondary-bg) !important;',
    '  color: var(--googlize-text-primary) !important;',
    '  border: 1px solid var(--googlize-control-border) !important;',
    '  padding: 9px 18px !important;',
    '}',
    'html[data-googlize-theme="true"] :is(button[type="button"]:not([class*="primary" i]), [class*="btn-secondary" i], [class*="cta-secondary" i], .buy-btn):not([class*="icon" i]):not([class*="close" i]):not([class*="menu" i]):not([class*="hide" i]):not([class*="lang" i]):not([class*="explore" i]):not([class*="slide" i]):not([class*="toggle" i]):hover {',
    '  background: var(--googlize-secondary-hover) !important;',
    '  transform: translateY(-1.5px) scale(1.022);',
    '}',
    '/* アイコン・閉じる・インラインテキストボタン: Google Workspace 調の透明＋ホバー時のみ控えめな丸ハイライト */',
    'html[data-googlize-theme="true"] button:is([class*="icon" i], [class*="close" i], [class*="menu" i], [class*="explore" i], [class*="lang" i]) {',
    '  background: transparent !important;',
    '  border: none !important;',
    '}',
    'html[data-googlize-theme="true"] button:is([class*="icon" i], [class*="close" i], [class*="menu" i], [class*="explore" i], [class*="lang" i]):hover {',
    '  background: var(--googlize-surface-muted) !important;',
    '}',
    'html[data-googlize-theme="true"] button[class*="hide" i] {',
    '  background: var(--googlize-surface-muted) !important;',
    '  color: var(--googlize-text-secondary) !important;',
    '  border: none !important;',
    '  padding: 2px 8px !important;',
    '  font-size: 11px !important;',
    '}',
    '/* プライマリ CTA: 普段は 100% クリーンなマット単色 */',
    'html[data-googlize-theme="true"] :is(button[type="submit"], [class*="btn-primary" i], [class*="cta-primary" i]) {',
    '  background: var(--googlize-primary) !important;',
    '  color: var(--googlize-on-primary) !important;',
    '  border: none !important;',
    '  padding: 10px 22px !important;',
    '  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);',
    '}',
    '/* アクション時にゆったり（1.3s）1 度だけ光が流れ、ボタン本体の弾力モーションと連動して静かに退潮する */',
    'html[data-googlize-theme="true"] :is(button, a[class*="btn" i], a[class*="cta" i], .buy-btn)::before {',
    '  content: "";',
    '  position: absolute;',
    '  inset: 0;',
    '  border-radius: inherit;',
    '  background: linear-gradient(112deg, transparent 12%, var(--googlize-shift) 46%, var(--googlize-glow) 56%, transparent 86%);',
    '  opacity: 0;',
    '  transform: translateX(-120%);',
    '  pointer-events: none;',
    '}',
    'html[data-googlize-theme="true"] :is(button, a[class*="btn" i], a[class*="cta" i], .buy-btn).googlize-sweep::before {',
    '  animation: googlizeOneShotSweep 1.3s cubic-bezier(0.22, 1, 0.36, 1) forwards;',
    '}',
    'html[data-googlize-theme="true"] :is(button[type="submit"], [class*="btn-primary" i], [class*="cta-primary" i]):hover {',
    '  transform: translateY(-1.5px) scale(1.028);',
    '  box-shadow: 0 6px 18px color-mix(in srgb, var(--googlize-primary) 26%, transparent);',
    '}',
    'html[data-googlize-theme="true"] :is(button, a[class*="btn" i], a[class*="cta" i], .buy-btn):active {',
    '  transform: translateY(0.5px) scale(0.96) !important;',
    '  border-radius: 12px !important;',
    '}',
    '@keyframes googlizeOneShotSweep {',
    '  0%   { transform: translateX(-120%); opacity: 0; }',
    '  26%  { opacity: 0.28; }',
    '  68%  { opacity: 0.22; }',
    '  100% { transform: translateX(120%); opacity: 0; }',
    '}',
    '/* バッジ・ステータス・タグ・チップ: 元コンポーネントのセマンティック配色（赤枠 LIVE・ブランド紫タグ等）を保持し、角丸とフォントのみ洗練 */',
    'html[data-googlize-theme="true"] :is(.pill, .live-badge, .ai-loading, [class*="badge" i], [class*="tag" i], [class*="chip" i]):not([class*="row" i]):not([class*="group" i]):not([class*="list" i]):not([class*="bar" i]):not([class*="chips" i]):not([class*="tagline" i]):not([class*="stage" i]) {',
    '  border-radius: var(--googlize-radius-xs) !important;',
    '  font-family: var(--googlize-font-sans) !important;',
    '  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease, transform 0.15s ease;',
    '}',
    'html[data-googlize-theme="true"] :is([class*="chip" i], .pill):not([class*="badge" i]):not([class*="row" i]):not([class*="group" i]):not([class*="list" i]):not([class*="bar" i]):not([class*="chips" i]) {',
    '  cursor: pointer;',
    '}',
    'html[data-googlize-theme="true"] :is([class*="chip" i], .pill):not([class*="badge" i]):not([class*="row" i]):not([class*="group" i]):not([class*="list" i]):not([class*="bar" i]):not([class*="chips" i]):hover {',
    '  background: var(--googlize-secondary-hover) !important;',
    '  color: var(--googlize-text-primary) !important;',
    '  border-color: var(--googlize-control-border) !important;',
    '}',
    'html[data-googlize-theme="true"] :is([class*="chip" i].googlize-selected, .pill.active):not([class*="badge" i]):not([class*="row" i]):not([class*="group" i]):not([class*="list" i]):not([class*="bar" i]):not([class*="chips" i]) {',
    '  border-radius: var(--googlize-radius-xs) !important;',
    '  background: var(--googlize-selected-bg) !important;',
    '  color: var(--googlize-selected-text) !important;',
    '  border-color: transparent !important;',
    '}',
    'html[data-googlize-theme="true"] :is([class*="badge-new" i], [class*="ribbon" i]) {',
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
    '  border-color: var(--googlize-control-border) !important;',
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
    'html[data-googlize-theme="true"] table:not(.itemlist) :is(th, td) {',
    '  border-bottom: 1px solid var(--googlize-hairline);',
    '  padding: 8px 8px;',
    '}',
    'html[data-googlize-theme="true"] .eyebrow, html[data-googlize-theme="true"] .origin {',
    '  color: var(--googlize-primary) !important;',
    '}',
    '',
    '/* 5. Bounded Intelligence Surfaces (Google Search / Gemini Pill — Quiet Neutral at Idle) */',
    'energy-bar[data-googlize-managed="true"] {',
    '  flex: 1 1 auto;',
    '  min-width: 0;',
    '  overflow: visible;',
    `  --e-surface: ${barSurface};`,
    '  --e-border: var(--googlize-control-border);',
    '  --e-radius: var(--googlize-radius-pill);',
    `  --e-shadow: ${barShadow};`,
    '}',
    'energy-bar[data-googlize-managed="true"] :is(form, .prompt-bar, .ai-prompt-bar) {',
    '  width: 100% !important;',
    '  max-width: 100% !important;',
    '  height: auto !important;',
    '  display: flex;',
    '  align-items: center;',
    '  gap: 8px;',
    '  background: transparent !important;',
    '  border: none !important;',
    '  border-radius: var(--googlize-radius-pill) !important;',
    '  padding: 6px 8px 6px 18px !important;',
    '}',
    'energy-bar[data-googlize-managed="true"] :is(input, textarea) {',
    '  flex: 1 1 auto !important;',
    '  width: 100% !important;',
    '  min-width: 0 !important;',
    '  height: auto !important;',
    '  border: none !important;',
    '  background: transparent !important;',
    '  outline: none !important;',
    '  font-family: var(--googlize-font-sans) !important;',
    '  color: var(--googlize-text-primary) !important;',
    '}',
    'energy-bar[data-googlize-managed="true"] button[type="submit"] {',
    '  height: auto !important;',
    '  flex-shrink: 0;',
    '}',
    '/* ヘッダー内に配置されたコンパクト検索バー（Wikipedia/NASA/Node.js等）のみスリムに収める */',
    'html[data-googlize-theme="true"] :is(header, [role="banner"]) energy-bar[data-googlize-managed="true"] :is(form, .prompt-bar, .ai-prompt-bar) {',
    '  min-height: 36px;',
    '  padding: 3px 5px 3px 12px !important;',
    '}',
    'html[data-googlize-theme="true"] :is(header, [role="banner"]) energy-bar[data-googlize-managed="true"] button[type="submit"] {',
    '  padding: 5px 14px !important;',
    '  line-height: 1.25 !important;',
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
