/**
 * `googlize verify [dir]` コマンド実装
 * 除外要素非干渉・収束状態・構文・冪等性・prefers-reduced-motion を自動検証する
 */

import path from 'node:path';
import { verifyProject } from '../../../core/src/index.js';
import { resolveTarget } from '../target.js';

/**
 * プロジェクトの事後検証を実行する
 *
 * @param {string} [dir='.']
 * @param {{
 *   strict?: boolean,
 *   backupDir?: string,
 *   mode?: 'utility'|'dialogue',
 *   colorScheme?: 'dark'|'light',
 *   keyColor?: string,
 *   shiftColor?: string,
 *   rainbowWave?: boolean,
 *   theme?: string,
 * }} [options]
 */
export function runVerify(dir = '.', options = {}) {
  const target = resolveTarget(dir);
  return verifyProject(target.rootDir, {
    backupDir: options.backupDir,
    mode: options.mode,
    colorScheme: options.colorScheme,
    keyColor: options.keyColor,
    shiftColor: options.shiftColor,
    rainbowWave: options.rainbowWave,
    theme: options.theme,
    targetIds: target.targetIds,
  });
}

/**
 * 検証結果を人間可読形式で整形する
 */
export function formatVerifyOutput(dir, result) {
  const c = result.checks;
  const mark = (ok) => (ok ? 'PASS' : 'FAIL');
  const lines = [
    `[googlize verify] ${path.resolve(dir)}`,
    `Overall : ${result.passed ? 'PASSED' : 'FAILED'}`,
    `  [${mark(c.zeroExcludedModified)}] zeroExcludedModified (checked ${result.details.excludedFilesChecked} excluded files)`,
    `  [${mark(c.convergenceBound)}] convergenceBound (${result.details.managedEnergyElements} managed energy elements)`,
    `  [${mark(c.syntaxValid)}] syntaxValid`,
    `  [${mark(c.idempotent)}] idempotent (pending ops on re-plan: ${result.details.pendingOperationsOnReplan})`,
    `  [${mark(c.reducedMotionSupported)}] reducedMotionSupported`,
  ];
  if (result.errors && result.errors.length > 0) {
    lines.push('', '--- ERRORS ---');
    for (const err of result.errors) lines.push(`  - ${err}`);
  }
  return lines.join('\n');
}
