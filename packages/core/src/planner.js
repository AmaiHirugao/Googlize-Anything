/**
 * Deterministic Non-Destructive Transform Planner (@googlize/core/planner)
 *
 * Stage 1 (Scan & Classify) -> Stage 2 (Palette & Surface Tokens) -> Stage 3 (Plan)
 * を統合し、ファイルを一切書き換えずに決定論的な TransformPlan JSON と Unified Diff を生成します。
 *
 * 設計不変条件（Invariants）:
 *   - excluded に分類されたファイルおよび埋め込み要素（<canvas>、SMIL SVG 等）には一切変更を加えない。
 *   - 計画生成の最後に excluded 非混入アサーションを実行し、違反があれば例外を送出する。
 *   - 同一プロジェクト状態・同一入力に対して常に同一の planId と operations を返す。
 */

import path from 'node:path';
import { analyzeProject, normalizePath } from './classifier.js';
import { resolveDesignPalette, applyGradientToSvg } from './palette.js';
import { generateSurfaceTokens, renderSurfaceTokensCss } from './tokens.js';
import { createMultiFileUnifiedDiff } from './diff.js';
import { applyGradientToPngBuffer, isPngGooglizeManaged } from './png.js';
import { loadProjectConfig, scanProjectFiles, sha256Short } from './fs-utils.js';

/**
 * 動的 UI の有界ライフサイクル（idle -> listening -> thinking -> responding -> idle）を
 * 強制するインライン制御スクリプトを生成する（Content is King 原則）
 *
 * @param {string} energyUiImportPath
 * @returns {string}
 */
