/**
 * Safe Patch Applier, Reverter & Post-Apply Verifier (@googlize/core/applier)
 *
 * Stage 4 (Apply):
 *   - 既定はドライラン（dryRun: true）。明示的な write / confirmWrite がない限り変更しない。
 *   - バックアップを作成した上でパッチを適用し、revert で完全復元可能にする。
 *   - ハーネス向け emitDiffOnly モードをサポート。
 * Stage 5 (Verify):
 *   - excluded ファイル変更数 0 件の検証
 *   - すべての <energy-*> 要素に終了・収束状態（responding / idle）が紐づくことの検証
 *   - 生成・変更された JS / HTML / CSS / JSON の構文チェック
 *   - 冪等性チェック（再プランで差分 0 行）
 *   - prefers-reduced-motion: reduce サポート検証
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createTransformPlan } from './planner.js';
import { analyzeProject, normalizePath } from './classifier.js';
import { loadProjectConfig, scanProjectFiles, sha256Short } from './fs-utils.js';

const DEFAULT_BACKUP_DIR_NAME = '.googlize-backup';

/**
 * TransformPlan を安全に適用する（既定はドライラン）
 *
 * @param {ReturnType<typeof createTransformPlan>} plan
 * @param {{
 *   dryRun?: boolean,
 *   write?: boolean,
 *   confirmWrite?: boolean,
 *   emitDiffOnly?: boolean,
 *   backupDir?: string,
 * }} [options]
 */
