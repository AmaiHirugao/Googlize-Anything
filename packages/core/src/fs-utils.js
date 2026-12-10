/**
 * Node.js Filesystem & Config Utilities (@googlize/core/fs-utils)
 * プロジェクト走査・googlize.config.json 読み込み・決定論的ハッシュ生成
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { normalizePath } from './classifier.js';

export const TEXT_EXTS = new Set([
  '.html', '.htm', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx',
  '.css', '.scss', '.svg', '.vue', '.svelte', '.json', '.webmanifest',
  '.glsl', '.vert', '.frag', '.wgsl',
]);

export const BINARY_ASSET_EXTS = new Set(['.png']);

const IGNORED_DIRS = new Set(['.git', '.googlize-backup', '.googlize-cache']);
const EXCLUDED_DIRS_STUB = new Set(['node_modules', 'dist', 'build', '.next', '.nuxt', 'out', 'coverage']);

/**
 * プロジェクトルートの `googlize.config.json` を読み込む（存在しなければ空オブジェクト）
 *
 * @param {string} rootDir
 * @returns {{ excludeGlobs?: string[], mode?: 'utility'|'dialogue', keyColor?: string, theme?: string, backupDir?: string }}
 */
export function loadProjectConfig(rootDir) {
  const absRoot = path.resolve(rootDir);
  const configPath = path.join(absRoot, 'googlize.config.json');
  if (!fs.existsSync(configPath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    throw new Error(`Invalid googlize.config.json at ${configPath}: ${err.message}`);
  }
}

/**
 * ディレクトリを再帰的に走査し、決定論的ソート済みファイル配列を返す。
 * dist/ や node_modules/ 内のファイルも除外一覧に正しく報告できるよう走査しつつ、
 * node_modules のみ巨大化防止のためディレクトリ単位エントリとする。
 *
 * @param {string} rootDir
 * @returns {Array<{ path: string, absPath: string, content: string, buffer?: Buffer, isBinary: boolean }>}
 */
export function scanProjectFiles(rootDir) {
  const absRoot = path.resolve(rootDir);
  if (!fs.existsSync(absRoot)) {
    throw new Error(`Directory not found: ${absRoot}`);
  }

  const results = [];

  function walk(currentDir) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const ent of entries) {
      if (IGNORED_DIRS.has(ent.name) || ent.name === '.DS_Store') continue;
      const full = path.join(currentDir, ent.name);
      const rel = normalizePath(path.relative(absRoot, full));

      if (ent.isDirectory()) {
        if (ent.name === 'node_modules') {
          results.push({ path: `${rel}/`, absPath: full, content: '', isBinary: false });
          continue;
        }
        // dist/ や build/ 配下のファイルは除外テストでファイル単位確認できるよう最大 50 件まで走査
        if (EXCLUDED_DIRS_STUB.has(ent.name)) {
          walkExcludedDir(full, 50);
          continue;
        }
        walk(full);
      } else {
        pushFile(full, rel);
      }
    }
  }

  function walkExcludedDir(dir, limit) {
    let count = 0;
    function inner(d) {
      if (count >= limit) return;
      const entries = fs.readdirSync(d, { withFileTypes: true });
      entries.sort((a, b) => a.name.localeCompare(b.name));
      for (const ent of entries) {
        if (count >= limit) return;
        if (ent.name === '.DS_Store') continue;
        const full = path.join(d, ent.name);
        const rel = normalizePath(path.relative(absRoot, full));
        if (ent.isDirectory()) {
          inner(full);
        } else {
          results.push({ path: rel, absPath: full, content: '', isBinary: false });
          count++;
        }
      }
    }
    inner(dir);
  }

  function pushFile(full, rel) {
    const ext = path.extname(rel).toLowerCase();
    if (TEXT_EXTS.has(ext)) {
      let content = '';
      try {
        const stat = fs.statSync(full);
        if (stat.size <= 1024 * 1024) {
          content = fs.readFileSync(full, 'utf8');
        }
      } catch {
        content = '';
      }
      results.push({ path: rel, absPath: full, content, isBinary: false });
    } else if (BINARY_ASSET_EXTS.has(ext)) {
      let buffer;
      try {
        const stat = fs.statSync(full);
        if (stat.size <= 2 * 1024 * 1024) {
          buffer = fs.readFileSync(full);
        }
      } catch {
        buffer = undefined;
      }
      results.push({ path: rel, absPath: full, content: '', buffer, isBinary: true });
    } else {
      results.push({ path: rel, absPath: full, content: '', isBinary: true });
    }
  }

  walk(absRoot);
  results.sort((a, b) => a.path.localeCompare(b.path));
  return results;
}

/**
 * 決定論的な SHA-256 短縮ハッシュを生成する
 * @param {string|Buffer} input
 * @param {number} [len=16]
 * @returns {string}
 */
export function sha256Short(input, len = 16) {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, len);
}
