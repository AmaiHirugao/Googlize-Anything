/**
 * Step 1–3 単体テスト:
 *   - @googlize/core (classifier / palette / tokens / png / diff / planner / applier)
 *   - @googlize/energy-ui (依存ゼロ ES Module ロード確認)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  analyzeProject,
  resolveDesignPalette,
  deriveHueShiftedPalette,
  applyGradientToSvg,
  generateSurfaceTokens,
  renderSurfaceTokensCss,
  contrastRatio,
  encodePng,
  decodePng,
  applyGradientToPngBuffer,
  isPngGooglizeManaged,
  createTransformPlan,
  applyTransformPlan,
  revertProject,
} from '../packages/core/src/index.js';

import * as EnergyUI from '../packages/energy-ui/src/google-energy-ui.js';

test('Step 1: classifier が static / dynamic / excluded を正確に分離し、カスタム glob を除外する', () => {
  const report = analyzeProject(
    [
      { path: 'assets/logo.svg', content: '<svg viewBox="0 0 32 32"><circle r="10" fill="#34A853"/></svg>' },
      { path: 'src/SearchBar.jsx', content: '<form class="prompt-bar" onSubmit={run}><input name="prompt"/></form>' },
      { path: 'src/game/loop.js', content: 'THREE.Scene(); requestAnimationFrame(loop);' },
      { path: 'src/procedural/noise.js', content: 'function perlin(x, y) { return generateTerrain(x, y); }' },
      { path: 'src/shaders/sky.glsl', content: 'uniform float u_time; void main() { gl_FragColor = vec4(1.0); }' },
      { path: 'dist/app.min.js', content: 'console.log(1);' },
      { path: 'custom-skip/panel.html', content: '<form class="prompt-bar"></form>' },
    ],
    { extraExcludeGlobs: ['custom-skip/**'] },
  );

  assert.equal(report.static.some((x) => x.path === 'assets/logo.svg'), true);
  assert.equal(report.dynamic.some((x) => x.path === 'src/SearchBar.jsx'), true);

  const excludedPaths = new Set(report.excluded.map((x) => x.path));
  assert.equal(excludedPaths.has('src/game/loop.js'), true);
  assert.equal(excludedPaths.has('src/procedural/noise.js'), true);
  assert.equal(excludedPaths.has('src/shaders/sky.glsl'), true);
  assert.equal(excludedPaths.has('dist/app.min.js'), true);
  assert.equal(excludedPaths.has('custom-skip/panel.html'), true);
});

test('Step 1: palette 2モード原則（リファレンス準拠 vs 自由テーマ）とヒューシフト4層トークン', () => {
  // Mode 1: リファレンス準拠（元色 #34A853 を自動抽出し固定）
  const refPal = resolveDesignPalette({
    files: [{ path: 'assets/brand-logo.svg', content: '<svg><rect fill="#34A853"/></svg>' }],
  });
  assert.equal(refPal.paletteMode, 'reference-anchored');
  assert.equal(refPal.keyColor, '#34A853');
  assert.equal(refPal.tokens.primary, '#34A853');
  assert.notEqual(refPal.tokens.shift, refPal.tokens.primary);
  assert.notEqual(refPal.tokens.glow, '#FFFFFF'); // 白混色のチョーク調回避
  assert.ok(refPal.anchorWeight >= 0.65 && refPal.anchorWeight <= 0.75);

  // Mode 2: 自由テーマモード（元色に縛られずテーマ配色）
  const freePal = resolveDesignPalette({
    theme: 'sunset energy',
    files: [{ path: 'assets/brand-logo.svg', content: '<svg><rect fill="#34A853"/></svg>' }],
  });
  assert.equal(freePal.paletteMode, 'free-theme');
  assert.notEqual(freePal.keyColor, '#34A853');
  assert.equal(freePal.tokens.primary, '#FF4B3E');

  // 各色相の導出チェック
  const blueDerived = deriveHueShiftedPalette('#2B7FFF');
  assert.equal(blueDerived.family, 'blue');
  assert.ok(blueDerived.spark.startsWith('#'));

  // `-p #HEX`: shift color のみ任意 HEX へ変更し primary を保持
  const customShiftPal = resolveDesignPalette({
    keyColor: '#1F883D',
    shiftColor: '#FF4D8D',
  });
  assert.equal(customShiftPal.paletteMode, 'custom-shift');
  assert.equal(customShiftPal.keyColor, '#1F883D');
  assert.equal(customShiftPal.tokens.primary, '#1F883D');
  assert.equal(customShiftPal.tokens.shift, '#FF4D8D');
  assert.equal(customShiftPal.rainbowWave, false);

  // `-p`: Google 準拠の虹色ウェーブ
  const rainbowPal = resolveDesignPalette({
    keyColor: '#1F883D',
    rainbowWave: true,
  });
  assert.equal(rainbowPal.rainbowWave, true);
  assert.equal(rainbowPal.energyPalette, 'rainbow');
  assert.equal(rainbowPal.tokens.primary, '#1F883D');
});

test('Step 1: tokens がミュートなグレースケールの器を生成し WCAG AA (>= 4.5:1) と reduced-motion を保証する', () => {
  const palette = resolveDesignPalette({ keyColor: '#2B7FFF' });

  for (const scheme of ['dark', 'light']) {
    const tokenSet = generateSurfaceTokens({ palette, colorScheme: scheme, mode: 'utility' });
    assert.equal(tokenSet.contrastCheck.meetsAA, true, `scheme=${scheme} must meet WCAG AA`);
    assert.ok(tokenSet.contrastCheck.primaryOnBg >= 4.5);
    assert.ok(tokenSet.contrastCheck.primaryOnSurface >= 4.5);
    assert.ok(tokenSet.contrastCheck.secondaryOnSurface >= 4.5);

    const css = renderSurfaceTokensCss(tokenSet);
    assert.match(css, /:root\s*\{/);
    assert.match(css, /prefers-reduced-motion:\s*reduce/);
    assert.match(css, /overflow:\s*hidden;/);
    assert.match(css, /\[data-googlize-media="bleed"\][\s\S]*?border-radius:\s*0 !important;/);
    // プライマリ CTA は静止時フラット単色、圧力ブルーム＆中央放射グラデーションは最優先 Focal CTA（最大 1 箇所）のみに限定
    assert.match(css, /background:\s*var\(--googlize-primary\) !important;/);
    assert.match(css, /@keyframes googlizePressureBloom/);
    assert.match(css, /\[data-googlize-focal="true"\]::before[\s\S]*?radial-gradient\(ellipse var\(--googlize-bloom-rx/);
    assert.match(css, /html\[data-googlize-theme="true"\]\[data-googlize-rainbow="true"\] \[data-googlize-focal="true"\]::before/);
    assert.match(css, /filter:\s*blur\(var\(--googlize-bloom-blur/);
    assert.match(css, /\[data-googlize-focal="true"\]\.googlize-bloom::before/);
    assert.match(css, /\[data-googlize-focal="true"\]:is\(:active,\s*\.googlize-press\)\s*\{[^}]*transform:\s*scale\(1\.038\) !important;/);
    assert.doesNotMatch(css, /\[data-googlize-focal="true"\]:hover\s*\{[^}]*transform:/);
    assert.doesNotMatch(css, /\[data-googlize-btn="secondary"\]:hover\s*\{[^}]*transform:/);
    assert.doesNotMatch(css, /\[data-googlize-btn="primary"\]:hover\s*\{[^}]*transform:/);
    assert.doesNotMatch(css, /\[class\$="Card"\][^}]*:hover\s*\{[^}]*transform:/);
    assert.doesNotMatch(css, /mix-blend-mode:\s*screen;/);
    // 普遍原則: 特定サイトのクラス名特例パッチや position 強制上書きに依存せず、実測ロール属性で制御すること
    assert.doesNotMatch(css, /\[class\*="badge" i\][^}]*position:\s*relative;/);
    assert.doesNotMatch(css, /table:not\(\.itemlist\)/);
    assert.doesNotMatch(css, /:not\(\[class\*="explore" i\]\)/);
    assert.match(css, /\[data-googlize-pos="rel"\]\s*\{\s*position:\s*relative;/);
    assert.match(css, /table\[data-googlize-table="data"\]/);
    assert.match(css, /\[data-googlize-bar-size="compact"\]/);
    assert.match(css, /\[data-googlize-shape="rounded"\]/);
    // スロップ防止: 青みグレーやパステル系 tonal-accent 塗り潰しを使わない無彩色ニュートラル基調
    assert.doesNotMatch(css, /#F0F4F9/i);
    assert.doesNotMatch(css, /--googlize-tonal-accent/);
    // 広い同色縦余白を持つヘッダーのみナビのホバー領域を縦圧縮し、超薄型ヘッダーは ultra 圧縮
    assert.match(css, /\[data-googlize-compact-nav="true"\][\s\S]*?padding:\s*6px 12px !important;/);
    assert.match(css, /\[data-googlize-compact-nav="ultra"\][\s\S]*?padding:\s*2px 8px !important;/);
    // セマンティックなライブ／ステータス色やヘッダー背景色をグレーで奪わないこと
    assert.match(css, /:not\(\[class\*="tagline" i\]\)/);
    assert.doesNotMatch(css, /\.live-badge[^}]*background:\s*var\(--googlize-secondary-bg\)/);
    assert.doesNotMatch(css, /:is\(header, \[role="banner"\], \.topbar\)\s*\{\s*background:/);
    assert.match(css, /energy-bar\[data-googlize-managed="true"\]\s*:is\(form, \.prompt-bar, \.ai-prompt-bar\)\s*\{\s*width:\s*100% !important;/);
  }
  assert.ok(contrastRatio('#FFFFFF', '#000000') >= 20);
});

test('Step 2: @googlize/energy-ui が外部依存ゼロの ES Module として読み込め、待機・放置で無限アニメーションしない', () => {
  assert.equal(typeof EnergyUI.EnergyOrb, 'function');
  assert.equal(typeof EnergyUI.EnergyBar, 'function');
  assert.equal(typeof EnergyUI.EnergyPulse, 'function');
  assert.equal(typeof EnergyUI.registerEnergyUI, 'function');
  assert.ok(EnergyUI.ENERGY_PALETTES.blue);
  assert.ok(EnergyUI.ENERGY_PALETTES.green);
  assert.ok(EnergyUI.ENERGY_PALETTES.rainbow);
  assert.equal(EnergyUI.resolvePalette('blue', '#34A853').primary, '#34A853');
  assert.equal(EnergyUI.resolvePalette('blue', '#34A853', '#FF4D8D').shift, '#FF4D8D');
  assert.equal(EnergyUI.resolvePalette('rainbow', '#34A853').primary, '#4285F4');

  const energySrc = fs.readFileSync(
    path.resolve(import.meta.dirname, '../packages/energy-ui/src/google-energy-ui.js'),
    'utf8',
  );
  // 待機状態（idle）やフォーカス直後（listening）に無限ループ（infinite）アニメーションを使わないこと
  assert.doesNotMatch(energySrc, /:host\(\[state="idle"\]\)[^\n]*infinite/);
  assert.doesNotMatch(energySrc, /:host\(\[state="listening"\]\)[^\n]*infinite/);
  assert.match(energySrc, /energyBarListenRing 1\.75s linear forwards/);
  assert.match(energySrc, /energyEdgeSweepOnce 1\.75s linear forwards/);
  assert.match(energySrc, /:host\(\[state="idle"\]\)\s*\.a\s*\{\s*animation:\s*none;/);
});

test('Step 3: SVG と PNG（4x スーパーサンプリング + Lanczos）の変換と冪等性', () => {
  const palette = resolveDesignPalette({ keyColor: '#34A853' });

  // SVG 変換（有彩色ブランド塗りのみグラデーション化し、背景抜きカットアウトの無彩色は保持）+ 2 回目冪等性
  const rawSvg = '<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#34A853"/><circle cx="32" cy="32" r="12" fill="#0b0f17"/></svg>';
  const svg1 = applyGradientToSvg(rawSvg, palette);
  assert.equal(svg1.changed, true);
  assert.match(svg1.content, /data-googlize-managed="true"/);
  assert.match(svg1.content, /<linearGradient/);
  assert.match(svg1.content, /fill="#0b0f17"/);
  const svg2 = applyGradientToSvg(svg1.content, palette);
  assert.equal(svg2.changed, false);
  assert.equal(svg2.content, svg1.content);

  // PNG 変換（ロスレス・管理チャンク付き）+ 2 回目冪等性
  const size = 16;
  const rgba = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    rgba[i * 4 + 0] = 0x34;
    rgba[i * 4 + 1] = 0xa8;
    rgba[i * 4 + 2] = 0x53;
    rgba[i * 4 + 3] = 255;
  }
  const srcPng = encodePng(size, size, rgba);
  assert.equal(isPngGooglizeManaged(srcPng), false);

  const png1 = applyGradientToPngBuffer(srcPng, palette);
  assert.equal(png1.changed, true);
  assert.equal(isPngGooglizeManaged(png1.buffer), true);
  const decoded = decodePng(png1.buffer);
  assert.equal(decoded.width, size);
  assert.equal(decoded.height, size);
  assert.equal(decoded.managed, true);

  const png2 = applyGradientToPngBuffer(png1.buffer, palette);
  assert.equal(png2.changed, false);
});

test('Step 3: planner & applier のドライラン・書き込み・revert 完全復元', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'googlize-core-test-'));
  try {
    const htmlPath = path.join(tmpDir, 'index.html');
    const originalHtml = [
      '<!DOCTYPE html><html><head><title>T</title></head><body>',
      '<form id="ask" class="prompt-bar"><input name="prompt"/></form>',
      '</body></html>',
    ].join('\n');
    fs.writeFileSync(htmlPath, originalHtml, 'utf8');

    const plan = createTransformPlan({ rootDir: tmpDir, mode: 'utility' });
    assert.equal(plan.operations.length, 1);
    assert.ok(plan.unifiedDiff.includes('<energy-bar'));

    // デフォルトはドライラン（ファイル変更なし）
    const dryRes = applyTransformPlan(plan);
    assert.equal(dryRes.status, 'dry-run');
    assert.equal(fs.readFileSync(htmlPath, 'utf8'), originalHtml);

    // 実書き込み
    const writeRes = applyTransformPlan(plan, { write: true });
    assert.equal(writeRes.status, 'applied');
    assert.deepEqual(writeRes.appliedFiles, ['index.html']);
    assert.ok(fs.readFileSync(htmlPath, 'utf8').includes('data-googlize-managed="true"'));

    // revert で完全復元
    const revRes = revertProject(tmpDir);
    assert.equal(revRes.status, 'reverted');
    assert.equal(fs.readFileSync(htmlPath, 'utf8'), originalHtml);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
