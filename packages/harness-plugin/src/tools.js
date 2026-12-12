/**
 * @googlize/harness-plugin/tools
 * エージェントハーネスから直接呼び出される 4 つの構造化ツールハンドラ実装。
 * すべて @googlize/core を直接共有し、CLI と 100% 同一の判定・決定論的出力を返します。
 */

import path from 'node:path';
import {
  analyzeProject,
  loadProjectConfig,
  scanProjectFiles,
  createTransformPlan,
  applyTransformPlan,
  verifyProject,
} from '../../core/src/index.js';
import { executeCommandString } from '../../cli/src/index.js';

/**
 * 決定論的 planId から TransformPlan を参照するためのインメモリレジストリ
 * 同一プロジェクト状態・同一入力であれば常に同一 planId が生成されるため、
 * リトライ時も重複適用や不整合が起きない。
 */
const planRegistry = new Map();

/**
 * テスト・再初期化向けにプランレジストリをクリアする
 */
export function clearPlanRegistry() {
  planRegistry.clear();
}

/**
 * Tool 1: googlize_scan
 * Input : { rootDir: string, includeEmbedded?: boolean, extraExcludeGlobs?: string[] }
 * Output: { summary, static, dynamic, excluded }
 */
export function googlize_scan(input) {
  const absRoot = path.resolve(input.rootDir);
  const config = loadProjectConfig(absRoot);
  const files = scanProjectFiles(absRoot);
  const extraExcludeGlobs = [
    ...(Array.isArray(config.excludeGlobs) ? config.excludeGlobs : []),
    ...(Array.isArray(input.extraExcludeGlobs) ? input.extraExcludeGlobs : []),
  ];

  return analyzeProject(files, {
    includeEmbedded: input.includeEmbedded !== false,
    extraExcludeGlobs,
  });
}

/**
 * Tool 2: googlize_plan
 * Input : { rootDir: string, mode?: "utility" | "dialogue", keyColor?: string, theme?: string, targetIds?: string[], extraExcludeGlobs?: string[] }
 * Output: { planId, paletteTokens, operations[], unifiedDiff, excludedUntouched: true }
 */
export function googlize_plan(input) {
  const plan = createTransformPlan({
    rootDir: path.resolve(input.rootDir),
    mode: input.mode,
    colorScheme: input.colorScheme,
    keyColor: input.keyColor,
    shiftColor: input.shiftColor,
    rainbowWave: input.rainbowWave,
    theme: input.theme,
    targetIds: input.targetIds,
    extraExcludeGlobs: input.extraExcludeGlobs,
  });

  planRegistry.set(plan.planId, {
    plan,
    request: {
      rootDir: path.resolve(input.rootDir),
      mode: input.mode,
      colorScheme: input.colorScheme,
      keyColor: input.keyColor,
      shiftColor: input.shiftColor,
      rainbowWave: input.rainbowWave,
      theme: input.theme,
      targetIds: input.targetIds,
      extraExcludeGlobs: input.extraExcludeGlobs,
    },
  });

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
    operations: publicOperations,
    unifiedDiff: plan.unifiedDiff,
    excludedFiles: plan.excludedFiles,
    excludedElements: plan.excludedElements,
    excludedUntouched: true,
  };
}

/**
 * Tool 3: googlize_apply
 * Input : { planId: string, dryRun?: boolean, confirmWrite?: boolean, emitDiffOnly?: boolean, backupDir?: string }
 * Output: { appliedFiles[], skippedExcluded[], backupRef, status, unifiedDiff, excludedUntouched: true }
 *
 * 安全制約:
 *   confirmWrite: true が明示されない限り、dryRun の指定有無に関わらず既定でドライランとする。
 */
export function googlize_apply(input) {
  const entry = planRegistry.get(input.planId);
  if (!entry) {
    throw new Error(`Unknown planId "${input.planId}". Run googlize_plan first.`);
  }

  // ステートレス整合性保証：現在のディスク状態から再計画し、既に適用済みなら no-op として冪等動作させる
  const freshPlan = createTransformPlan(entry.request);
  const effectivePlan = freshPlan.planId === input.planId ? entry.plan : freshPlan;

  const emitDiffOnly = input.emitDiffOnly === true;
  // confirmWrite: true が明示され、かつ dryRun !== true の場合のみ書き込み許可
  const allowWrite = input.confirmWrite === true && input.dryRun !== true && !emitDiffOnly;

  const result = applyTransformPlan(effectivePlan, {
    dryRun: !allowWrite,
    confirmWrite: allowWrite,
    emitDiffOnly,
    backupDir: input.backupDir,
  });

  return {
    planId: input.planId,
    appliedFiles: result.appliedFiles,
    skippedExcluded: result.skippedExcluded,
    backupRef: result.backupRef,
    status: result.status,
    unifiedDiff: result.unifiedDiff,
    excludedUntouched: true,
  };
}

/**
 * Tool 4: googlize_verify
 * Input : { rootDir: string, planId?: string, backupDir?: string }
 * Output: { passed: boolean, checks: { zeroExcludedModified, convergenceBound, syntaxValid, idempotent, reducedMotionSupported }, details, errors }
 */
export function googlize_verify(input) {
  const cached = input.planId ? planRegistry.get(input.planId) : null;
  const result = verifyProject(path.resolve(input.rootDir), {
    planId: input.planId,
    backupDir: input.backupDir,
    mode: cached?.request?.mode,
    colorScheme: cached?.request?.colorScheme,
    keyColor: cached?.request?.keyColor,
    shiftColor: cached?.request?.shiftColor,
    rainbowWave: cached?.request?.rainbowWave,
    theme: cached?.request?.theme,
  });

  return {
    passed: result.passed,
    planId: result.planId,
    checks: result.checks,
    details: result.details,
    errors: result.errors,
  };
}

/**
 * Tool 5: googlize_command
 * `/googlize ...` スラッシュコマンド文字列を CLI と 100% 同一ロジックで実行する
 *
 * Input : { command: string }
 * Output: { exitCode, command, argv, stdout, stderr, data }
 */
export function googlize_command(input) {
  return executeCommandString(input.command);
}

export const TOOL_HANDLERS = {
  googlize_scan,
  googlize_plan,
  googlize_apply,
  googlize_verify,
  googlize_command,
};
