/**
 * `googlize plan [dir]` コマンド実装
 * 非破壊で TransformPlan JSON と Unified Diff プレビューを生成する
 */

import path from 'node:path';
import { createTransformPlan } from '../../../core/src/index.js';

/**
 * 変換計画を生成する（非破壊）
 *
 * @param {string} [dir='.']
 * @param {{ mode?: 'utility'|'dialogue', keyColor?: string, theme?: string, targetIds?: string[] }} [options]
 */
export function runPlan(dir = '.', options = {}) {
  const plan = createTransformPlan({
    rootDir: path.resolve(dir),
    mode: options.mode,
    keyColor: options.keyColor,
    theme: options.theme,
    targetIds: options.targetIds,
    extraExcludeGlobs: options.extraExcludeGlobs,
  });

  // シリアライズ安全な出力ビュー（バイナリ Buffer はメタ情報のみ）
  const publicOperations = plan.operations.map((op) => ({
    id: op.id,
    path: op.path,
    type: op.type,
    category: op.category,
    module: op.module,
    isBinary: Boolean(op.isBinary),
    actions: op.actions,
  }));

  return {
    planId: plan.planId,
    mode: plan.mode,
    paletteTokens: plan.paletteTokens,
    scanSummary: plan.scanSummary,
    operations: publicOperations,
    unifiedDiff: plan.unifiedDiff,
    excludedFiles: plan.excludedFiles,
    excludedElements: plan.excludedElements,
    excludedUntouched: plan.excludedUntouched,
    _rawPlan: plan,
  };
}

/**
 * 変換計画を人間可読形式で整形する
 */
export function formatPlanOutput(dir, planView) {
  const lines = [
    `[googlize plan] ${path.resolve(dir)}`,
    `Plan ID : ${planView.planId}`,
    `Mode    : ${planView.mode} | Palette: ${planView.paletteTokens.paletteMode} (key: ${planView.paletteTokens.keyColor})`,
    `Tokens  : primary=${planView.paletteTokens.primary}, shift=${planView.paletteTokens.shift}, glow=${planView.paletteTokens.glow}, spark=${planView.paletteTokens.spark}`,
    `Ops     : ${planView.operations.length} file(s) | Excluded Untouched: ${planView.excludedUntouched} (${planView.excludedFiles.length} excluded files)`,
  ];

  if (planView.operations.length > 0) {
    lines.push('', '--- PLANNED OPERATIONS ---');
    for (const op of planView.operations) {
      lines.push(`  [${op.category.toUpperCase()}] ${op.path} (${op.type} via ${op.module})`);
    }
  }

  if (planView.unifiedDiff) {
    lines.push('', '--- UNIFIED DIFF PREVIEW ---', planView.unifiedDiff.trimEnd());
  } else {
    lines.push('', 'No changes needed (already Googlized or no safe targets).');
  }

  return lines.join('\n');
}
