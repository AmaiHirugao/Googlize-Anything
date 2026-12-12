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

test('Step 4b: ダイレクト実行 `googlize "PATH"`, `-p #HEX`, `-p`（虹色ウェーブ）, 単一ファイル指定 & 新規コマンド群', () => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'googlize-cli-direct-'));
  fs.cpSync(FIXTURE_PROD, workDir, { recursive: true });
  const originalIndex = fs.readFileSync(path.join(workDir, 'index.html'), 'utf8');

  try {
    // 1. --version
    const verOut = runCliBin(['--version']).trim();
    assert.match(verOut, /^googlize v\d+\.\d+\.\d+$/);

    // 2. palette 診断（通常・-p #HEX・-p 虹色）
    const palCustom = JSON.parse(runCliBin(['palette', '-p', '#FF4D8D', workDir, '--json']));
    assert.equal(palCustom.paletteMode, 'custom-shift');
    assert.equal(palCustom.tokens.primary, '#2B7FFF');
    assert.equal(palCustom.tokens.shift, '#FF4D8D');
    assert.equal(palCustom.rainbowWave, false);

    const palRainbow = JSON.parse(runCliBin(['palette', '-p', workDir, '--json']));
    assert.equal(palRainbow.rainbowWave, true);
    assert.equal(palRainbow.energyPalette, 'rainbow');

    // 3. diff（非破壊）
    const diffOut = runCliBin(['diff', '-p', workDir]);
    assert.ok(diffOut.includes('data-googlize-rainbow="true"'));
    assert.ok(diffOut.includes('palette="rainbow"'));
    assert.equal(fs.readFileSync(path.join(workDir, 'index.html'), 'utf8'), originalIndex);

    // 4. ダイレクト実行 `googlize -p #FF4D8D "<PATH>"`（shift color 変更して適用＆検証）
    const shiftRes = JSON.parse(runCliBin(['-p', '#FF4D8D', workDir, '--json']));
    assert.equal(shiftRes.status, 'applied');
    assert.equal(shiftRes.paletteTokens.shift, '#FF4D8D');
    assert.equal(shiftRes.verify.passed, true);
    const shiftHtml = fs.readFileSync(path.join(workDir, 'index.html'), 'utf8');
    assert.match(shiftHtml, /--googlize-shift:\s*#FF4D8D;/);
    assert.match(shiftHtml, /<energy-bar\b[^>]*shift-color="#FF4D8D"/);

    // 5. status 確認 -> revert -y
    const stApplied = JSON.parse(runCliBin(['status', workDir, '--json']));
    assert.equal(stApplied.googlized, true);
    assert.equal(stApplied.latestBackup.shiftColor, '#FF4D8D');
    runCliBin(['revert', workDir, '-y']);
    assert.equal(fs.readFileSync(path.join(workDir, 'index.html'), 'utf8'), originalIndex);

    // 6. ダイレクト実行 `googlize -p "<PATH>"`（Google 虹色ウェーブ適用＆検証）
    const rainbowRes = JSON.parse(runCliBin(['-p', workDir, '--json']));
    assert.equal(rainbowRes.status, 'applied');
    assert.equal(rainbowRes.paletteTokens.rainbowWave, true);
    assert.equal(rainbowRes.verify.passed, true);
    const rainbowHtml = fs.readFileSync(path.join(workDir, 'index.html'), 'utf8');
    assert.match(rainbowHtml, /<html\b[^>]*data-googlize-rainbow="true"/);
    assert.match(rainbowHtml, /<energy-bar\b[^>]*palette="rainbow"/);
    const stRainbow = JSON.parse(runCliBin(['status', workDir, '--json']));
    assert.equal(stRainbow.rainbowWave, true);

    runCliBin(['revert', workDir, '-y']);

    // 7. ダイレクト実行 `googlize "<SINGLE_FILE_PATH>"`（単一 HTML ファイル指定）
    const singleFilePath = path.join(workDir, 'index.html');
    const singleRes = JSON.parse(runCliBin([singleFilePath, '--json']));
    assert.equal(singleRes.isFile, true);
    assert.equal(singleRes.status, 'applied');
    assert.deepEqual(singleRes.appliedFiles, ['index.html']);
    assert.equal(singleRes.verify.passed, true);
    runCliBin(['revert', workDir, '-y']);

    // 8. init（既存保護 & --force 上書き）
    const initDir = fs.mkdtempSync(path.join(os.tmpdir(), 'googlize-cli-init-'));
    try {
      const initCreated = JSON.parse(runCliBin(['init', initDir, '-p', '--json']));
      assert.equal(initCreated.status, 'created');
      assert.equal(initCreated.config.rainbowWave, true);
      assert.equal(fs.existsSync(path.join(initDir, 'googlize.config.json')), true);
      const initForced = JSON.parse(runCliBin(['init', initDir, '--force', '-p', '#00D2FF', '--json']));
      assert.equal(initForced.status, 'created');
      assert.equal(initForced.config.shiftColor, '#00D2FF');
    } finally {
      fs.rmSync(initDir, { recursive: true, force: true });
    }

    // 9. 不正 HEX エラーハンドリング
    assert.throws(
      () => runCliBin(['-p', '#ZZZZZZ', workDir]),
      (err) => err.status === 1 && /Invalid HEX color/i.test(String(err.stderr)),
    );
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});