export function applyTransformPlan(plan, options = {}) {
  if (!plan || !Array.isArray(plan.operations)) {
    throw new Error('Invalid TransformPlan provided to applyTransformPlan');
  }

  // 安全不変条件の再検証
  const excludedSet = new Set(plan.excludedFiles || []);
  for (const op of plan.operations) {
    if (excludedSet.has(op.path)) {
      throw new Error(`Refusing to apply: excluded file "${op.path}" detected in plan.`);
    }
  }

  const skippedExcluded = [...(plan.excludedFiles || []), ...(plan.excludedElements || [])];

  // 仮想 FS / ハーネス仲介向けの Unified Diff のみ出力モード
  if (options.emitDiffOnly) {
    return {
      planId: plan.planId,
      status: 'diff-only',
      appliedFiles: [],
      plannedFiles: plan.operations.map((op) => op.path),
      skippedExcluded,
      backupRef: null,
      unifiedDiff: plan.unifiedDiff,
      excludedUntouched: true,
    };
  }

  // 書き込み許可の厳格判定（write または confirmWrite が true かつ dryRun !== true の場合のみ実書き込み）
  const shouldWrite = (options.write === true || options.confirmWrite === true) && options.dryRun !== true;

  if (!shouldWrite) {
    return {
      planId: plan.planId,
      status: plan.operations.length === 0 ? 'no-op' : 'dry-run',
      appliedFiles: [],
      plannedFiles: plan.operations.map((op) => op.path),
      skippedExcluded,
      backupRef: null,
      unifiedDiff: plan.unifiedDiff,
      excludedUntouched: true,
    };
  }

  if (!plan.rootDir) {
    throw new Error('Cannot write files: plan.rootDir is not set.');
  }

  if (plan.operations.length === 0) {
    return {
      planId: plan.planId,
      status: 'no-op',
      appliedFiles: [],
      plannedFiles: [],
      skippedExcluded,
      backupRef: null,
      unifiedDiff: '',
      excludedUntouched: true,
    };
  }

  const config = loadProjectConfig(plan.rootDir);
  const backupBase = options.backupDir
    ? path.resolve(options.backupDir)
    : path.resolve(plan.rootDir, config.backupDir || DEFAULT_BACKUP_DIR_NAME);
  const backupDir = path.join(backupBase, plan.planId);
  fs.mkdirSync(backupDir, { recursive: true });

  const appliedFiles = [];
  const manifestEntries = [];

  for (const op of plan.operations) {
    const absTarget = path.resolve(plan.rootDir, op.path);
    const originalBuf = fs.readFileSync(absTarget);
    const backupFileRel = op.path;
    const backupFilePath = path.join(backupDir, 'files', backupFileRel);
    fs.mkdirSync(path.dirname(backupFilePath), { recursive: true });
    fs.writeFileSync(backupFilePath, originalBuf);

    if (op.isBinary && Buffer.isBuffer(op.afterBuffer)) {
      fs.writeFileSync(absTarget, op.afterBuffer);
    } else {
      fs.writeFileSync(absTarget, op.after, 'utf8');
    }

    appliedFiles.push(op.path);
    manifestEntries.push({
      path: op.path,
      type: op.type,
      isBinary: Boolean(op.isBinary),
      beforeHash: sha256Short(originalBuf, 16),
      afterHash: sha256Short(op.isBinary ? op.afterBuffer : op.after, 16),
    });
  }

  // 適用時点の除外ファイルハッシュも記録（Verify での変更 0 件検証用）
  const excludedHashes = {};
  for (const exRel of plan.excludedFiles || []) {
    const absEx = path.resolve(plan.rootDir, exRel);
    try {
      if (fs.existsSync(absEx) && fs.statSync(absEx).isFile()) {
        excludedHashes[exRel] = sha256Short(fs.readFileSync(absEx), 16);
      }
    } catch {
      // ignore unreadable
    }
  }

  const manifest = {
    planId: plan.planId,
    appliedAt: new Date().toISOString(),
    rootDir: plan.rootDir,
    mode: plan.mode,
    colorScheme: plan.colorScheme || 'dark',
    keyColor: plan.palette?.keyColor || null,
    shiftColor: plan.palette?.shiftColor || null,
    rainbowWave: Boolean(plan.palette?.rainbowWave),
    targetIds: plan.targetIds || null,
    files: manifestEntries,
    excludedFiles: plan.excludedFiles || [],
    excludedHashes,
  };
  fs.writeFileSync(path.join(backupDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  fs.writeFileSync(path.join(backupBase, 'latest.json'), JSON.stringify({ planId: plan.planId, backupDir }, null, 2), 'utf8');

  return {
    planId: plan.planId,
    status: 'applied',
    appliedFiles,
    plannedFiles: appliedFiles,
    skippedExcluded,
    backupRef: backupDir,
    unifiedDiff: plan.unifiedDiff,
    excludedUntouched: true,
  };
}

/**
 * バックアップまたは管理マーカーからプロジェクトを適用前の状態へ復元する
 *
 * @param {string} rootDir
 * @param {{ backupDir?: string }} [options]
 */
export function revertProject(rootDir, options = {}) {
  const absRoot = path.resolve(rootDir);
  const config = loadProjectConfig(absRoot);
  const backupBase = options.backupDir
    ? path.resolve(options.backupDir)
    : path.resolve(absRoot, config.backupDir || DEFAULT_BACKUP_DIR_NAME);

  const restoredFiles = [];
  const latestPath = path.join(backupBase, 'latest.json');

  // 1. バックアップマニフェストが存在する場合は完全復元
  if (fs.existsSync(latestPath)) {
    const latest = JSON.parse(fs.readFileSync(latestPath, 'utf8'));
    const manifestPath = path.join(latest.backupDir, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      for (const entry of manifest.files || []) {
        const srcBackup = path.join(latest.backupDir, 'files', entry.path);
        const dstTarget = path.resolve(absRoot, entry.path);
        if (fs.existsSync(srcBackup)) {
          fs.writeFileSync(dstTarget, fs.readFileSync(srcBackup));
          restoredFiles.push(entry.path);
        }
      }
      fs.rmSync(backupBase, { recursive: true, force: true });
      return {
        status: 'reverted',
        method: 'backup',
        planId: manifest.planId,
        restoredFiles,
      };
    }
  }

  // 2. フォールバック：管理マーカー（data-googlize-managed="true"）の除去による復元
  const files = scanProjectFiles(absRoot);
  for (const file of files) {
    if (file.isBinary || !file.content || !file.content.includes('data-googlize-managed="true"')) {
      continue;
    }
    let cleaned = file.content;
    cleaned = cleaned.replace(/<style\b[^>]*data-googlize-managed="true"[^>]*>[\s\S]*?<\/style>\n?/gi, '');
    cleaned = cleaned.replace(/<script\b[^>]*data-googlize-managed="true"[^>]*>[\s\S]*?<\/script>\n?/gi, '');
    cleaned = cleaned.replace(/<energy-bar\b[^>]*data-googlize-managed="true"[^>]*>\n?([\s\S]*?)\n?<\/energy-bar>/gi, '$1');
    cleaned = cleaned.replace(/<energy-pulse\b[^>]*data-googlize-managed="true"[^>]*><\/energy-pulse>/gi, '');
    cleaned = cleaned.replace(/<energy-orb\b[^>]*data-googlize-managed="true"[^>]*><\/energy-orb>/gi, '');
    cleaned = cleaned.replace(/<defs\b[^>]*data-googlize-managed="true"[^>]*>[\s\S]*?<\/defs>\n?/gi, '');
    cleaned = cleaned.replace(/\s*data-googlize-managed="true"/gi, '');
    cleaned = cleaned.replace(/\s*data-googlize-theme="true"/gi, '');
    cleaned = cleaned.replace(/\s*data-googlize-rainbow="true"/gi, '');
    cleaned = cleaned.replace(/\s*data-googlize-key-color="[^"]*"/gi, '');
    cleaned = cleaned.replace(/^import\s+['"][^'"]+['"];\s*\/\*\s*data-googlize-managed="true"\s*\*\/\n?/gim, '');

    if (cleaned !== file.content) {
      fs.writeFileSync(file.absPath, cleaned, 'utf8');
      restoredFiles.push(file.path);
    }
  }

  return {
    status: restoredFiles.length > 0 ? 'reverted' : 'nothing-to-revert',
    method: 'marker-strip',
    planId: null,
    restoredFiles,
  };
}

/**
 * JS / HTML / CSS / JSON の簡易構文チェック（依存ゼロ）
 */
function validateFileSyntax(relPath, content) {
  const ext = path.extname(relPath).toLowerCase();

  if (ext === '.json' || ext === '.webmanifest') {
    try {
      JSON.parse(content);
      return { valid: true };
    } catch (err) {
      return { valid: false, error: `${relPath}: Invalid JSON (${err.message})` };
    }
  }

  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
    try {
      // ES Module の import/export 構文を vm.Script でパースチェックできるよう変換
      const transformed = content
        .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?/gm, '')
        .replace(/^\s*import\s+['"][^'"]+['"]\s*;?/gm, '')
        .replace(/\bexport\s+default\s+/g, 'const __default__ = ')
        .replace(/\bexport\s+(?=(const|let|var|function|async\s+function|class)\b)/g, '')
        .replace(/^\s*export\s*\{[^}]*\}\s*;?/gm, '');
      new vm.Script(transformed, { filename: relPath });
      return { valid: true };
    } catch (err) {
      return { valid: false, error: `${relPath}: JS syntax error (${err.message})` };
    }
  }

  if (ext === '.css') {
    let depth = 0;
    let inComment = false;
    for (let i = 0; i < content.length; i++) {
      if (!inComment && content[i] === '/' && content[i + 1] === '*') {
        inComment = true;
        i++;
      } else if (inComment && content[i] === '*' && content[i + 1] === '/') {
        inComment = false;
        i++;
      } else if (!inComment) {
        if (content[i] === '{') depth++;
        else if (content[i] === '}') depth--;
        if (depth < 0) return { valid: false, error: `${relPath}: Unbalanced closing "}" in CSS` };
      }
    }
    if (depth !== 0 || inComment) {
      return { valid: false, error: `${relPath}: Unbalanced braces or unclosed comment in CSS` };
    }
    return { valid: true };
  }

  if (ext === '.html' || ext === '.htm' || ext === '.svg') {
    // 管理タグ（<energy-bar>, <energy-pulse>, <energy-orb>, <svg>, <style>, <script>）の開閉整合性を検証
    const tagPairs = ['energy-bar', 'energy-pulse', 'energy-orb', 'svg', 'style', 'script'];
    for (const tag of tagPairs) {
      const openCount = (content.match(new RegExp(`<${tag}\\b`, 'gi')) || []).length;
      const closeCount = (content.match(new RegExp(`</${tag}>`, 'gi')) || []).length;
      if (openCount !== closeCount) {
        return {
          valid: false,
          error: `${relPath}: Mismatched <${tag}> tags (open=${openCount}, close=${closeCount})`,
        };
      }
    }
    // 埋め込み <script data-googlize-managed="true"> 内の JS 構文も検証
    const scriptRe = /<script\b[^>]*data-googlize-managed="true"[^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = scriptRe.exec(content)) !== null) {
      const res = validateFileSyntax(`${relPath}::<script>`, m[1]);
      if (!res.valid) return res;
    }
    return { valid: true };
  }

  return { valid: true };
}

