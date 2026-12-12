/**
 * `googlize [options] <PATH>` ダイレクト実行コマンド実装
 *
 * 最低限の必須インターフェース:
 *   - `googlize "PATH"`               : 指定のサイトを安全バックアップ付きで Googlize 適用＆自動検証
 *   - `googlize -p #HEX "PATH"`       : カラーパレットの shift color を任意 HEX に変更して Googlize
 *   - `googlize -p "PATH"`            : ヒューシフト準拠コンポーネントを Google 準拠の虹色ウェーブにして Googlize
 */

import {
  createTransformPlan,
  applyTransformPlan,
  verifyProject,
} from '../../../core/src/index.js';
import { resolveTarget } from '../target.js';

/**
 * 指定のディレクトリまたは単一 HTML ファイルを一気通貫で Googlize する。
 * `--dry-run` 指定時は非破壊プレビューのみを返す。
 *
 * @param {string} [targetPath='.']
 * @param {{
 *   dryRun?: boolean,
 *   backupDir?: string,
 *   mode?: 'utility'|'dialogue',
 *   colorScheme?: 'dark'|'light',
 *   keyColor?: string,
 *   shiftColor?: string,
 *   rainbowWave?: boolean,
 *   theme?: string,
 *   extraExcludeGlobs?: string[],
 *   skipVerify?: boolean,
 * }} [options]
 */
export function runGooglize(targetPath = '.', options = {}) {
  const target = resolveTarget(targetPath);
  const plan = createTransformPlan({
    rootDir: target.rootDir,
    targetIds: target.targetIds,
    mode: options.mode,
    colorScheme: options.colorScheme,
    keyColor: options.keyColor,
    shiftColor: options.shiftColor,
    rainbowWave: options.rainbowWave,
    theme: options.theme,
    extraExcludeGlobs: options.extraExcludeGlobs,
  });

  const isDryRun = options.dryRun === true;
  const applyResult = applyTransformPlan(plan, {
    dryRun: isDryRun,
    write: !isDryRun,
    backupDir: options.backupDir,
  });

  let verifyResult = null;
  if (!isDryRun && options.skipVerify !== true) {
    verifyResult = verifyProject(target.rootDir, {
      planId: plan.planId,
      backupDir: options.backupDir,
      mode: plan.mode,
      colorScheme: plan.colorScheme,
      keyColor: plan.palette.keyColor,
      shiftColor: plan.palette.shiftColor,
      rainbowWave: plan.palette.rainbowWave,
      theme: options.theme,
      targetIds: target.targetIds,
    });
  }

  return {
    target: target.displayTarget,
    rootDir: target.rootDir,
    isFile: target.isFile,
    planId: plan.planId,
    status: applyResult.status,
    mode: plan.mode,
    colorScheme: plan.colorScheme,
    paletteTokens: plan.paletteTokens,
    appliedFiles: applyResult.appliedFiles,
    plannedFiles: applyResult.plannedFiles || applyResult.appliedFiles,
    skippedExcluded: applyResult.skippedExcluded,
    backupRef: applyResult.backupRef,
    unifiedDiff: applyResult.unifiedDiff,
    verify: verifyResult,
    excludedUntouched: true,
  };
}

/**
 * ダイレクト実行結果を人間可読形式で整形する
 */
export function formatGooglizeOutput(result) {
  const pt = result.paletteTokens;
  const waveLabel = pt.rainbowWave
    ? 'Google Rainbow Wave (4-color AI Mode)'
    : pt.shiftColor
      ? `Custom Shift (${pt.shiftColor})`
      : 'Hue-Shift (Reference-Anchored)';

  const lines = [
    `[googlize] ${result.target}`,
    `Plan ID : ${result.planId}`,
    `Status  : ${result.status}`,
    `Palette : ${pt.paletteMode} | Wave: ${waveLabel}`,
    `Tokens  : primary=${pt.primary}, shift=${pt.shift}, glow=${pt.glow}, spark=${pt.spark}`,
    `Files   : ${result.appliedFiles.length} updated | Excluded protected: ${result.skippedExcluded.length}`,
  ];

  if (result.backupRef) {
    lines.push(`Backup  : ${result.backupRef} (restore with: googlize revert "${result.rootDir}" --yes)`);
  }

  if (result.status === 'dry-run') {
    lines.push('Note    : Dry-run preview (no files written). Omit --dry-run to apply.');
    if (result.unifiedDiff) {
      lines.push('', result.unifiedDiff.trimEnd());
    }
  } else if (result.appliedFiles.length > 0) {
    lines.push('', '--- UPDATED FILES ---');
    for (const f of result.appliedFiles) {
      lines.push(`  [GOOGLIZED] ${f}`);
    }
  } else if (result.status === 'no-op') {
    lines.push('Note    : Already Googlized or no eligible targets (0 changes).');
  }

  if (result.verify) {
    const v = result.verify;
    lines.push(`Verify  : ${v.passed ? 'PASSED' : 'FAILED'} (excludedModified=0:${v.checks.zeroExcludedModified}, idempotent:${v.checks.idempotent}, reducedMotion:${v.checks.reducedMotionSupported})`);
    if (!v.passed && v.errors?.length) {
      for (const err of v.errors) lines.push(`  [ERROR] ${err}`);
    }
  }

  return lines.join('\n');
}
