/**
 * `googlize scan [dir]` コマンド実装
 * 静的・動的・除外要素を解析して一覧表示（--json / --out 対応）
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeProject,
  loadProjectConfig,
  scanProjectFiles,
} from '../../../core/src/index.js';

/**
 * プロジェクトディレクトリをスキャンして分類レポートを返す
 *
 * @param {string} [dir='.']
 * @param {{ includeEmbedded?: boolean, extraExcludeGlobs?: string[], out?: string }} [options]
 */
export function runScan(dir = '.', options = {}) {
  const absRoot = path.resolve(dir);
  const config = loadProjectConfig(absRoot);
  const files = scanProjectFiles(absRoot);
  const extraExcludeGlobs = [
    ...(Array.isArray(config.excludeGlobs) ? config.excludeGlobs : []),
    ...(Array.isArray(options.extraExcludeGlobs) ? options.extraExcludeGlobs : []),
  ];

  const report = analyzeProject(files, {
    includeEmbedded: options.includeEmbedded !== false,
    extraExcludeGlobs,
  });

  if (options.out) {
    const outPath = path.resolve(options.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
  }

  return report;
}

/**
 * スキャン結果を人間可読形式で整形する
 */
export function formatScanReport(dir, report) {
  const s = report.summary;
  const lines = [
    `[googlize scan] ${path.resolve(dir)}`,
    `Total: ${s.totalAnalyzed} | Static: ${s.staticCount} | Dynamic UI: ${s.dynamicCount} | Excluded: ${s.excludedCount} (safeRatio: ${s.safeApplyRatio})`,
    '',
    '--- STATIC (google-modern-design candidates) ---',
    ...report.static.map((x) => `  [STATIC]   ${x.id} (${(x.matchedSignals || []).join(', ')})`),
    '',
    '--- DYNAMIC UI (google-energy-ui candidates) ---',
    ...report.dynamic.map(
      (x) => `  [DYNAMIC]  ${x.id} -> ${x.suggestedComponent || ''} (${(x.matchedSignals || []).join(', ')})`,
    ),
    '',
    '--- EXCLUDED (protected against always-on trigger bugs) ---',
    ...report.excluded.map(
      (x) => `  [EXCLUDED] ${x.id} [${x.exclusionLabel || x.exclusionCategory}] (${(x.matchedSignals || []).join(', ')})`,
    ),
  ];
  return lines.join('\n');
}
