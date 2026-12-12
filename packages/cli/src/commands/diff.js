/**
 * `googlize diff [options] <PATH>` コマンド実装
 * ファイルを一切書き換えずに Unified Diff のみをプレビュー出力する
 */

import { createTransformPlan } from '../../../core/src/index.js';
import { resolveTarget } from '../target.js';

/**
 * 非破壊で Unified Diff を計算する
 *
 * @param {string} [targetPath='.']
 * @param {object} [options]
 */
export function runDiff(targetPath = '.', options = {}) {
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

  return {
    target: target.displayTarget,
    planId: plan.planId,
    changedFiles: plan.operations.map((op) => op.path),
    excludedUntouched: plan.excludedUntouched,
    unifiedDiff: plan.unifiedDiff,
  };
}

/**
 * Diff 出力を整形する
 */
export function formatDiffOutput(result) {
  if (!result.unifiedDiff) {
    return `[googlize diff] ${result.target}\nNo changes (0 diff lines).`;
  }
  return result.unifiedDiff.trimEnd();
}
