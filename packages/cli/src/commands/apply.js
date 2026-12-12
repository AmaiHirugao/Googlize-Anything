/**
 * `googlize apply [dir]` コマンド実装
 * 既定は --dry-run。--write が明示された場合のみバックアップを作成して書き込む。
 */

import path from 'node:path';
import { createTransformPlan, applyTransformPlan } from '../../../core/src/index.js';
import { resolveTarget } from '../target.js';

/**
 * 変換計画を適用する（既定はドライラン）
 *
 * @param {string} [dir='.']
 * @param {{
 *   dryRun?: boolean,
 *   write?: boolean,
 *   backupDir?: string,
 *   mode?: 'utility'|'dialogue',
 *   colorScheme?: 'dark'|'light',
 *   keyColor?: string,
 *   shiftColor?: string,
 *   rainbowWave?: boolean,
 *   theme?: string,
 *   targetIds?: string[],
 *   extraExcludeGlobs?: string[],
 * }} [options]
 */
export function runApply(dir = '.', options = {}) {
  const target = resolveTarget(dir);
  const plan = createTransformPlan({
    rootDir: target.rootDir,
    mode: options.mode,
    colorScheme: options.colorScheme,
    keyColor: options.keyColor,
    shiftColor: options.shiftColor,
    rainbowWave: options.rainbowWave,
    theme: options.theme,
    targetIds: options.targetIds || target.targetIds,
    extraExcludeGlobs: options.extraExcludeGlobs,
  });

  const isWrite = options.write === true && options.dryRun !== true;

  return applyTransformPlan(plan, {
    dryRun: !isWrite,
    write: isWrite,
    backupDir: options.backupDir,
  });
}

/**
 * 適用結果を人間可読形式で整形する
 */
export function formatApplyOutput(dir, result) {
  const lines = [
    `[googlize apply] ${path.resolve(dir)}`,
    `Plan ID : ${result.planId}`,
    `Status  : ${result.status}`,
    `Applied : ${result.appliedFiles.length} file(s) | Skipped Excluded: ${result.skippedExcluded.length}`,
  ];
  if (result.backupRef) {
    lines.push(`Backup  : ${result.backupRef}`);
  }
  if (result.status === 'dry-run') {
    lines.push('Note    : Dry-run mode (default). Pass --write to apply changes to disk.');
    if (result.unifiedDiff) {
      lines.push('', result.unifiedDiff.trimEnd());
    }
  } else if (result.appliedFiles.length > 0) {
    lines.push('', '--- APPLIED FILES ---');
    for (const f of result.appliedFiles) {
      lines.push(`  [UPDATED] ${f}`);
    }
  }
  return lines.join('\n');
}
