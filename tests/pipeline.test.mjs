/**
 * Section 6 受け入れ基準（Definition of Done）統合テスト:
 *   1. 必須ネガティブテスト通過:
 *      hybrid-game-ai-app（Three.js ゲームループ・Perlin ノイズ地形生成・GLSL シェーダー・
 *      dist/bundle.min.js + ブランドロゴ・AI プロンプトバー混在）に対し
 *      scan -> plan -> apply -> verify を実行したとき、ゲーム関連・自動生成ファイルへの
 *      変更が 0 件であり、ブランドロゴと AI プロンプトバーのみが変換されること。
 *   2. 冪等性テスト通過:
 *      apply --write を連続 2 回実行しても、2 回目の差分が 0 行であること。
 *   3. 両パッケージ独立動作 & 同一出力保証:
 *      @googlize/cli と @googlize/harness-plugin が同一の @googlize/core を使い、
 *      同一の判定・同一の planId・同一のトークン・同一の Unified Diff を返すこと。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as cli from '../packages/cli/src/index.js';
import { createHarnessPlugin } from '../packages/harness-plugin/src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_HYBRID = path.resolve(__dirname, './fixtures/hybrid-game-ai-app');

const EXCLUDED_GAME_FILES = [
  'src/game/engine.js',
  'src/game/terrain.js',
  'src/shaders/water.glsl',
  'dist/bundle.min.js',
];

function snapshotFiles(rootDir, relPaths) {
  const snap = {};
  for (const rel of relPaths) {
    snap[rel] = fs.readFileSync(path.join(rootDir, rel), 'utf8');
  }
  return snap;
}

test('DoD 1 & DoD 2: hybrid-game-ai-app 必須ネガティブテスト（除外変更 0 件）と連続 2 回適用の冪等性', () => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'googlize-dod-hybrid-'));
  fs.cpSync(FIXTURE_HYBRID, workDir, { recursive: true });

  const excludedBefore = snapshotFiles(workDir, EXCLUDED_GAME_FILES);
  const originalHtml = fs.readFileSync(path.join(workDir, 'index.html'), 'utf8');
  const canvasMatchBefore = originalHtml.match(/<canvas\b[^>]*>[\s\S]*?<\/canvas>/i)?.[0];
  const smilSvgBefore = originalHtml.match(/<svg\s+id="hud-radar-anim"[\s\S]*?<\/svg>/i)?.[0];

  try {
    // Stage 1: Scan
    const scanReport = cli.scan(workDir);
    const excludedIds = new Set(scanReport.excluded.map((e) => e.path));
    for (const exFile of EXCLUDED_GAME_FILES) {
      assert.equal(excludedIds.has(exFile), true, `${exFile} must be classified as excluded`);
    }
    assert.equal(
      scanReport.excluded.some((e) => e.id === 'index.html::<canvas#game-canvas>'),
      true,
      'Embedded <canvas#game-canvas> must be excluded',
    );
    assert.equal(
      scanReport.excluded.some((e) => e.id === 'index.html::<svg id="hud-radar-anim">'),
      true,
      'Embedded SMIL SVG must be excluded',
    );

    // Stage 2 & 3: Plan
    const planView = cli.plan(workDir, { mode: 'utility' });
    assert.equal(planView.excludedUntouched, true);
    assert.equal(planView.paletteTokens.paletteMode, 'reference-anchored');
    assert.equal(planView.paletteTokens.keyColor, '#34A853'); // ブランド元色を自動抽出して固定
    const plannedPaths = planView.operations.map((op) => op.path).sort();
    assert.deepEqual(plannedPaths, ['assets/brand-logo.svg', 'index.html']);

    // Stage 4: Apply #1 (--write)
    const apply1 = cli.apply(workDir, { write: true, mode: 'utility' });
    assert.equal(apply1.status, 'applied');
    assert.deepEqual([...apply1.appliedFiles].sort(), ['assets/brand-logo.svg', 'index.html']);

    // 除外対象ゲームファイル・シェーダー・自動生成物への変更が 0 件であること
    const excludedAfter = snapshotFiles(workDir, EXCLUDED_GAME_FILES);
    for (const exFile of EXCLUDED_GAME_FILES) {
      assert.equal(
        excludedAfter[exFile],
        excludedBefore[exFile],
        `Excluded file ${exFile} MUST have 0 changes`,
      );
    }

    // 混在 HTML 内の <canvas> と SMIL <svg> が 1 文字も変更されていないこと
    const updatedHtml = fs.readFileSync(path.join(workDir, 'index.html'), 'utf8');
    const canvasMatchAfter = updatedHtml.match(/<canvas\b[^>]*>[\s\S]*?<\/canvas>/i)?.[0];
    const smilSvgAfter = updatedHtml.match(/<svg\s+id="hud-radar-anim"[\s\S]*?<\/svg>/i)?.[0];
    assert.equal(canvasMatchAfter, canvasMatchBefore);
    assert.equal(smilSvgAfter, smilSvgBefore);

    // ブランドロゴと AI プロンプトバーのみが正しく変換されていること
    const updatedLogo = fs.readFileSync(path.join(workDir, 'assets/brand-logo.svg'), 'utf8');
    assert.match(updatedLogo, /data-googlize-managed="true"/);
    assert.match(updatedLogo, /<linearGradient/);
    assert.match(updatedHtml, /<energy-bar\b[^>]*data-googlize-managed="true"[^>]*state="idle"/);
    assert.match(updatedHtml, /data-googlize-converge="responding"/);
    assert.match(updatedHtml, /prefers-reduced-motion:\s*reduce/);

    // Stage 5: Verify
    const verifyRes = cli.verify(workDir, { strict: true });
    assert.equal(verifyRes.passed, true, `Verify errors: ${verifyRes.errors.join(', ')}`);
    assert.equal(verifyRes.checks.zeroExcludedModified, true);
    assert.equal(verifyRes.checks.convergenceBound, true);
    assert.equal(verifyRes.checks.syntaxValid, true);
    assert.equal(verifyRes.checks.idempotent, true);
    assert.equal(verifyRes.checks.reducedMotionSupported, true);

    // DoD 2: 冪等性テスト — apply --write を連続 2 回実行しても 2 回目の差分が 0 行
    const apply2 = cli.apply(workDir, { write: true, mode: 'utility' });
    assert.equal(apply2.status, 'no-op');
    assert.deepEqual(apply2.appliedFiles, []);
    assert.equal(apply2.unifiedDiff, '');
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('DoD 3: @googlize/cli と @googlize/harness-plugin が同一の @googlize/core で完全に同一の判定・出力を返す', async () => {
  const workDirCli = fs.mkdtempSync(path.join(os.tmpdir(), 'googlize-parity-cli-'));
  const workDirPlugin = fs.mkdtempSync(path.join(os.tmpdir(), 'googlize-parity-plugin-'));
  fs.cpSync(FIXTURE_HYBRID, workDirCli, { recursive: true });
  fs.cpSync(FIXTURE_HYBRID, workDirPlugin, { recursive: true });

  const plugin = createHarnessPlugin();
  plugin.reset();

  try {
    // 1. Scan 結果の完全一致
    const cliScan = cli.scan(workDirCli);
    const pluginScan = await plugin.invokeTool('googlize_scan', { rootDir: workDirPlugin });
    assert.deepEqual(cliScan, pluginScan);

    // 2. Plan 結果の完全一致（planId / paletteTokens / operations / unifiedDiff / excludedUntouched）
    const cliPlan = cli.plan(workDirCli, { mode: 'utility' });
    const pluginPlan = await plugin.invokeTool('googlize_plan', {
      rootDir: workDirPlugin,
      mode: 'utility',
    });

    assert.equal(cliPlan.planId, pluginPlan.planId);
    assert.deepEqual(cliPlan.paletteTokens, pluginPlan.paletteTokens);
    assert.deepEqual(cliPlan.operations, pluginPlan.operations);
    assert.equal(cliPlan.unifiedDiff, pluginPlan.unifiedDiff);
    assert.equal(cliPlan.excludedUntouched, pluginPlan.excludedUntouched);

    // 3. Apply 結果（適用ファイル一覧・最終ファイル内容）の完全一致
    const cliApply = cli.apply(workDirCli, { write: true, mode: 'utility' });
    const pluginApply = await plugin.invokeTool('googlize_apply', {
      planId: pluginPlan.planId,
      dryRun: false,
      confirmWrite: true,
    });

    assert.deepEqual(cliApply.appliedFiles, pluginApply.appliedFiles);
    assert.deepEqual(cliApply.skippedExcluded, pluginApply.skippedExcluded);
    assert.equal(
      fs.readFileSync(path.join(workDirCli, 'index.html'), 'utf8'),
      fs.readFileSync(path.join(workDirPlugin, 'index.html'), 'utf8'),
    );
    assert.equal(
      fs.readFileSync(path.join(workDirCli, 'assets/brand-logo.svg'), 'utf8'),
      fs.readFileSync(path.join(workDirPlugin, 'assets/brand-logo.svg'), 'utf8'),
    );

    // 4. Verify 結果の一致
    const cliVerify = cli.verify(workDirCli, { strict: true });
    const pluginVerify = await plugin.invokeTool('googlize_verify', {
      rootDir: workDirPlugin,
      planId: pluginPlan.planId,
    });
    assert.equal(cliVerify.passed, true);
    assert.equal(pluginVerify.passed, true);
    assert.deepEqual(cliVerify.checks, pluginVerify.checks);
  } finally {
    fs.rmSync(workDirCli, { recursive: true, force: true });
    fs.rmSync(workDirPlugin, { recursive: true, force: true });
  }
});
