/**
 * Step 4 テスト: @googlize/cli
 * bin/googlize.mjs の全サブコマンド（scan / plan / apply --dry-run / apply --write / verify --strict / revert --yes）検証
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_BIN = path.resolve(__dirname, '../packages/cli/bin/googlize.mjs');
const FIXTURE_PROD = path.resolve(__dirname, './fixtures/productivity-webapp');

function runCliBin(args) {
  return execFileSync(process.execPath, [CLI_BIN, ...args], {
    encoding: 'utf8',
  });
}

test('Step 4: googlize CLI が productivity-webapp フィクスチャ上で全サブコマンドを完走する', () => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'googlize-cli-test-'));
  fs.cpSync(FIXTURE_PROD, workDir, { recursive: true });

  const originalIndex = fs.readFileSync(path.join(workDir, 'index.html'), 'utf8');
  const originalLegacy = fs.readFileSync(path.join(workDir, 'legacy/custom-ignored.html'), 'utf8');

  try {
    // 1. scan --json --out
    const outFile = path.join(workDir, 'scan-report.json');
    const scanStdout = runCliBin(['scan', workDir, '--json', '--out', outFile]);
    const scanReport = JSON.parse(scanStdout);
    assert.equal(fs.existsSync(outFile), true);
    assert.ok(scanReport.summary.staticCount > 0);
    assert.ok(scanReport.summary.dynamicCount > 0);
    // googlize.config.json の excludeGlobs: ["legacy/**"] が機能していること
    assert.equal(
      scanReport.excluded.some((e) => e.path === 'legacy/custom-ignored.html'),
      true,
    );
    fs.rmSync(outFile);

    // 2. plan --mode utility --json
    const planStdout = runCliBin(['plan', workDir, '--mode', 'utility', '--json']);
    const planData = JSON.parse(planStdout);
    assert.equal(planData.excludedUntouched, true);
    assert.equal(planData.paletteTokens.keyColor, '#2B7FFF');
    assert.ok(planData.operations.length >= 2);
    assert.ok(planData.unifiedDiff.includes('<energy-bar'));
    assert.ok(planData.unifiedDiff.includes('<energy-pulse'));
    assert.ok(planData.unifiedDiff.includes('<energy-orb'));

    // 3. apply（既定は --dry-run：ファイルを書き換えない）
    const dryStdout = runCliBin(['apply', workDir, '--json']);
    const dryData = JSON.parse(dryStdout);
    assert.equal(dryData.status, 'dry-run');
    assert.equal(fs.readFileSync(path.join(workDir, 'index.html'), 'utf8'), originalIndex);

    // 4. apply --write
    const writeStdout = runCliBin(['apply', workDir, '--write', '--json']);
    const writeData = JSON.parse(writeStdout);
    assert.equal(writeData.status, 'applied');
    assert.ok(writeData.appliedFiles.includes('index.html'));
    assert.ok(writeData.appliedFiles.includes('assets/app-icon.svg'));
    assert.equal(writeData.appliedFiles.includes('legacy/custom-ignored.html'), false);
    assert.equal(
      fs.readFileSync(path.join(workDir, 'legacy/custom-ignored.html'), 'utf8'),
      originalLegacy,
    );

    // 5. verify --strict
    const verifyStdout = runCliBin(['verify', workDir, '--strict', '--json']);
    const verifyData = JSON.parse(verifyStdout);
    assert.equal(verifyData.passed, true);
    assert.equal(verifyData.checks.zeroExcludedModified, true);
    assert.equal(verifyData.checks.convergenceBound, true);
    assert.equal(verifyData.checks.syntaxValid, true);
    assert.equal(verifyData.checks.idempotent, true);
    assert.equal(verifyData.checks.reducedMotionSupported, true);

    // 6. revert --yes（完全復元）
    const revertStdout = runCliBin(['revert', workDir, '--yes', '--json']);
    const revertData = JSON.parse(revertStdout);
    assert.equal(revertData.status, 'reverted');
    assert.equal(fs.readFileSync(path.join(workDir, 'index.html'), 'utf8'), originalIndex);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});
