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
    `      }, 950);`,
    `    };`,
    `    const triggerListeningOnce = () => {`,
    `      if (bar.getAttribute('state') === 'thinking') return;`,
    `      clearTimers();`,
    `      if (bar.getAttribute('state') === 'listening') {`,
    `        bar.setAttribute('state', 'idle');`,
    `        void bar.offsetWidth;`,
    `      }`,
    `      bar.setAttribute('state', 'listening');`,
    `      // フォーカスしたまま放置された待機状態では 2.65s のワンショット退潮完了後に idle へ戻す`,
    `      listenTimer = window.setTimeout(() => {`,
    `        if (bar.getAttribute('state') === 'listening') bar.setAttribute('state', 'idle');`,
    `      }, 2650);`,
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
    `        }, 3200);`,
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
    `  // 広い同色縦余白が続くヘッダーのみナビホバー領域を縦圧縮（任天堂のような色面ヒーロー直結型は標準維持）`,
    `  document.querySelectorAll('header, [role="banner"]').forEach((hdr) => {`,
    `    const next = hdr.nextElementSibling;`,
    `    if (!next) return;`,
    `    const hdrBg = window.getComputedStyle(hdr).backgroundColor;`,
    `    const nextStyle = window.getComputedStyle(next);`,
    `    const nextBg = nextStyle.backgroundColor;`,
    `    const nextBgImg = nextStyle.backgroundImage || 'none';`,
    `    const isSubtleGrid = /rgba\\(0,\\s*0,\\s*0,\\s*0\\)\\s*1px|transparent\\s*1px/i.test(nextBgImg);`,
    `    const hasOpaqueHeroBg = nextBgImg.includes('gradient') && !isSubtleGrid;`,
    `    const sameSurface = !hasOpaqueHeroBg && (nextBg === hdrBg || nextBg === 'rgba(0, 0, 0, 0)' || nextBg === 'transparent');`,
    `    const nextRect = next.getBoundingClientRect();`,
    `    const padTop = parseFloat(nextStyle.paddingTop) || 0;`,
    `    if (sameSurface && nextRect.height >= 220 && padTop >= 24) {`,
    `      hdr.setAttribute('data-googlize-compact-nav', 'true');`,
    `    }`,
    `  });`,
    `  // アクション時に 1 度だけ控えめな光を流して即退潮するワンショット演出（ポインタ追従なし・reduced-motion 尊重）`,
    `  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;`,
    `  const btnSel = 'button, a[class*="btn" i], a[class*="cta" i], .buy-btn';`,
    `  const triggerOneShotSweep = (el) => {`,
    `    if (reducedMotion || !el) return;`,
    `    el.classList.remove('googlize-sweep');`,
    `    void el.offsetWidth;`,
    `    el.classList.add('googlize-sweep');`,
    `    window.clearTimeout(el.__googlizeSweepTimer);`,
    `    el.__googlizeSweepTimer = window.setTimeout(() => el.classList.remove('googlize-sweep'), 1360);`,
    `  };`,
    `  document.addEventListener('pointerover', (ev) => {`,
    `    const target = ev.target && ev.target.closest ? ev.target.closest(btnSel) : null;`,
    `    if (!target) return;`,
    `    if (ev.relatedTarget && target.contains(ev.relatedTarget)) return;`,
    `    triggerOneShotSweep(target);`,
    `  });`,
    `  document.addEventListener('pointerdown', (ev) => {`,
    `    const btn = ev.target && ev.target.closest ? ev.target.closest(btnSel) : null;`,
    `    if (btn) triggerOneShotSweep(btn);`,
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
 * HTML ファイルに対して静的 SVG グラデーション・動的エネルギー UI ラップ・
 * サーフェストークン注入を非破壊で計算する
 */
function transformHtmlContent(filePath, html, context) {
  const { palette, surfaceTokens, mode, energyUiImportPath, allowedIds } = context;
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
      `<energy-bar data-googlize-managed="true" state="idle" mode="${mode}" key-color="${palette.keyColor}" data-googlize-converge="responding">`,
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

      return `<${tag}${attrs} data-googlize-managed="true"><energy-pulse data-googlize-managed="true" state="idle" key-color="${palette.keyColor}" size="24" data-googlize-converge="responding"></energy-pulse>${inner}</${tag}>`;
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

      return `<${tag}${attrs} data-googlize-managed="true"><energy-orb data-googlize-managed="true" state="idle" mode="${mode}" key-color="${palette.keyColor}" size="96" data-googlize-converge="responding"></energy-orb>${inner}</${tag}>`;
    },
  );

  // 5. サーフェストークン <style>・<html> テーマ属性・有界ライフサイクル <script> を 1 度だけ挿入
  if (appliedActions.length > 0) {
    if (/<html\b/i.test(out) && !/<html\b[^>]*data-googlize-theme\s*=/i.test(out)) {
      out = out.replace(/<html\b([^>]*)>/i, '<html$1 data-googlize-theme="true">');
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
    return `<energy-bar data-googlize-managed="true" state="idle" mode="${mode}" key-color="${palette.keyColor}" data-googlize-converge="responding">\n${full}\n</energy-bar>`;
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
  const theme = options.theme || config.theme || undefined;
  const colorScheme = options.colorScheme || 'dark';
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
    palette,
    paletteTokens: {
      ...palette.tokens,
      paletteMode: palette.paletteMode,
      keyColor: palette.keyColor,
      keyColorSource: palette.keyColorSource,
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