function buildBoundedLifecycleScript(energyUiImportPath) {
  return [
    `<script type="module" data-googlize-managed="true">`,
    `import '${energyUiImportPath}';`,
    `(function initGooglizeBoundedLifecycle() {`,
    `  const managedBars = document.querySelectorAll('energy-bar[data-googlize-managed="true"]');`,
    `  managedBars.forEach((bar) => {`,
    `    const form = bar.querySelector('form') || bar;`,
    `    const inputs = bar.querySelectorAll('input, textarea');`,
    `    let listenTimer = 0;`,
    `    let thinkTimer = 0;`,
    `    let respondTimer = 0;`,
    `    const clearTimers = () => {`,
    `      window.clearTimeout(listenTimer);`,
    `      window.clearTimeout(thinkTimer);`,
    `      window.clearTimeout(respondTimer);`,
    `    };`,
    `    const convergeToIdle = () => {`,
    `      clearTimers();`,
    `      bar.setAttribute('state', 'responding');`,
    `      respondTimer = window.setTimeout(() => {`,
    `        if (bar.getAttribute('state') === 'responding') bar.setAttribute('state', 'idle');`,
    `      }, 650);`,
    `    };`,
    `    const triggerListeningOnce = () => {`,
    `      if (bar.getAttribute('state') === 'thinking') return;`,
    `      clearTimers();`,
    `      if (bar.getAttribute('state') === 'listening') {`,
    `        bar.setAttribute('state', 'idle');`,
    `        void bar.offsetWidth;`,
    `      }`,
    `      bar.setAttribute('state', 'listening');`,
    `      // フォーカスしたまま放置された待機状態では 1.8s のワンショット退潮完了後に idle へ戻す`,
    `      listenTimer = window.setTimeout(() => {`,
    `        if (bar.getAttribute('state') === 'listening') bar.setAttribute('state', 'idle');`,
    `      }, 1800);`,
    `    };`,
    `    inputs.forEach((el) => {`,
    `      el.addEventListener('focus', triggerListeningOnce);`,
    `      el.addEventListener('blur', () => {`,
    `        window.clearTimeout(listenTimer);`,
    `        if (bar.getAttribute('state') === 'listening') bar.setAttribute('state', 'idle');`,
    `      });`,
    `    });`,
    `    form.addEventListener('submit', () => {`,
    `      clearTimers();`,
    `      bar.setAttribute('state', 'thinking');`,
    `      if (bar.getAttribute('data-googlize-manual-complete') !== 'true') {`,
    `        thinkTimer = window.setTimeout(() => {`,
    `          if (bar.getAttribute('state') === 'thinking') convergeToIdle();`,
    `        }, 2400);`,
    `      }`,
    `    });`,
    `    bar.addEventListener('googlize:complete', convergeToIdle);`,
    `    bar.addEventListener('googlize:error', convergeToIdle);`,
    `    bar.addEventListener('googlize:cancel', () => {`,
    `      clearTimers();`,
    `      bar.setAttribute('state', 'idle');`,
    `    });`,
    `  });`,
    `  const managedIndicators = document.querySelectorAll('energy-pulse[data-googlize-managed="true"], energy-orb[data-googlize-managed="true"]');`,
    `  managedIndicators.forEach((el) => {`,
    `    el.addEventListener('googlize:start', () => el.setAttribute('state', 'thinking'));`,
    `    el.addEventListener('googlize:complete', () => {`,
    `      el.setAttribute('state', 'responding');`,
    `      window.setTimeout(() => {`,
    `        if (el.getAttribute('state') === 'responding') el.setAttribute('state', 'idle');`,
    `      }, 900);`,
    `    });`,
    `    el.addEventListener('googlize:cancel', () => el.setAttribute('state', 'idle'));`,
    `  });`,
    `  // ── 普遍的ジオメトリ＆セマンティクス計測エンジン（クラス名非依存・元レイアウト不変性保証） ──`,
    `  // テーマ適用前の純粋な元計算済みスタイルと実測サイズを 1 パスで計測し、ロール属性を付与する`,
    `  const parseRgba = (str) => {`,
    `    const m = String(str || '').match(/rgba?\\((\\d+(?:\\.\\d+)?)[,\\s]+(\\d+(?:\\.\\d+)?)[,\\s]+(\\d+(?:\\.\\d+)?)(?:[,\\s/]+(\\d+(?:\\.\\d+)?))?\\)/i);`,
    `    if (!m) return { r: 0, g: 0, b: 0, a: 0 };`,
    `    return { r: parseFloat(m[1]), g: parseFloat(m[2]), b: parseFloat(m[3]), a: m[4] === undefined ? 1 : parseFloat(m[4]) };`,
    `  };`,
    `  const isChromatic = (c) => c.a >= 0.25 && (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)) >= 28;`,
    `  const isDarkBrandTint = (bg, bd) => bg.a >= 0.5 && (Math.max(bg.r, bg.g, bg.b) - Math.min(bg.r, bg.g, bg.b)) >= 14 && isChromatic(bd);`,
    `  const hasBorder = (cs) => (parseFloat(cs.borderTopWidth) || 0) >= 0.5 && parseRgba(cs.borderTopColor).a >= 0.1;`,
    `  const rootEl = document.documentElement;`,
    `  const wasThemed = rootEl.getAttribute('data-googlize-theme') === 'true';`,
    `  if (wasThemed) rootEl.removeAttribute('data-googlize-theme');`,
    `  try {`,
    `    // 1. ヘッダー密度の適応判定（超薄型 <= 36px -> ultra / 広い同色縦余白 -> true / 色面ヒーロー直結 -> 標準）`,
    `    document.querySelectorAll('header, [role="banner"]').forEach((hdr) => {`,
    `      const hdrRect = hdr.getBoundingClientRect();`,
    `      if (hdrRect.height > 0 && hdrRect.height <= 36) {`,
    `        hdr.setAttribute('data-googlize-compact-nav', 'ultra');`,
    `        return;`,
    `      }`,
    `      const next = hdr.nextElementSibling;`,
    `      if (!next) return;`,
    `      const hdrBg = window.getComputedStyle(hdr).backgroundColor;`,
    `      const nextStyle = window.getComputedStyle(next);`,
    `      const nextBg = nextStyle.backgroundColor;`,
    `      const nextBgImg = nextStyle.backgroundImage || 'none';`,
    `      const isSubtleGrid = /rgba\\(0,\\s*0,\\s*0,\\s*0\\)\\s*1px|transparent\\s*1px/i.test(nextBgImg);`,
    `      const hasOpaqueHeroBg = nextBgImg.includes('gradient') && !isSubtleGrid;`,
    `      const sameSurface = !hasOpaqueHeroBg && (nextBg === hdrBg || nextBg === 'rgba(0, 0, 0, 0)' || nextBg === 'transparent');`,
    `      const nextRect = next.getBoundingClientRect();`,
    `      const padTop = parseFloat(nextStyle.paddingTop) || 0;`,
    `      if (sameSurface && nextRect.height >= 220 && padTop >= 24) {`,
    `        hdr.setAttribute('data-googlize-compact-nav', 'true');`,
    `      }`,
    `    });`,
    `    // 2. energy-bar の実測スケール適応（場所を決め打ちせず元フォームの高さ・幅・中央寄せを普遍保存）`,
    `    managedBars.forEach((bar) => {`,
    `      const form = bar.querySelector('form') || bar;`,
    `      const bRect = bar.getBoundingClientRect();`,
    `      const fRect = form.getBoundingClientRect();`,
    `      const fCs = window.getComputedStyle(form);`,
    `      const parent = bar.parentElement;`,
    `      const pCs = parent ? window.getComputedStyle(parent) : null;`,
    `      const isFlexRowParent = Boolean(pCs && pCs.display.includes('flex') && !pCs.flexDirection.startsWith('column'));`,
    `      if (fRect.height > 0 && fRect.height <= 42) {`,
    `        bar.setAttribute('data-googlize-bar-size', 'compact');`,
    `      } else {`,
    `        bar.setAttribute('data-googlize-bar-size', 'standard');`,
    `        if (fRect.height >= 44) bar.style.setProperty('--googlize-bar-min-h', Math.round(fRect.height) + 'px');`,
    `      }`,
    `      // 元の max-width や固定幅（利用可能幅 bRect.width より明確に狭いフォーム）を energy-bar へ忠実に引き継ぐ`,
    `      const fMaxW = parseFloat(fCs.maxWidth);`,
    `      if (Number.isFinite(fMaxW) && fMaxW > 0) {`,
    `        const wPx = Math.round(fMaxW) + 'px';`,
    `        bar.style.maxWidth = wPx;`,
    `        if (isFlexRowParent) bar.style.flex = '0 1 ' + wPx;`,
    `        else bar.style.width = '100%';`,
    `      } else if (bRect.width > 0 && fRect.width >= 120 && fRect.width < bRect.width - 12) {`,
    `        const wPx = Math.round(fRect.width) + 'px';`,
    `        bar.style.maxWidth = wPx;`,
    `        if (isFlexRowParent) bar.style.flex = '0 1 ' + wPx;`,
    `        else bar.style.width = '100%';`,
    `      }`,
    `      // 元フォームが左右均等マージン（margin: 0 auto 等）または center 親で中央寄せされていた場合も配置を維持`,
    `      const ml = parseFloat(fCs.marginLeft) || 0;`,
    `      const mr = parseFloat(fCs.marginRight) || 0;`,
    `      if ((ml >= 8 && Math.abs(ml - mr) <= 2) || (parent && parent.tagName === 'CENTER')) {`,
    `        bar.style.marginInline = 'auto';`,
    `      }`,
    `    });`,
    `    // 3. ボタン類のクラス名非依存ロール分類（実測サイズ・位置・色・枠線・テキスト量から自動判定）`,
    `    const allButtons = document.querySelectorAll('button, a[class*="btn" i], a[class*="cta" i], [role="button"]');`,
    `    allButtons.forEach((el) => {`,
    `      const cs = window.getComputedStyle(el);`,
    `      const rect = el.getBoundingClientRect();`,
    `      if (rect.width === 0 && rect.height === 0) return;`,
    `      // absolute / fixed / sticky の配置は絶対に壊さない（static のみ relative 許可）`,
    `      if (cs.position === 'static') el.setAttribute('data-googlize-pos', 'rel');`,
    `      const txt = (el.textContent || '').trim();`,
    `      const bg = parseRgba(cs.backgroundColor);`,
    `      const bd = parseRgba(cs.borderTopColor);`,
    `      const bordered = hasBorder(cs);`,
    `      const chromaticFill = isChromatic(bg) || isDarkBrandTint(bg, bd);`,
    `      const fontSize = parseFloat(cs.fontSize) || 14;`,
    `      const isSmallBox = rect.width <= 58 && rect.height <= 58;`,
    `      const hasMediaOnly = Boolean(el.querySelector('svg, img')) && txt.length === 0;`,
    `      const isSubmit = el.tagName === 'BUTTON' && el.type === 'submit';`,
    `      const inBar = Boolean(el.closest('energy-bar'));`,
    `      let role = 'secondary';`,
    `      if ((hasMediaOnly && isSmallBox) || (txt.length <= 2 && isSmallBox)) {`,
    `        role = 'icon';`,
    `      } else if (!chromaticFill && !isSubmit && ((bg.a < 0.08 && !bordered) || (rect.height <= 26 && fontSize <= 12.5))) {`,
    `        role = 'ghost';`,
    `      } else if (chromaticFill || (isSubmit && (inBar || bg.a >= 0.4))) {`,
    `        role = 'primary';`,
    `      }`,
    `      el.setAttribute('data-googlize-btn', role);`,
    `      if (role === 'primary' || role === 'secondary') {`,
    `        el.setAttribute('data-googlize-shape', rect.height >= 56 ? 'rounded' : 'pill');`,
    `        const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);`,
    `        if (padX < 16 && !inBar) el.setAttribute('data-googlize-pad', 'auto');`,
    `      }`,
    `    });`,
    `    // 3b. 最優先 CTA（Focal CTA）の普遍選出（ページ全体で最も重要な 1 箇所のみアニメーション許可）`,
    `    // header / nav / footer / aside / 反復カード内のボタンは除外し、ファーストビュー内・h1 近傍・面積から Top 1 を決定`,
    `    const h1El = document.querySelector('h1');`,
    `    const h1Rect = h1El ? h1El.getBoundingClientRect() : null;`,
    `    const foldY = Math.max(window.innerHeight || 900, 760);`,
    `    let bestFocal = null;`,
    `    let bestFocalScore = -Infinity;`,
    `    allButtons.forEach((el) => {`,
    `      if (el.getAttribute('data-googlize-btn') !== 'primary') return;`,
    `      if (el.closest('header, nav, footer, aside, [role="banner"], [role="navigation"], [role="contentinfo"], table')) return;`,
    `      const rect = el.getBoundingClientRect();`,
    `      if (rect.width < 48 || rect.height < 28 || rect.top > foldY) return;`,
    `      const card = el.closest('article, .card, [class$="-card" i], [class$="Card"]');`,
    `      if (card && card.parentElement && card.parentElement.children.length >= 2) return;`,
    `      const area = Math.min(rect.width * rect.height, 24000);`,
    `      let score = (area / 100) + Math.max(0, (foldY - rect.top) / 10);`,
    `      if (h1Rect && h1Rect.height > 0) {`,
    `        const dy = Math.abs(rect.top - h1Rect.bottom);`,
    `        score += Math.max(0, 320 - dy) * 0.9;`,
    `      }`,
    `      if (score > bestFocalScore) {`,
    `        bestFocalScore = score;`,
    `        bestFocal = el;`,
    `      }`,
    `    });`,
    `    if (bestFocal) bestFocal.setAttribute('data-googlize-focal', 'true');`,
    `    // 4. データテーブル vs レイアウトテーブルの普遍判別（th / thead を持つ構造的データ表のみ整形）`,
    `    document.querySelectorAll('table').forEach((tbl) => {`,
    `      if (tbl.querySelector('thead') || tbl.querySelectorAll('th').length >= 2) {`,
    `        tbl.setAttribute('data-googlize-table', 'data');`,
    `      }`,
    `    });`,
    `  } finally {`,
    `    if (wasThemed) rootEl.setAttribute('data-googlize-theme', 'true');`,
    `  }`,
    `  // 5. カード内フルブリード画像の幅比判別（親カード幅の 85% 以上を占める全面画像のみ下端水平クリップ）`,
    `  const markCardBleedMedia = () => {`,
    `    document.querySelectorAll('article, .card, [class$="-card" i], [class$="Card"]').forEach((card) => {`,
    `      const cRect = card.getBoundingClientRect();`,
    `      if (cRect.width < 80) return;`,
    `      card.querySelectorAll('img, [class*="thumb" i]').forEach((media) => {`,
    `        const mRect = media.getBoundingClientRect();`,
    `        if (mRect.width >= cRect.width * 0.85) media.setAttribute('data-googlize-media', 'bleed');`,
    `      });`,
    `    });`,
    `  };`,
    `  markCardBleedMedia();`,
    `  window.addEventListener('load', markCardBleedMedia, { once: true });`,
    `  // 押下（pointerdown）時のみ中央上寄りからほのかな明るい差し色がぼんやり広がって即退潮する圧力ブルーム演出（最優先 Focal CTA のみ）`,
    `  // ボタンの実測高さ H を基準に rx=min(1.04H, 0.46W)・ry=0.54H・blur=0.17H を算出し、あらゆる横長/小型ボタンでも同一の相対比を保証`,
  `  const syncFocalBloomScale = (el) => {`,
    `    if (!el) return;`,
    `    const w = el.offsetWidth || el.getBoundingClientRect().width;`,
    `    const h = el.offsetHeight || el.getBoundingClientRect().height;`,
    `    if (w <= 0 || h <= 0) return;`,
    `    const rx = Math.min(h * 1.04, w * 0.46);`,
    `    const ry = h * 0.54;`,
    `    const blur = Math.max(4, h * 0.17);`,
    `    el.style.setProperty('--googlize-bloom-rx', rx.toFixed(1) + 'px');`,
    `    el.style.setProperty('--googlize-bloom-ry', ry.toFixed(1) + 'px');`,
    `    el.style.setProperty('--googlize-bloom-blur', blur.toFixed(1) + 'px');`,
    `  };`,
    `  const initialFocal = document.querySelector('[data-googlize-focal="true"]');`,
    `  if (initialFocal) syncFocalBloomScale(initialFocal);`,
    `  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;`,
    `  const btnSel = '[data-googlize-focal="true"]';`,
    `  const triggerPressureBloom = (el) => {`,
    `    if (reducedMotion || !el) return;`,
    `    syncFocalBloomScale(el);`,
    `    el.classList.remove('googlize-bloom');`,
    `    void el.offsetWidth;`,
    `    el.classList.add('googlize-bloom');`,
    `    window.clearTimeout(el.__googlizeBloomTimer);`,
    `    el.__googlizeBloomTimer = window.setTimeout(() => el.classList.remove('googlize-bloom'), 380);`,
    `    el.classList.add('googlize-press');`,
    `    window.clearTimeout(el.__googlizePressTimer);`,
    `    el.__googlizePressTimer = window.setTimeout(() => el.classList.remove('googlize-press'), 160);`,
    `  };`,
    `  document.addEventListener('pointerdown', (ev) => {`,
    `    const btn = ev.target && ev.target.closest ? ev.target.closest(btnSel) : null;`,
    `    if (btn) triggerPressureBloom(btn);`,
    `    const chip = ev.target && ev.target.closest ? ev.target.closest('[class*="chip" i]') : null;`,
    `    if (chip && chip.parentElement) {`,
    `      chip.parentElement.querySelectorAll('[class*="chip" i]').forEach((c) => c.classList.remove('googlize-selected'));`,
    `      chip.classList.add('googlize-selected');`,
    `    }`,
    `  });`,
    `})();`,
    `</script>`,
  ].join('\n');
}

