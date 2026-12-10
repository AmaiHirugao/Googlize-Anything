/**
 * `googlize revert [dir]` コマンド実装
 * バックアップまたは管理マーカーから適用前の状態へ安全に復元する
 */

import path from 'node:path';
import { revertProject } from '../../../core/src/index.js';

/**
 * 適用済みパッチを復元する
 *
 * @param {string} [dir='.']
 * @param {{ yes?: boolean, backupDir?: string }} [options]
 */
export function runRevert(dir = '.', options = {}) {
  if (!options.yes) {
    return {
      status: 'confirmation-required',
      method: null,
      planId: null,
      restoredFiles: [],
      message: 'Pass --yes to confirm reverting Googlize changes.',
    };
  }
  return revertProject(path.resolve(dir), {
    backupDir: options.backupDir,
  });
}

/**
 * 復元結果を人間可読形式で整形する
 */
export function formatRevertOutput(dir, result) {
  const lines = [
    `[googlize revert] ${path.resolve(dir)}`,
    `Status : ${result.status}`,
  ];
  if (result.message) lines.push(`Note   : ${result.message}`);
  if (result.method) lines.push(`Method : ${result.method}`);
  if (result.restoredFiles && result.restoredFiles.length > 0) {
    lines.push('--- RESTORED FILES ---');
    for (const f of result.restoredFiles) lines.push(`  [RESTORED] ${f}`);
  }
  return lines.join('\n');
}
