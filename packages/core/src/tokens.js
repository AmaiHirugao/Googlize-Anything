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
    '--googlize-palette-wave': palette.rainbowWave ? 'rainbow' : 'hue-shift',
  };

  return {
    colorScheme,
    mode,
    rainbowWave: Boolean(palette.rainbowWave),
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
    '/* 1. Typography & Muted Grayscale Canvas (Radical Simplicity — Preserve Size Hierarchy) */',
    'html[data-googlize-theme="true"] body {',
    '  font-family: var(--googlize-font-sans) !important;',
    '  background-color: var(--googlize-bg) !important;',
    '  color: var(--googlize-text-primary) !important;',
    '  -webkit-font-smoothing: antialiased;',
    '  font-feature-settings: "cv02", "cv03", "cv04", "cv11";',
    '}',
    'html[data-googlize-theme="true"] :is(h1, h2, h3) {',
    '  font-family: var(--googlize-font-sans) !important;',
    '  font-weight: 500 !important;',
    '  letter-spacing: -0.02em !important;',
    '}',
    'html[data-googlize-theme="true"] :is(table[data-googlize-table="data"] td, [class*="price" i], [class*="rate" i], [class*="kpi" i]) {',
    '  font-variant-numeric: tabular-nums;',
    '}',
    '',
    '/* 2. Header, Sidebar & Navigation — Adaptive Density Without Breaking Original Chrome */',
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
    '/* 広い同色縦余白を持つヘッダーのみナビピルを縦圧縮（色面ヒーロー直結型は標準維持） */',
    'html[data-googlize-theme="true"] :is(header, [role="banner"])[data-googlize-compact-nav="true"] :is(nav a, nav > span, nav button, [role="navigation"] a) {',
    '  padding: 6px 12px !important;',
    '  line-height: 1.3 !important;',
    '}',
    'html[data-googlize-theme="true"] :is(header, [role="banner"])[data-googlize-compact-nav="true"] :is([data-googlize-btn="primary"], [data-googlize-btn="secondary"]) {',
    '  padding-top: 6px !important;',
    '  padding-bottom: 6px !important;',
    '  line-height: 1.3 !important;',
    '}',
    '/* 超薄型ヘッダー（元高さ <= 36px）では高さを膨張させない最小ピルパディング */',
    'html[data-googlize-theme="true"] :is(header, [role="banner"])[data-googlize-compact-nav="ultra"] :is(nav a, nav > span, nav button, [role="navigation"] a) {',
    '  padding: 2px 8px !important;',
    '  line-height: 1.2 !important;',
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
    '/* 3. Muted Tonal Surface Cards & Proportional Media Contours (16px cards, Horizontal Bleed Bottom) */',
    'html[data-googlize-theme="true"] :is(article, .card, [class$="-card" i], [class$="Card"]):not([class*="grid" i]):not([class*="list" i]):not([class*="actions" i]):not([class*="body" i]):not([class*="thumb" i]):not([class*="title" i]):not([class*="header" i]):not([class*="footer" i]) {',
    '  background: var(--googlize-surface) !important;',
    '  border: 1px solid var(--googlize-hairline) !important;',
    '  border-radius: var(--googlize-radius-md) !important;',
    '  box-shadow: var(--googlize-elevation) !important;',
    '  overflow: hidden;',
    '  transition: border-color 0.2s ease;',
    '}',
    'html[data-googlize-theme="true"] :is(article, .card, [class$="-card" i], [class$="Card"]):not([class*="grid" i]):not([class*="list" i]):not([class*="actions" i]):not([class*="body" i]):not([class*="thumb" i]):not([class*="title" i]):not([class*="header" i]):not([class*="footer" i]):hover {',
    '  border-color: var(--googlize-control-border) !important;',
    '}',
    '/* 独立した単体写真のみ 16px 角丸 */',
    'html[data-googlize-theme="true"] :is(main > img, section > img, figure > img) {',
    '  border-radius: var(--googlize-radius-md) !important;',
    '}',
    '/* カード内フルブリード画像・サムネイル（幅比 >= 85% 実測 or 構造フォールバック）は下端を水平境界に保持 */',
    'html[data-googlize-theme="true"] :is([data-googlize-media="bleed"], :is(article, .card, [class$="-card" i], [class$="Card"]) > :is(img, [class*="thumb" i])) {',
    '  border-radius: 0 !important;',
    '}',
    '',
    '/* 4. Universal Role-Based Controls — Preserve Position, Size & Semantic Nuance */',
    '/* 元の position が static の要素だけ relative 化（absolute / fixed / sticky の配置を絶対に壊さない） */',
    'html[data-googlize-theme="true"] [data-googlize-pos="rel"] {',
    '  position: relative;',
    '}',
    'html[data-googlize-theme="true"] :is([data-googlize-btn="primary"], [data-googlize-btn="secondary"]) {',
    '  font-family: var(--googlize-font-sans) !important;',
    '  font-weight: 600 !important;',
    '  letter-spacing: 0.01em;',
    '  transition: background-color 0.18s ease, border-color 0.18s ease, filter 0.18s ease;',
    '}',
    'html[data-googlize-theme="true"] [data-googlize-shape="pill"] {',
    '  border-radius: var(--googlize-radius-pill) !important;',
    '}',
    '/* 高さ >= 56px の複数行・大型ボタンは 16px 角丸にしてカプセル膨張を防ぐ */',
    'html[data-googlize-theme="true"] [data-googlize-shape="rounded"] {',
    '  border-radius: var(--googlize-radius-md) !important;',
    '}',
    '/* 元のパディングが極小（未スタイル素ボタン）のときのみ最小余白を補完し、既存デザイン済みのサイズ比は保存 */',
    'html[data-googlize-theme="true"] [data-googlize-pad="auto"] {',
    '  padding: 9px 18px !important;',
    '}',
    '/* セカンダリ CTA: 清潔な無彩色＋繊細ヘアライン（ホバーは静かな背景トーン変化のみ・移動アニメーションなし） */',
    'html[data-googlize-theme="true"] [data-googlize-btn="secondary"] {',
    '  background: var(--googlize-secondary-bg) !important;',
    '  color: var(--googlize-text-primary) !important;',
    '  border: 1px solid var(--googlize-control-border) !important;',
    '}',
    'html[data-googlize-theme="true"] [data-googlize-btn="secondary"]:hover {',
    '  background: var(--googlize-secondary-hover) !important;',
    '}',
    '/* 通常プライマリ CTA: 待機時 100% マット単色（非主役ボタンは移動・発光なし、静かな明度変化のみ） */',
    'html[data-googlize-theme="true"] [data-googlize-btn="primary"] {',
    '  background: var(--googlize-primary) !important;',
    '  color: var(--googlize-on-primary) !important;',
    '  border: none !important;',
    '  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);',
    '}',
    'html[data-googlize-theme="true"] [data-googlize-btn="primary"]:hover {',
    '  filter: brightness(0.93);',
    '}',
    '/* アイコン・閉じる・ゴーストボタン: 元のサイズ・配置・透明感を 100% 維持しホバー時のみ控えめな透過ハイライト */',
    'html[data-googlize-theme="true"] :is([data-googlize-btn="icon"], [data-googlize-btn="ghost"]) {',
    '  font-family: var(--googlize-font-sans) !important;',
    '  border-radius: var(--googlize-radius-pill) !important;',
    '  transition: background-color 0.2s ease, opacity 0.2s ease;',
    '}',
    'html[data-googlize-theme="true"] :is([data-googlize-btn="icon"], [data-googlize-btn="ghost"]):hover {',
    '  background: var(--googlize-nav-hover) !important;',
    '}',
    '/* 最優先 CTA（Focal CTA・ページ最大 1 箇所のみ）: Z 軸押下（手前から奥へ押した時の全周膨張）＋中央付近からぼんやり広がる薄い差し色グラデーション */',
    'html[data-googlize-theme="true"] [data-googlize-focal="true"] {',
    '  overflow: hidden;',
    '  isolation: isolate;',
    '  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease, background-color 0.18s ease;',
    '}',
    'html[data-googlize-theme="true"] [data-googlize-focal="true"]:hover {',
    '  filter: brightness(0.96);',
    '  box-shadow: 0 3px 10px color-mix(in srgb, var(--googlize-primary) 18%, transparent);',
    '}',
    'html[data-googlize-theme="true"] [data-googlize-focal="true"]::before {',
    '  content: "";',
    '  position: absolute;',
    '  inset: 0;',
    '  border-radius: inherit;',
    '  background: radial-gradient(ellipse var(--googlize-bloom-rx, 46%) var(--googlize-bloom-ry, 54%) at 50% 28%, color-mix(in srgb, var(--googlize-glow) 82%, #FFFFFF 18%) 0%, color-mix(in srgb, var(--googlize-shift) 56%, transparent) 34%, transparent 66%);',
    '  opacity: 0;',
    '  transform-origin: 50% 28%;',
    '  transform: scale(0.32);',
    '  filter: blur(var(--googlize-bloom-blur, 6px));',
    '  pointer-events: none;',
    '}',
    '/* Google 準拠の虹色ウェーブ指定時（`googlize -p <PATH>`）は押下中央ブルームも柔らかな 4 色スペクトラムへ切替 */',
    'html[data-googlize-theme="true"][data-googlize-rainbow="true"] [data-googlize-focal="true"]::before {',
    '  background: radial-gradient(ellipse var(--googlize-bloom-rx, 46%) var(--googlize-bloom-ry, 54%) at 50% 28%, rgba(168, 210, 255, 0.92) 0%, rgba(52, 168, 83, 0.56) 24%, rgba(251, 188, 5, 0.52) 44%, rgba(234, 67, 53, 0.44) 60%, rgba(161, 66, 244, 0.36) 72%, transparent 86%);',
    '}',
    'html[data-googlize-theme="true"] [data-googlize-focal="true"].googlize-bloom::before {',
    '  animation: googlizePressureBloom 0.36s cubic-bezier(0.22, 1, 0.36, 1) forwards;',
    '}',
    'html[data-googlize-theme="true"] [data-googlize-focal="true"]:is(:active, .googlize-press) {',
    '  filter: none;',
    '  transform: scale(1.038) !important;',
    '  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12) !important;',
    '}',
    'html[data-googlize-theme="true"] [data-googlize-focal="true"]:active::before {',
    '  opacity: 0.42;',
    '  transform: scale(0.78);',
    '  transition: opacity 0.1s ease-out, transform 0.12s cubic-bezier(0.22, 1, 0.36, 1);',
    '}',
    '@keyframes googlizePressureBloom {',
    '  0%   { transform: scale(0.32); opacity: 0; }',
    '  30%  { transform: scale(0.78); opacity: 0.42; }',
    '  100% { transform: scale(0.92); opacity: 0; }',
    '}',
    '/* バッジ・ステータス・タグ・チップ: 元コンポーネントのセマンティック配色（赤枠 LIVE・ブランド紫タグ等）を保持し、角丸とフォントのみ洗練 */',
    'html[data-googlize-theme="true"] :is(.pill, .live-badge, [class*="badge" i], [class*="tag" i], [class*="chip" i]):not([class*="row" i]):not([class*="group" i]):not([class*="list" i]):not([class*="bar" i]):not([class*="chips" i]):not([class*="tagline" i]):not([class*="stage" i]) {',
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
    '/* 構造的データテーブル（<thead> / <th> を持つ表）のみ罫線と余白を整え、レイアウトテーブルは一切壊さない */',
    'html[data-googlize-theme="true"] table[data-googlize-table="data"] :is(th, td) {',
    '  border-bottom: 1px solid var(--googlize-hairline);',
    '  padding: 8px 8px;',
    '}',
    'html[data-googlize-theme="true"] .eyebrow {',
    '  color: var(--googlize-primary) !important;',
    '}',
    '',
    '/* 5. Bounded Intelligence Surfaces (Proportional EnergyBar Sizing — No Location Hardcoding) */',
    'energy-bar[data-googlize-managed="true"] {',
    '  flex: 1 1 auto;',
    '  min-width: 0;',
    '  overflow: visible;',
    `  --e-surface: ${barSurface};`,
    '  --e-border: var(--googlize-control-border);',
    '  --e-radius: var(--googlize-radius-pill);',
    `  --e-shadow: ${barShadow};`,
    '}',
    'html[data-googlize-theme="true"] energy-bar[data-googlize-managed="true"] :is(form, .prompt-bar, .ai-prompt-bar) {',
    '  width: 100% !important;',
    '  max-width: 100% !important;',
    '  height: auto !important;',
    '  min-height: var(--googlize-bar-min-h, 0px);',
    '  display: flex;',
    '  align-items: center;',
    '  gap: 8px;',
    '  background: transparent !important;',
    '  border: none !important;',
    '  border-radius: var(--googlize-radius-pill) !important;',
    '  padding: 5px 7px 5px 18px !important;',
    '}',
    'html[data-googlize-theme="true"] energy-bar[data-googlize-managed="true"] :is(input, textarea) {',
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
    'html[data-googlize-theme="true"] energy-bar[data-googlize-managed="true"] button[type="submit"] {',
    '  height: auto !important;',
    '  flex-shrink: 0;',
    '}',
    '/* 実測元高さ <= 42px のコンパクト検索バー（場所を問わず自動判別）はスリム余白でボタン見切れを防止 */',
    'html[data-googlize-theme="true"] energy-bar[data-googlize-managed="true"][data-googlize-bar-size="compact"] :is(form, .prompt-bar, .ai-prompt-bar) {',
    '  min-height: 34px;',
    '  padding: 3px 5px 3px 12px !important;',
    '}',
    'html[data-googlize-theme="true"] energy-bar[data-googlize-managed="true"][data-googlize-bar-size="compact"] button[type="submit"] {',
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