/**
 * 混在 HTML 内の除外対象（<canvas> や SMIL アニメーション付き <svg>）を
 * 一時プレースホルダへ退避し、変換後に 1 バイトも変えず復元するための保護シールド
 */
function shieldExcludedHtmlBlocks(html) {
  const shields = [];
  let working = html;

  // 1. <canvas ...>...</canvas> および自己閉じ <canvas ... /> を完全保護
  working = working.replace(/<canvas\b[^>]*>[\s\S]*?<\/canvas>|<canvas\b[^>]*\/?>/gi, (match) => {
    const token = `__GOOGLIZE_SHIELD_${shields.length}__`;
    shields.push({ token, original: match, kind: 'canvas' });
    return token;
  });

  // 2. SMIL アニメーションまたは <script> を含む <svg> を完全保護
  working = working.replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, (match) => {
    if (/<(animate|animateTransform|animateMotion|set|script)\b/i.test(match)) {
      const token = `__GOOGLIZE_SHIELD_${shields.length}__`;
      shields.push({ token, original: match, kind: 'animated-svg' });
      return token;
    }
    return match;
  });

  return {
    working,
    shields,
    restore(text) {
      let restored = text;
      for (const s of shields) {
        if (!restored.includes(s.token)) {
          throw new Error(`Safety invariant violated: protected ${s.kind} block was lost during transform`);
        }
        restored = restored.replace(s.token, () => s.original);
      }
      return restored;
    },
  };
}

