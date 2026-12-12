/**
 * Step 5 テスト: @googlize/harness-plugin
 * ツール呼び出し契約（JSON Schema バリデーション・ドライラン既定・emitDiffOnly・ライフサイクルフック・決定論的 planId）
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PLUGIN_MANIFEST,
  TOOL_DEFINITIONS,
  createHarnessPlugin,
  executeSlashCommand,
} from '../packages/harness-plugin/src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_PROD = path.resolve(__dirname, './fixtures/productivity-webapp');

test('Step 5: plugin.manifest.json が 5 ツール（/googlize コマンド含む）と推奨ワークフローを宣言している', () => {
  assert.equal(PLUGIN_MANIFEST.name, '@googlize/harness-plugin');
  assert.equal(PLUGIN_MANIFEST.capabilities.dryRunByDefault, true);
  assert.equal(PLUGIN_MANIFEST.capabilities.virtualFsDiffOnly, true);
  assert.equal(PLUGIN_MANIFEST.capabilities.statelessDeterministic, true);

  const names = TOOL_DEFINITIONS.map((t) => t.name);
  assert.deepEqual(names, [
    'googlize_scan',
    'googlize_plan',
    'googlize_apply',
    'googlize_verify',
    'googlize_command',
  ]);
});

test('Step 5: JSON Schema バリデーションとライフサイクルフックが機能する', async () => {
  const hookEvents = [];
  const plugin = createHarnessPlugin({
    hooks: {
      onBeforeToolCall: ({ toolName }) => hookEvents.push(`before:${toolName}`),
      onAfterToolCall: ({ toolName }) => hookEvents.push(`after:${toolName}`),
      onError: ({ toolName }) => hookEvents.push(`error:${toolName}`),
    },
  });

  // 不正な入力（required 欠如）
  await assert.rejects(
    () => plugin.invokeTool('googlize_scan', {}),
    (err) => err.code === 'ERR_SCHEMA_VALIDATION',
  );

  // 不正な mode enum
  await assert.rejects(
    () => plugin.invokeTool('googlize_plan', { rootDir: FIXTURE_PROD, mode: 'invalid' }),
    (err) => err.code === 'ERR_SCHEMA_VALIDATION',
  );

  // 不正な HEX パターン
  await assert.rejects(
    () => plugin.invokeTool('googlize_plan', { rootDir: FIXTURE_PROD, keyColor: 'not-a-hex' }),
    (err) => err.code === 'ERR_SCHEMA_VALIDATION',
  );

  // 正常呼び出しで before / after フック発火
  const scanRes = await plugin.invokeTool('googlize_scan', { rootDir: FIXTURE_PROD });
  assert.ok(scanRes.summary.totalAnalyzed > 0);
  assert.equal(hookEvents.includes('before:googlize_scan'), true);
  assert.equal(hookEvents.includes('after:googlize_scan'), true);
});

test('Step 5: ドライラン既定強制・emitDiffOnly・決定論的 planId・confirmWrite 適用・verify', async () => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'googlize-plugin-test-'));
  fs.cpSync(FIXTURE_PROD, workDir, { recursive: true });
  const originalHtml = fs.readFileSync(path.join(workDir, 'index.html'), 'utf8');

  const plugin = createHarnessPlugin();
  plugin.reset();

  try {
    // 同一状態に対して 2 回 googlize_plan を呼んでも完全に同一の planId と Diff を返す（決定論的）
    const plan1 = await plugin.invokeTool('googlize_plan', {
      rootDir: workDir,
      mode: 'dialogue',
    });
    const plan2 = await plugin.invokeTool('googlize_plan', {
      rootDir: workDir,
      mode: 'dialogue',
    });
    assert.equal(plan1.planId, plan2.planId);
    assert.equal(plan1.unifiedDiff, plan2.unifiedDiff);
    assert.equal(plan1.excludedUntouched, true);

    // confirmWrite 未指定では dryRun: false を渡しても安全のためドライラン強制
    const safeDry = await plugin.invokeTool('googlize_apply', {
      planId: plan1.planId,
      dryRun: false,
    });
    assert.equal(safeDry.status, 'dry-run');
    assert.deepEqual(safeDry.appliedFiles, []);
    assert.equal(fs.readFileSync(path.join(workDir, 'index.html'), 'utf8'), originalHtml);

    // emitDiffOnly: true（仮想 FS 向けパッチ返却のみ）
    const diffOnly = await plugin.invokeTool('googlize_apply', {
      planId: plan1.planId,
      emitDiffOnly: true,
    });
    assert.equal(diffOnly.status, 'diff-only');
    assert.ok(diffOnly.unifiedDiff.includes('<energy-bar'));
    assert.equal(fs.readFileSync(path.join(workDir, 'index.html'), 'utf8'), originalHtml);

    // confirmWrite: true かつ dryRun: false で初めて実書き込み
    const applied = await plugin.invokeTool('googlize_apply', {
      planId: plan1.planId,
      dryRun: false,
      confirmWrite: true,
    });
    assert.equal(applied.status, 'applied');
    assert.ok(applied.appliedFiles.includes('index.html'));

    // googlize_verify が全チェック通過
    const verified = await plugin.invokeTool('googlize_verify', {
      rootDir: workDir,
      planId: plan1.planId,
    });
    assert.equal(verified.passed, true);
    assert.equal(verified.checks.zeroExcludedModified, true);
    assert.equal(verified.checks.syntaxValid, true);
    assert.equal(verified.checks.idempotent, true);
    assert.equal(verified.checks.reducedMotionSupported, true);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('Step 5b: プラグイン `/googlize ...` スラッシュコマンドが CLI と同一仕様で実行できる', async () => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'googlize-slash-cmd-'));
  fs.cpSync(FIXTURE_PROD, workDir, { recursive: true });
  const originalHtml = fs.readFileSync(path.join(workDir, 'index.html'), 'utf8');

  try {
    // `/googlize -p #FF4D8D "<PATH>"`
    const shiftOut = await executeSlashCommand(`/googlize -p #FF4D8D "${workDir}" --json`);
    assert.equal(shiftOut.exitCode, 0);
    assert.equal(shiftOut.data.paletteTokens.shift, '#FF4D8D');
    assert.equal(shiftOut.data.verify.passed, true);

    // `/googlize revert "<PATH>" -y`
    const revOut = await executeSlashCommand(`/googlize revert "${workDir}" -y --json`);
    assert.equal(revOut.exitCode, 0);
    assert.equal(fs.readFileSync(path.join(workDir, 'index.html'), 'utf8'), originalHtml);

    // `/googlize -p "<PATH>"`（Google 虹色ウェーブ）
    const rainbowOut = await executeSlashCommand(`/googlize -p "${workDir}" --json`);
    assert.equal(rainbowOut.exitCode, 0);
    assert.equal(rainbowOut.data.paletteTokens.rainbowWave, true);
    assert.equal(rainbowOut.data.verify.passed, true);
    const updatedHtml = fs.readFileSync(path.join(workDir, 'index.html'), 'utf8');
    assert.match(updatedHtml, /data-googlize-rainbow="true"/);
    assert.match(updatedHtml, /palette="rainbow"/);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});
