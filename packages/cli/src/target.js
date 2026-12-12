/**
 * @googlize/cli — ターゲットパス解決（ディレクトリ／単一ファイル両対応）および
 * スラッシュコマンド・CLI コマンド文字列のトークナイザ
 */

import fs from 'node:fs';
import path from 'node:path';

/**
 * ターゲットパス（ディレクトリまたは単一ファイル）を @googlize/core 向けの
 * `{ rootDir, targetIds }` 形式へ正規化する。
 *
 * @param {string} [targetPath='.']
 * @param {{ mustExist?: boolean }} [options]
 */
export function resolveTarget(targetPath = '.', options = {}) {
  const mustExist = options.mustExist !== false;
  const absTarget = path.resolve(targetPath || '.');

  if (!fs.existsSync(absTarget)) {
    if (mustExist) {
      throw new Error(`Target path does not exist: "${targetPath}" (${absTarget})`);
    }
    return {
      rootDir: absTarget,
      targetIds: undefined,
      isFile: false,
      displayTarget: absTarget,
    };
  }

  const stat = fs.statSync(absTarget);
  if (stat.isFile()) {
    const rootDir = path.dirname(absTarget);
    const relName = path.basename(absTarget);
    return {
      rootDir,
      targetIds: [relName],
      isFile: true,
      displayTarget: absTarget,
    };
  }

  return {
    rootDir: absTarget,
    targetIds: undefined,
    isFile: false,
    displayTarget: absTarget,
  };
}

/**
 * シェル風のコマンド文字列（引用符・スペース含むパス・`/googlize ...` プレフィックス対応）を
 * argv 配列へ安全にトークン分解する（依存ゼロ）。
 *
 * @param {string} rawCommand
 * @returns {string[]}
 */
export function tokenizeCommandString(rawCommand) {
  const str = String(rawCommand || '').trim();
  if (!str) return [];

  const tokens = [];
  let current = '';
  let quote = null;
  let escaping = false;

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (escaping) {
      current += ch;
      escaping = false;
      continue;
    }
    if (ch === '\\' && quote !== "'") {
      escaping = true;
      continue;
    }
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }

  if (escaping) current += '\\';
  if (quote) {
    throw new Error(`Unterminated quote (${quote}) in command: ${str}`);
  }
  if (current.length > 0) {
    tokens.push(current);
  }

  // 先頭の `/googlize` または `googlize` プレフィックスを自動で除去して引数配列を返す
  if (tokens.length > 0 && /^\/?googlize$/i.test(tokens[0])) {
    return tokens.slice(1);
  }
  return tokens;
}