/**
 * 動的エネルギーコンポーネント（<energy-bar> / <energy-pulse> / <energy-orb>）へ渡す
 * パレット属性文字列を生成する（Google 虹色ウェーブ / カスタム shift カラー / 通常リファレンス準拠）
 */
function buildEnergyPaletteAttrs(palette) {
  if (palette.rainbowWave) {
    return 'palette="rainbow"';
  }
  if (palette.shiftColor) {
    return `key-color="${palette.keyColor}" shift-color="${palette.shiftColor}"`;
  }
  return `key-color="${palette.keyColor}"`;
}

/**
 * HTML ファイルに対して静的 SVG グラデーション・動的エネルギー UI ラップ・
 * サーフェストークン注入を非破壊で計算する
 */
function transformHtmlContent(filePath, html, context) {
  const { palette, surfaceTokens, mode, energyUiImportPath, allowedIds } = context;
  const energyPaletteAttrs = buildEnergyPaletteAttrs(palette);
  const shield = shieldExcludedHtmlBlocks(html);
  let out = shield.working;
  const appliedActions = [];
  let injectedDynamicComponent = false;

  const isAllowed = (elementLabel) => {
    if (!allowedIds || allowedIds.size === 0) return true;
    return allowedIds.has(filePath) || allowedIds.has(`${filePath}::${elementLabel}`);
  };

  // 1. 静的インライン <svg> へのヒューシフトグラデーション適用
  let svgIdx = 0;
  out = out.replace(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/gi, (full, attrs, inner) => {
    svgIdx++;
    const idMatch = attrs.match(/\b(id|aria-label|class)\s*=\s*["']([^"']+)["']/i);
    const label = idMatch ? `<svg ${idMatch[1]}="${idMatch[2]}">` : `<svg #${svgIdx}>`;
    if (!isAllowed(label)) return full;
    if (/data-googlize-managed\s*=\s*["']true["']/i.test(full)) return full;
    if (!/(logo|icon|brand|mark|badge)/i.test(attrs) && inner.length >= 2400) return full;

    const prefix = `googlize-svg-${svgIdx}`;
    const res = applyGradientToSvg(full, palette, { idPrefix: prefix });
    if (res.changed) {
      appliedActions.push({
        kind: 'static-inline-svg-gradient',
        target: `${filePath}::${label}`,
        module: 'google-modern-design',
      });
      return res.content;
    }
    return full;
  });

  // 2. プロンプト・検索 <form> を <energy-bar> でラップ（有界ライフサイクル付与）
  out = out.replace(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi, (full, attrs, inner, offset, source) => {
    const hasPromptSignal = /(search|prompt|chat|ask|query|assistant|command)/i.test(attrs) ||
      /<(input|textarea)\b[^>]*(search|prompt|chat|ask|query|assistant|command)/i.test(inner);
    if (!hasPromptSignal) return full;

    const idMatch = attrs.match(/\b(id|name|class|placeholder)\s*=\s*["']([^"']+)["']/i);
    const label = idMatch ? `<form ${idMatch[1]}="${idMatch[2]}">` : '<form>';
    if (!isAllowed(label)) return full;

    // すでに <energy-bar> でラップ済みまたは管理マーカー付きならスキップ（冪等性）
    const beforeCtx = source.slice(Math.max(0, offset - 220), offset);
    if (/<energy-bar\b[^>]*data-googlize-managed\s*=\s*["']true["'][^>]*>\s*$/i.test(beforeCtx)) {
      return full;
    }
    if (/data-googlize-managed\s*=\s*["']true["']/i.test(attrs)) {
      return full;
    }

    injectedDynamicComponent = true;
    appliedActions.push({
      kind: 'wrap-energy-bar',
      target: `${filePath}::${label}`,
      module: 'google-energy-ui',
      component: '<energy-bar>',
    });

    return [
      `<energy-bar data-googlize-managed="true" state="idle" mode="${mode}" ${energyPaletteAttrs} data-googlize-converge="responding">`,
      full,
      `</energy-bar>`,
    ].join('\n');
  });

  // 3. ローディング／待機インジケータ要素に <energy-pulse> を組み込む
  out = out.replace(
    /<(div|span|section)\b([^>]*class\s*=\s*["'][^"']*(spinner|loader|thinking|typing-indicator|ai-loading)[^"']*["'][^>]*)>([\s\S]*?)<\/\1>/gi,
    (full, tag, attrs, _cls, inner) => {
      if (/data-googlize-managed\s*=\s*["']true["']/i.test(attrs) || /<energy-pulse\b/i.test(inner)) {
        return full;
      }
      const idMatch = attrs.match(/\b(id|class)\s*=\s*["']([^"']+)["']/i);
      const label = idMatch ? `<${tag} ${idMatch[1]}="${idMatch[2]}">` : `<${tag}.loader>`;
      if (!isAllowed(label)) return full;

      injectedDynamicComponent = true;
      appliedActions.push({
        kind: 'inject-energy-pulse',
        target: `${filePath}::${label}`,
        module: 'google-energy-ui',
        component: '<energy-pulse>',
      });

      return `<${tag}${attrs} data-googlize-managed="true"><energy-pulse data-googlize-managed="true" state="idle" ${energyPaletteAttrs} size="24" data-googlize-converge="responding"></energy-pulse>${inner}</${tag}>`;
    },
  );

  // 4. 音声／対話アシスタント要素に <energy-orb> を組み込む
  out = out.replace(
    /<(div|button|aside|section)\b([^>]*(voice-assistant|ai-presence|assistant-orb|microphone-status|dialogue-presence)[^>]*)>([\s\S]*?)<\/\1>/gi,
    (full, tag, attrs, _sig, inner) => {
      if (/data-googlize-managed\s*=\s*["']true["']/i.test(attrs) || /<energy-orb\b/i.test(inner)) {
        return full;
      }
      const idMatch = attrs.match(/\b(id|class)\s*=\s*["']([^"']+)["']/i);
      const label = idMatch ? `<${tag} ${idMatch[1]}="${idMatch[2]}">` : `<${tag}.voice-assistant>`;
      if (!isAllowed(label)) return full;

      injectedDynamicComponent = true;
      appliedActions.push({
        kind: 'inject-energy-orb',
        target: `${filePath}::${label}`,
        module: 'google-energy-ui',
        component: '<energy-orb>',
      });

      return `<${tag}${attrs} data-googlize-managed="true"><energy-orb data-googlize-managed="true" state="idle" mode="${mode}" ${energyPaletteAttrs} size="96" data-googlize-converge="responding"></energy-orb>${inner}</${tag}>`;
    },
  );

  // 5. サーフェストークン <style>・<html> テーマ属性・有界ライフサイクル <script> を 1 度だけ挿入
  if (appliedActions.length > 0) {
    if (/<html\b/i.test(out) && !/<html\b[^>]*data-googlize-theme\s*=/i.test(out)) {
      const rainbowAttr = palette.rainbowWave ? ' data-googlize-rainbow="true"' : '';
      out = out.replace(/<html\b([^>]*)>/i, `<html$1 data-googlize-theme="true"${rainbowAttr}>`);
    }

    if (!/<style\b[^>]*data-googlize-managed\s*=\s*["']true["'][^>]*>/i.test(out)) {
      const styleTag = `<style data-googlize-managed="true">\n${renderSurfaceTokensCss(surfaceTokens)}\n</style>`;
      if (/<\/head>/i.test(out)) {
        out = out.replace(/<\/head>/i, `${styleTag}\n</head>`);
      } else {
        out = `${styleTag}\n${out}`;
      }
    }

    if (injectedDynamicComponent && !/<script\b[^>]*data-googlize-managed\s*=\s*["']true["'][^>]*>/i.test(out)) {
      const scriptTag = buildBoundedLifecycleScript(energyUiImportPath);
      if (/<\/body>/i.test(out)) {
        out = out.replace(/<\/body>/i, `${scriptTag}\n</body>`);
      } else {
        out = `${out}\n${scriptTag}`;
      }
    }
  }

  // 保護シールドを完全復元（除外ブロックの不変性を保証）
  const finalHtml = shield.restore(out);

  return {
    content: finalHtml,
    changed: finalHtml !== html,
    actions: appliedActions,
  };
}

/**
 * JSX / TSX ファイル内の有界なプロンプトフォーム・ローダーへ安全なエネルギー UI ラップを適用する
 */
function transformJsxContent(filePath, code, context) {
  const { palette, mode, energyUiImportPath, allowedIds } = context;
  const energyPaletteAttrs = buildEnergyPaletteAttrs(palette);
  if (allowedIds && allowedIds.size > 0 && !allowedIds.has(filePath)) {
    return { content: code, changed: false, actions: [] };
  }
  if (/data-googlize-managed\s*=\s*["']true["']/i.test(code)) {
    return { content: code, changed: false, actions: [] };
  }

  let out = code;
  const actions = [];

  // プロンプト・検索 <form> を <energy-bar> でラップ
  out = out.replace(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi, (full, attrs, inner) => {
    const hasPromptSignal = /(search|prompt|chat|ask|query|assistant|command)/i.test(attrs) ||
      /<(input|textarea)\b[^>]*(search|prompt|chat|ask|query|assistant|command)/i.test(inner);
    if (!hasPromptSignal) return full;

    actions.push({
      kind: 'jsx-wrap-energy-bar',
      target: `${filePath}::<form>`,
      module: 'google-energy-ui',
      component: '<energy-bar>',
    });
    return `<energy-bar data-googlize-managed="true" state="idle" mode="${mode}" ${energyPaletteAttrs} data-googlize-converge="responding">\n${full}\n</energy-bar>`;
  });

  if (actions.length > 0 && !new RegExp(energyUiImportPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(out)) {
    out = `import '${energyUiImportPath}'; /* data-googlize-managed="true" */\n${out}`;
  }

  return {
    content: out,
    changed: out !== code,
    actions,
  };
}

/**
 * Stage 1 -> Stage 2 -> Stage 3 を実行し、非破壊かつ決定論的な TransformPlan を生成する。
 *
 * @param {{
 *   rootDir?: string,
 *   files?: Array<{ path: string, content?: string, buffer?: Buffer, isBinary?: boolean }>,
 *   mode?: 'utility' | 'dialogue',
 *   keyColor?: string,
 *   theme?: string,
 *   colorScheme?: 'dark' | 'light',
 *   targetIds?: string[],
 *   includeEmbedded?: boolean,
 *   extraExcludeGlobs?: string[],
 *   energyUiImportPath?: string,
 * }} options
 */
export function createTransformPlan(options = {}) {
  const absRoot = options.rootDir ? path.resolve(options.rootDir) : null;
  const config = absRoot ? loadProjectConfig(absRoot) : {};

  const mode = options.mode || config.mode || 'utility';
  if (mode !== 'utility' && mode !== 'dialogue') {
    throw new Error(`Invalid mode "${mode}". Expected "utility" or "dialogue".`);
  }

  const keyColor = options.keyColor || config.keyColor || undefined;
  const shiftColor = options.shiftColor || config.shiftColor || undefined;
  const rainbowWave = options.rainbowWave !== undefined ? Boolean(options.rainbowWave) : Boolean(config.rainbowWave);
  const theme = options.theme || config.theme || undefined;
  const colorScheme = options.colorScheme || config.colorScheme || 'dark';
  const includeEmbedded = options.includeEmbedded !== false;
  const extraExcludeGlobs = [
    ...(Array.isArray(config.excludeGlobs) ? config.excludeGlobs : []),
    ...(Array.isArray(options.extraExcludeGlobs) ? options.extraExcludeGlobs : []),
  ];
  const energyUiImportPath = options.energyUiImportPath || '@googlize/energy-ui';

  const files = options.files
    ? options.files.map((f) => ({ ...f, path: normalizePath(f.path) }))
    : scanProjectFiles(absRoot);

  // Stage 1: Scan & Classify
  const scanReport = analyzeProject(files, { includeEmbedded, extraExcludeGlobs });

  // ファイル単位の除外集合（安全不変条件の基準）
  const excludedFilePaths = new Set(
    scanReport.excluded.filter((item) => !item.embedded).map((item) => item.path),
  );
  const excludedEmbeddedIds = new Set(
    scanReport.excluded.filter((item) => item.embedded).map((item) => item.id),
  );

  // Stage 2: Palette & Surface Token Resolution
  const palette = resolveDesignPalette({
    keyColor,
    shiftColor,
    rainbowWave,
    theme,
    files,
    staticItems: scanReport.static,
  });

  const surfaceTokens = generateSurfaceTokens({
    palette,
    colorScheme,
    mode,
  });

  // Stage 3: Plan（ファイルごとに非破壊変換を計算）
  const allowedIds = Array.isArray(options.targetIds) && options.targetIds.length > 0
    ? new Set(options.targetIds)
    : null;

  const fileMap = new Map(files.map((f) => [f.path, f]));
  const operations = [];
  const diffInputs = [];

  // 決定論的処理順
  const sortedPaths = Array.from(fileMap.keys()).sort((a, b) => a.localeCompare(b));

  for (const relPath of sortedPaths) {
    // 絶対不変条件：除外ファイルには一切触れない
    if (excludedFilePaths.has(relPath)) continue;

    const file = fileMap.get(relPath);
    const ext = path.extname(relPath).toLowerCase();

    // 1. 静的 SVG ブランドファイル
    if (ext === '.svg') {
      const staticEntry = scanReport.static.find((s) => s.id === relPath);
      if (!staticEntry || staticEntry.recommendedModule !== 'google-modern-design') continue;
      if (allowedIds && !allowedIds.has(relPath)) continue;

      const res = applyGradientToSvg(file.content || '', palette, {
        idPrefix: `googlize-${sha256Short(relPath, 6)}`,
      });
      if (res.changed) {
        operations.push({
          id: `op:${relPath}:svg-gradient`,
          path: relPath,
          type: 'svg-gradient',
          category: 'static',
          module: 'google-modern-design',
          isBinary: false,
          before: file.content || '',
          after: res.content,
          actions: [{ kind: 'svg-hue-shifted-gradient', target: relPath, module: 'google-modern-design' }],
        });
        diffInputs.push({ path: relPath, before: file.content || '', after: res.content });
      }
      continue;
    }

    // 2. 静的 PNG ブランドアイコン（4x スーパーサンプリング→Lanczos→ロスレス PNG）
    if (ext === '.png' && Buffer.isBuffer(file.buffer)) {
      const staticEntry = scanReport.static.find((s) => s.id === relPath);
      const isBrand = /(logo|icon|favicon|brand|mark|badge|emblem)/i.test(relPath);
      if (!staticEntry || !isBrand) continue;
      if (allowedIds && !allowedIds.has(relPath)) continue;
      if (isPngGooglizeManaged(file.buffer)) continue;

      try {
        const res = applyGradientToPngBuffer(file.buffer, palette);
        if (res.changed) {
          operations.push({
            id: `op:${relPath}:png-gradient`,
            path: relPath,
            type: 'png-gradient',
            category: 'static',
            module: 'google-modern-design',
            isBinary: true,
            beforeHash: sha256Short(file.buffer, 16),
            afterHash: sha256Short(res.buffer, 16),
            afterBuffer: res.buffer,
            actions: [{ kind: 'png-4x-lanczos-hue-gradient', target: relPath, module: 'google-modern-design' }],
          });
        }
      } catch {
        // 非対応 PNG フォーマットの場合は壊さずスキップ
      }
      continue;
    }

    // 3. HTML ファイル（混在ページ含む）
    if (ext === '.html' || ext === '.htm') {
      const res = transformHtmlContent(relPath, file.content || '', {
        palette,
        surfaceTokens,
        mode,
        energyUiImportPath,
        allowedIds,
      });
      if (res.changed) {
        operations.push({
          id: `op:${relPath}:html-transform`,
          path: relPath,
          type: 'html-transform',
          category: 'dynamic',
          module: 'google-energy-ui',
          isBinary: false,
          before: file.content || '',
          after: res.content,
          actions: res.actions,
        });
        diffInputs.push({ path: relPath, before: file.content || '', after: res.content });
      }
      continue;
    }

    // 4. JSX / TSX 動的 UI コンポーネント
    if (ext === '.jsx' || ext === '.tsx') {
      const dynEntry = scanReport.dynamic.find((d) => d.id === relPath);
      if (!dynEntry) continue;
      const res = transformJsxContent(relPath, file.content || '', {
        palette,
        mode,
        energyUiImportPath,
        allowedIds,
      });
      if (res.changed) {
        operations.push({
          id: `op:${relPath}:jsx-transform`,
          path: relPath,
          type: 'jsx-transform',
          category: 'dynamic',
          module: 'google-energy-ui',
          isBinary: false,
          before: file.content || '',
          after: res.content,
          actions: res.actions,
        });
        diffInputs.push({ path: relPath, before: file.content || '', after: res.content });
      }
    }
  }

  // =========================================================================
  // 厳格アサーション（Stage 3 安全不変条件）
  // excluded に分類されたファイル・要素が 1 件でも計画に混入していないことを保証する
  // =========================================================================
  for (const op of operations) {
    if (excludedFilePaths.has(op.path)) {
      throw new Error(
        `CRITICAL SAFETY ASSERTION FAILED: Excluded file "${op.path}" leaked into TransformPlan.`,
      );
    }
    for (const act of op.actions || []) {
      if (excludedEmbeddedIds.has(act.target)) {
        throw new Error(
          `CRITICAL SAFETY ASSERTION FAILED: Excluded element "${act.target}" leaked into TransformPlan.`,
        );
      }
    }
  }

  // Unified Diff の生成
  let unifiedDiff = createMultiFileUnifiedDiff(diffInputs);
  const binaryOps = operations.filter((op) => op.isBinary);
  if (binaryOps.length > 0) {
    const binLines = binaryOps.map(
      (op) => `Binary files a/${op.path} (${op.beforeHash}) and b/${op.path} (${op.afterHash}) differ`,
    );
    unifiedDiff = unifiedDiff ? `${unifiedDiff}\n${binLines.join('\n')}\n` : `${binLines.join('\n')}\n`;
  }

  // 決定論的 planId の算出（ファイル内容ハッシュ + 入力条件のみに依存）
  const fingerprintPayload = JSON.stringify({
    mode,
    keyColor: palette.keyColor,
    shiftColor: palette.shiftColor || null,
    rainbowWave: Boolean(palette.rainbowWave),
    theme: theme || null,
    colorScheme,
    targetIds: allowedIds ? Array.from(allowedIds).sort() : null,
    files: sortedPaths.map((p) => {
      const f = fileMap.get(p);
      return [p, sha256Short(f.buffer || f.content || '', 12)];
    }),
  });
  const planId = `plan_${sha256Short(fingerprintPayload, 16)}`;

  return {
    planId,
    rootDir: absRoot,
    mode,
    colorScheme,
    targetIds: allowedIds ? Array.from(allowedIds).sort() : null,
    palette,
    paletteTokens: {
      ...palette.tokens,
      paletteMode: palette.paletteMode,
      keyColor: palette.keyColor,
      keyColorSource: palette.keyColorSource,
      shiftColor: palette.shiftColor || null,
      rainbowWave: Boolean(palette.rainbowWave),
      energyPalette: palette.energyPalette || null,
      surface: surfaceTokens.tokens,
      contrastCheck: surfaceTokens.contrastCheck,
    },
    surfaceTokens,
    scanSummary: scanReport.summary,
    excludedFiles: Array.from(excludedFilePaths).sort(),
    excludedElements: Array.from(excludedEmbeddedIds).sort(),
    excludedUntouched: true,
    operations,
    unifiedDiff,
  };
}