/**
 * Stage 5: Verify（事後検証）
 *
 * @param {string} rootDir
 * @param {{ planId?: string, backupDir?: string, mode?: 'utility'|'dialogue', keyColor?: string, theme?: string }} [options]
 */
export function verifyProject(rootDir, options = {}) {
  const absRoot = path.resolve(rootDir);
  const config = loadProjectConfig(absRoot);
  const files = scanProjectFiles(absRoot);
  const extraExcludeGlobs = Array.isArray(config.excludeGlobs) ? config.excludeGlobs : [];
  const report = analyzeProject(files, { includeEmbedded: true, extraExcludeGlobs });

  const errors = [];

  // 1. excluded リストのファイル変更数が 0 であること
  let zeroExcludedModified = true;
  const excludedFilePaths = new Set(
    report.excluded.filter((item) => !item.embedded).map((item) => item.path),
  );

  // 1a. 除外ファイルに管理マーカーが混入していないこと
  for (const file of files) {
    if (!excludedFilePaths.has(file.path)) continue;
    if (!file.isBinary && file.content && file.content.includes('data-googlize-managed')) {
      zeroExcludedModified = false;
      errors.push(`Excluded file "${file.path}" contains data-googlize-managed marker.`);
    }
  }

  // 1b. 混在 HTML 内の <canvas> や SMIL <svg> に管理マーカーが混入していないこと
  for (const file of files) {
    if (file.isBinary || !/\.(html?|jsx?|tsx?)$/i.test(file.path)) continue;
    const canvasMatches = file.content.match(/<canvas\b[^>]*>/gi) || [];
    for (const cTag of canvasMatches) {
      if (cTag.includes('data-googlize-managed')) {
        zeroExcludedModified = false;
        errors.push(`Excluded <canvas> in "${file.path}" was modified.`);
      }
    }
  }

  // 1c. バックアップマニフェストがあれば除外ファイルハッシュの一致・適用リスト非混入を検証
  const backupBase = options.backupDir
    ? path.resolve(options.backupDir)
    : path.resolve(absRoot, config.backupDir || DEFAULT_BACKUP_DIR_NAME);
  let latestManifest = null;
  const latestPath = path.join(backupBase, 'latest.json');
  if (fs.existsSync(latestPath)) {
    try {
      const latest = JSON.parse(fs.readFileSync(latestPath, 'utf8'));
      const manifestPath = path.join(latest.backupDir, 'manifest.json');
      if (fs.existsSync(manifestPath)) {
        latestManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      }
    } catch {
      latestManifest = null;
    }
  }

  if (latestManifest) {
    for (const entry of latestManifest.files || []) {
      if (excludedFilePaths.has(normalizePath(entry.path))) {
        zeroExcludedModified = false;
        errors.push(`Manifest indicates excluded file "${entry.path}" was modified.`);
      }
    }
    for (const [exRel, expectedHash] of Object.entries(latestManifest.excludedHashes || {})) {
      const absEx = path.resolve(absRoot, exRel);
      if (fs.existsSync(absEx)) {
        const currentHash = sha256Short(fs.readFileSync(absEx), 16);
        if (currentHash !== expectedHash) {
          zeroExcludedModified = false;
          errors.push(`Excluded file "${exRel}" hash changed after apply.`);
        }
      }
    }
  }

  // 2. 適用されたすべての <energy-*> 要素に終了／収束状態（responding または idle 復帰）が紐づいていること
  let convergenceBound = true;
  let managedEnergyCount = 0;
  let reducedMotionFound = false;

  for (const file of files) {
    if (file.isBinary || !file.content) continue;
    if (/prefers-reduced-motion\s*:\s*reduce/i.test(file.content)) {
      reducedMotionFound = true;
    }
    const energyRe = /<(energy-orb|energy-bar|energy-pulse)\b([^>]*)>/gi;
    let m;
    while ((m = energyRe.exec(file.content)) !== null) {
      managedEnergyCount++;
      const tag = m[1];
      const attrs = m[2] || '';
      const hasConvergeAttr = /data-googlize-converge\s*=\s*["'](responding|idle)["']/i.test(attrs);
      const hasIdleDefault = /\bstate\s*=\s*["']idle["']/i.test(attrs);
      if (!hasConvergeAttr && !hasIdleDefault) {
        convergenceBound = false;
        errors.push(`<${tag}> in "${file.path}" lacks bounded convergence state (responding/idle).`);
      }
    }
  }

  // HTML に管理済みエネルギー要素がある場合は reduced-motion CSS ルール必須（未適用プロジェクトは energy-ui 内蔵対応を許容）
  const reducedMotionSupported = managedEnergyCount === 0 ? true : reducedMotionFound;
  if (!reducedMotionSupported) {
    errors.push('prefers-reduced-motion: reduce rule not found for applied energy components.');
  }

  // 3. 構文チェック（管理対象および非除外のテキストファイル）
  let syntaxValid = true;
  for (const file of files) {
    if (file.isBinary || !file.content || excludedFilePaths.has(file.path)) continue;
    const res = validateFileSyntax(file.path, file.content);
    if (!res.valid) {
      syntaxValid = false;
      errors.push(res.error);
    }
  }

  // 4. 冪等性チェック（再プランで差分 0 行・操作 0 件であること）
  const rePlan = createTransformPlan({
    rootDir: absRoot,
    mode: options.mode || latestManifest?.mode || config.mode || 'utility',
    colorScheme: options.colorScheme || latestManifest?.colorScheme || config.colorScheme,
    keyColor: options.keyColor || latestManifest?.keyColor || config.keyColor,
    shiftColor: options.shiftColor || latestManifest?.shiftColor || config.shiftColor,
    rainbowWave: options.rainbowWave !== undefined
      ? Boolean(options.rainbowWave)
      : (latestManifest?.rainbowWave ?? Boolean(config.rainbowWave)),
    theme: options.theme || config.theme,
    targetIds: options.targetIds || latestManifest?.targetIds || undefined,
  });
  const idempotent = rePlan.operations.length === 0 && rePlan.unifiedDiff === '';
  if (!idempotent) {
    errors.push(`Project is not idempotent: re-plan produced ${rePlan.operations.length} pending operation(s).`);
  }

  const passed =
    zeroExcludedModified &&
    convergenceBound &&
    syntaxValid &&
    idempotent &&
    reducedMotionSupported;

  return {
    passed,
    rootDir: absRoot,
    planId: options.planId || latestManifest?.planId || rePlan.planId,
    checks: {
      zeroExcludedModified,
      convergenceBound,
      syntaxValid,
      idempotent,
      reducedMotionSupported,
    },
    details: {
      excludedFilesChecked: excludedFilePaths.size,
      managedEnergyElements: managedEnergyCount,
      pendingOperationsOnReplan: rePlan.operations.length,
    },
    errors,
  };
}
