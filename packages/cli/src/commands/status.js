/**
 * `googlize status <PATH>` コマンド実装
 * 対象サイトの Googlize 適用状態・管理ファイル・バックアップ・除外保護状況を表示する
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeProject,
  loadProjectConfig,
  scanProjectFiles,
} from '../../../core/src/index.js';
import { resolveTarget } from '../target.js';

/**
 * 適用状態とバックアップ情報を収集する
 *
 * @param {string} [targetPath='.']
 * @param {{ backupDir?: string, extraExcludeGlobs?: string[] }} [options]
 */
export function runStatus(targetPath = '.', options = {}) {
  const target = resolveTarget(targetPath);
  const config = loadProjectConfig(target.rootDir);
  const files = scanProjectFiles(target.rootDir);
  const scanReport = analyzeProject(files, {
    includeEmbedded: true,
    extraExcludeGlobs: [
      ...(Array.isArray(config.excludeGlobs) ? config.excludeGlobs : []),
      ...(Array.isArray(options.extraExcludeGlobs) ? options.extraExcludeGlobs : []),
    ],
  });

  const managedFiles = [];
  let rainbowActive = false;
  for (const f of files) {
    if (f.isBinary || !f.content) continue;
    if (f.content.includes('data-googlize-managed="true"')) {
      managedFiles.push(f.path);
      if (f.content.includes('data-googlize-rainbow="true"') || f.content.includes('palette="rainbow"')) {
        rainbowActive = true;
      }
    }
  }

  const backupBase = options.backupDir
    ? path.resolve(options.backupDir)
    : path.resolve(target.rootDir, config.backupDir || '.googlize-backup');
  const latestPath = path.join(backupBase, 'latest.json');

  let latestBackup = null;
  if (fs.existsSync(latestPath)) {
    try {
      const latest = JSON.parse(fs.readFileSync(latestPath, 'utf8'));
      const manifestPath = path.join(latest.backupDir, 'manifest.json');
      if (fs.existsSync(manifestPath)) {
        const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        latestBackup = {
          planId: m.planId,
          appliedAt: m.appliedAt,
          mode: m.mode,
          keyColor: m.keyColor,
          shiftColor: m.shiftColor || null,
          rainbowWave: Boolean(m.rainbowWave),
          fileCount: (m.files || []).length,
          backupDir: latest.backupDir,
        };
      }
    } catch {
      // ignore corrupted backup pointer
    }
  }

  return {
    target: target.displayTarget,
    rootDir: target.rootDir,
    googlized: managedFiles.length > 0,
    rainbowWave: rainbowActive || Boolean(latestBackup?.rainbowWave),
    managedFiles: managedFiles.sort(),
    hasConfig: fs.existsSync(path.join(target.rootDir, 'googlize.config.json')),
    latestBackup,
    summary: scanReport.summary,
  };
}

/**
 * 状態レポートを人間可読形式で整形する
 */
export function formatStatusOutput(result) {
  const lines = [
    `[googlize status] ${result.target}`,
    `State   : ${result.googlized ? 'GOOGLIZED' : 'NOT APPLIED'}`,
    `Wave    : ${result.rainbowWave ? 'Google Rainbow Wave' : 'Hue-Shift'}`,
    `Managed : ${result.managedFiles.length} file(s) | Config: ${result.hasConfig ? 'googlize.config.json' : 'none'}`,
    `Scan    : static=${result.summary.staticCount}, dynamic=${result.summary.dynamicCount}, excluded=${result.summary.excludedCount}`,
  ];

  if (result.latestBackup) {
    const b = result.latestBackup;
    lines.push(
      `Backup  : ${b.planId} (${b.appliedAt}) — ${b.fileCount} file(s), key=${b.keyColor}${b.shiftColor ? `, shift=${b.shiftColor}` : ''}${b.rainbowWave ? ', rainbow=true' : ''}`,
    );
  } else {
    lines.push('Backup  : none');
  }

  if (result.managedFiles.length > 0) {
    lines.push('', '--- MANAGED FILES ---');
    for (const f of result.managedFiles) {
      lines.push(`  [MANAGED] ${f}`);
    }
  }

  return lines.join('\n');
}
