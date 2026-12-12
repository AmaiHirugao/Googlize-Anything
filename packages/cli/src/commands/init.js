/**
 * `googlize init [PATH]` コマンド実装
 * プロジェクトルートに `googlize.config.json` テンプレートを安全に生成する
 */

import fs from 'node:fs';
import path from 'node:path';
import { resolveTarget } from '../target.js';

const DEFAULT_CONFIG_TEMPLATE = {
  mode: 'utility',
  colorScheme: 'dark',
  keyColor: null,
  shiftColor: null,
  rainbowWave: false,
  excludeGlobs: [
    'dist/**',
    'build/**',
    '**/*.min.js',
    '**/*.glsl',
  ],
  backupDir: '.googlize-backup',
};

/**
 * `googlize.config.json` を作成する
 *
 * @param {string} [targetPath='.']
 * @param {{ force?: boolean, mode?: string, colorScheme?: string, keyColor?: string, shiftColor?: string, rainbowWave?: boolean }} [options]
 */
export function runInit(targetPath = '.', options = {}) {
  const target = resolveTarget(targetPath, { mustExist: true });
  const configPath = path.join(target.rootDir, 'googlize.config.json');

  if (fs.existsSync(configPath) && options.force !== true) {
    return {
      status: 'already-exists',
      configPath,
      message: 'googlize.config.json already exists. Pass --force to overwrite.',
    };
  }

  const configData = {
    ...DEFAULT_CONFIG_TEMPLATE,
    ...(options.mode ? { mode: options.mode } : {}),
    ...(options.colorScheme ? { colorScheme: options.colorScheme } : {}),
    ...(options.keyColor ? { keyColor: options.keyColor } : {}),
    ...(options.shiftColor ? { shiftColor: options.shiftColor } : {}),
    ...(options.rainbowWave !== undefined ? { rainbowWave: Boolean(options.rainbowWave) } : {}),
  };

  fs.writeFileSync(configPath, `${JSON.stringify(configData, null, 2)}\n`, 'utf8');
  return {
    status: 'created',
    configPath,
    config: configData,
  };
}

/**
 * 初期化結果を人間可読形式で整形する
 */
export function formatInitOutput(result) {
  if (result.status === 'already-exists') {
    return `[googlize init] ${result.configPath}\nStatus : already-exists\nNote   : ${result.message}`;
  }
  return [
    `[googlize init] ${result.configPath}`,
    'Status : created',
    'Note   : Edit excludeGlobs / mode / shiftColor / rainbowWave as needed.',
  ].join('\n');
}
