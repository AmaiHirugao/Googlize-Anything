/**
 * @googlize/cli — Programmatic API & CLI Argument Dispatcher
 */

import { runGooglize, formatGooglizeOutput } from './commands/googlize.js';
import { runScan, formatScanReport } from './commands/scan.js';
import { runPlan, formatPlanOutput } from './commands/plan.js';
import { runApply, formatApplyOutput } from './commands/apply.js';
import { runVerify, formatVerifyOutput } from './commands/verify.js';
import { runRevert, formatRevertOutput } from './commands/revert.js';
import { runDiff, formatDiffOutput } from './commands/diff.js';
import { runPalette, formatPaletteOutput } from './commands/palette.js';
import { runInit, formatInitOutput } from './commands/init.js';
import { runStatus, formatStatusOutput } from './commands/status.js';
import { resolveTarget, tokenizeCommandString } from './target.js';

export const CLI_VERSION = '1.0.0';

const KNOWN_SUBCOMMANDS = new Set([
  'scan',
  'plan',
  'apply',
  'verify',
  'revert',
  'diff',
  'palette',
  'init',
  'status',
  'help',
]);

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export {
  runGooglize as googlize,
  runScan as scan,
  runPlan as plan,
  runApply as apply,
  runVerify as verify,
  runRevert as revert,
  runDiff as diff,
  runPalette as palette,
  runInit as init,
  runStatus as status,
  resolveTarget,
  tokenizeCommandString,
};

export const HELP_TEXT = `
googlize v${CLI_VERSION} — Safely apply Google AI-Era (2025-2026) Design System to Web Apps & Browser Games

Quick Usage (Direct Googlize):
  googlize "<PATH>"                       指定サイト（ディレクトリまたはHTMLファイル）を安全に Googlize 適用＆検証
  googlize -p #COLOR "<PATH>"             カラーパレットの shift color を任意 HEX へ変更して Googlize
  googlize -p "<PATH>"                    入力ウィンドウ等のヒューシフト演出を Google 準拠の虹色ウェーブにして Googlize

Subcommands:
  googlize scan    <PATH> [--json] [--out <file>] [--no-embedded] [--exclude <glob>]
  googlize plan    <PATH> [-p [#HEX]] [-k <#HEX>] [-m utility|dialogue] [-c light|dark] [-t <theme>] [--json]
  googlize diff    <PATH> [-p [#HEX]] [-k <#HEX>] [-m utility|dialogue] [-c light|dark] [-t <theme>] [--json]
  googlize palette <PATH> [-p [#HEX]] [-k <#HEX>] [-c light|dark] [-t <theme>] [--json]
  googlize apply   <PATH> [--dry-run] [--write] [-p [#HEX]] [-k <#HEX>] [--backup-dir <dir>] [--json]
  googlize verify  <PATH> [--strict] [--backup-dir <dir>] [--json]
  googlize revert  <PATH> [-y|--yes] [--backup-dir <dir>] [--json]
  googlize status  <PATH> [--backup-dir <dir>] [--json]
  googlize init    [PATH] [--force] [-p [#HEX]] [-k <#HEX>] [-m utility|dialogue] [-c light|dark] [--json]

Options:
  -p, --rainbow                  Google 準拠の虹色ウェーブを動的コンポーネントへ適用
  -p #HEX, --shift-color #HEX    パレットの shift color を任意 HEX に変更（例: -p #FF4D8D）
  -k #HEX, --key-color #HEX      アンカー（primary）キーカラーを明示固定
  -m, --mode <utility|dialogue>  動作モード（既定: utility）
  -c, --color-scheme <dark|light> サーフェス明暗（--light / --dark 短縮可）
  -t, --theme <text>             自由テーマモードを有効化
  -e, --exclude <glob>           追加の除外 glob パターン（複数回指定可）
  --dry-run                      ファイルを書き換えず差分のみプレビュー
  --write                        apply サブコマンドで実ファイル書き込みを実行
  --skip-verify                  ダイレクト実行時の事後検証をスキップ
  --backup-dir <dir>             バックアップ保存先ディレクトリを指定
  -y, --yes                      revert 時の確認をスキップ
  --force                        init 時に既存の googlize.config.json を上書き
  --json                         構造化 JSON で出力
  -v, --version                  バージョン表示
  -h, --help                     ヘルプ表示

Plugin Slash Command:
  Antigravity チャットから同じコマンドを /googlize プレフィックスでそのまま呼び出せます:
    /googlize "./my-site"
    /googlize -p #FF4D8D "./my-site"
    /googlize -p "./my-site"
    /googlize diff "./my-site"
    /googlize revert "./my-site" -y
`.trim();

/**
 * CLI 引数を依存ゼロでパースする。
 *
 * `-p` のコンテキスト依存解釈:
 *   - `-p #HEX`（次トークンが有効な #RGB / #RRGGBB） -> flags['shift-color'] = '#HEX'
 *   - `-p #INVALID`（# 始まりで不正 HEX）             -> parseError を記録（パス誤認防止）
 *   - `-p <PATH>` / `-p`（単独）                      -> flags.rainbow = true
 *
 * @param {string[]} argv
 */
export function parseArgs(argv) {
  const positional = [];
  const flags = {
    exclude: [],
  };
  let parseError = null;

  const valueLongFlags = new Set([
    'out',
    'mode',
    'key-color',
    'shift-color',
    'color-scheme',
    'theme',
    'backup-dir',
    'exclude',
  ]);

  const consumePaletteOption = (inlineVal, nextToken) => {
    if (inlineVal !== null) {
      if (inlineVal === '') {
        flags.rainbow = true;
        return false;
      }
      if (HEX_COLOR_RE.test(inlineVal)) {
        flags['shift-color'] = inlineVal;
        return false;
      }
      parseError = `Invalid HEX color "${inlineVal}" for -p. Expected #RGB or #RRGGBB (e.g. -p #FF4D8D).`;
      return false;
    }

    if (typeof nextToken === 'string' && nextToken.startsWith('#')) {
      if (HEX_COLOR_RE.test(nextToken)) {
        flags['shift-color'] = nextToken;
        return true; // nextToken を消費した
      }
      parseError = `Invalid HEX color "${nextToken}" for -p. Expected #RGB or #RRGGBB (e.g. -p #FF4D8D).`;
      return true;
    }

    // HEX が続かない場合は Google 準拠の虹色ウェーブモード
    flags.rainbow = true;
    return false;
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];

    // `--` 以降はすべて位置引数として扱う
    if (token === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }

    // 短縮オプション（`-p`, `-k`, `-m`, `-c`, `-t`, `-e`, `-h`, `-y`, `-v`）
    if (token.startsWith('-') && !token.startsWith('--') && token.length > 1) {
      const eqIdx = token.indexOf('=');
      const shortKey = eqIdx >= 0 ? token.slice(0, eqIdx) : token;
      const inlineVal = eqIdx >= 0 ? token.slice(eqIdx + 1) : null;

      if (shortKey === '-h') {
        flags.help = true;
      } else if (shortKey === '-v') {
        flags.version = true;
      } else if (shortKey === '-y') {
        flags.yes = true;
      } else if (shortKey === '-p') {
        const consumedNext = consumePaletteOption(inlineVal, argv[i + 1]);
        if (consumedNext) i++;
      } else if (shortKey === '-k') {
        flags['key-color'] = inlineVal !== null ? inlineVal : argv[++i];
      } else if (shortKey === '-m') {
        flags.mode = inlineVal !== null ? inlineVal : argv[++i];
      } else if (shortKey === '-c') {
        flags['color-scheme'] = inlineVal !== null ? inlineVal : argv[++i];
      } else if (shortKey === '-t') {
        flags.theme = inlineVal !== null ? inlineVal : argv[++i];
      } else if (shortKey === '-e') {
        const val = inlineVal !== null ? inlineVal : argv[++i];
        if (val) flags.exclude.push(val);
      } else {
        parseError = `Unknown option "${token}". Run "googlize --help" for usage.`;
      }
      continue;
    }

    // ロングオプション（`--...`）
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      const key = eqIdx >= 0 ? token.slice(2, eqIdx) : token.slice(2);
      const inlineVal = eqIdx >= 0 ? token.slice(eqIdx + 1) : null;

      if (key === 'light') {
        flags['color-scheme'] = 'light';
      } else if (key === 'dark') {
        flags['color-scheme'] = 'dark';
      } else if (key === 'palette') {
        const consumedNext = consumePaletteOption(inlineVal, argv[i + 1]);
        if (consumedNext) i++;
      } else if (valueLongFlags.has(key)) {
        const val = inlineVal !== null ? inlineVal : argv[++i];
        if (key === 'exclude') {
          if (val) flags.exclude.push(val);
        } else {
          flags[key] = val;
        }
      } else {
        flags[key] = true;
      }
      continue;
    }

    positional.push(token);
  }

  // サブコマンドか、ダイレクト Googlize パスかを判別
  let command = 'help';
  let dir = '.';

  if (flags.help) {
    command = 'help';
  } else if (flags.version) {
    command = 'version';
  } else if (positional.length === 0) {
    command = 'help';
  } else if (KNOWN_SUBCOMMANDS.has(positional[0])) {
    command = positional[0];
    dir = positional[1] || '.';
  } else {
    // `googlize "PATH"` / `googlize -p #HEX "PATH"` / `googlize -p "PATH"`
    command = 'googlize';
    dir = positional[0];
  }

  return {
    command,
    dir,
    flags,
    parseError,
  };
}

/**
 * CLI を実行し、終了コード・標準出力・標準エラー・構造化データを返す
 *
 * @param {string[]} argv
 * @returns {{ exitCode: number, stdout: string, stderr: string, command: string, data?: unknown }}
 */
export function executeCli(argv) {
  const { command, dir, flags, parseError } = parseArgs(argv);

  if (parseError) {
    return {
      exitCode: 1,
      stdout: '',
      stderr: `Error: ${parseError}`,
      command,
    };
  }

  if (command === 'version') {
    return { exitCode: 0, stdout: `googlize v${CLI_VERSION}`, stderr: '', command };
  }

  if (flags.help || command === 'help') {
    return { exitCode: 0, stdout: HELP_TEXT, stderr: '', command: 'help' };
  }

  const commonPaletteOpts = {
    mode: flags.mode,
    colorScheme: flags['color-scheme'],
    keyColor: flags['key-color'],
    shiftColor: flags['shift-color'],
    rainbowWave: flags.rainbow === true ? true : undefined,
    theme: flags.theme,
    extraExcludeGlobs: flags.exclude,
  };

  try {
    switch (command) {
      case 'googlize': {
        const result = runGooglize(dir, {
          ...commonPaletteOpts,
          dryRun: flags['dry-run'] === true,
          backupDir: flags['backup-dir'],
          skipVerify: flags['skip-verify'] === true,
        });
        const stdout = flags.json
          ? JSON.stringify(result, null, 2)
          : formatGooglizeOutput(result);
        const failedVerify = result.verify && !result.verify.passed;
        return { exitCode: failedVerify ? 1 : 0, stdout, stderr: '', command, data: result };
      }

      case 'scan': {
        const target = resolveTarget(dir);
        const report = runScan(target.rootDir, {
          includeEmbedded: !flags['no-embedded'],
          extraExcludeGlobs: flags.exclude,
          out: flags.out,
        });
        const stdout = flags.json
          ? JSON.stringify(report, null, 2)
          : formatScanReport(target.displayTarget, report);
        return { exitCode: 0, stdout, stderr: '', command, data: report };
      }

      case 'plan': {
        const planView = runPlan(dir, commonPaletteOpts);
        const serializable = { ...planView };
        delete serializable._rawPlan;
        const stdout = flags.json
          ? JSON.stringify(serializable, null, 2)
          : formatPlanOutput(dir, planView);
        return { exitCode: 0, stdout, stderr: '', command, data: serializable };
      }

      case 'diff': {
        const result = runDiff(dir, commonPaletteOpts);
        const stdout = flags.json
          ? JSON.stringify(result, null, 2)
          : formatDiffOutput(result);
        return { exitCode: 0, stdout, stderr: '', command, data: result };
      }

      case 'palette': {
        const result = runPalette(dir, commonPaletteOpts);
        const stdout = flags.json
          ? JSON.stringify(result, null, 2)
          : formatPaletteOutput(result);
        return { exitCode: 0, stdout, stderr: '', command, data: result };
      }

      case 'apply': {
        const result = runApply(dir, {
          ...commonPaletteOpts,
          dryRun: flags['dry-run'] === true,
          write: flags.write === true,
          backupDir: flags['backup-dir'],
        });
        const stdout = flags.json
          ? JSON.stringify(result, null, 2)
          : formatApplyOutput(dir, result);
        return { exitCode: 0, stdout, stderr: '', command, data: result };
      }

      case 'verify': {
        const result = runVerify(dir, {
          ...commonPaletteOpts,
          strict: flags.strict === true,
          backupDir: flags['backup-dir'],
        });
        const stdout = flags.json
          ? JSON.stringify(result, null, 2)
          : formatVerifyOutput(dir, result);
        const exitCode = flags.strict && !result.passed ? 1 : 0;
        return { exitCode, stdout, stderr: '', command, data: result };
      }

      case 'revert': {
        const target = resolveTarget(dir);
        const result = runRevert(target.rootDir, {
          yes: flags.yes === true,
          backupDir: flags['backup-dir'],
        });
        const stdout = flags.json
          ? JSON.stringify(result, null, 2)
          : formatRevertOutput(target.displayTarget, result);
        const exitCode = result.status === 'confirmation-required' ? 1 : 0;
        return { exitCode, stdout, stderr: '', command, data: result };
      }

      case 'status': {
        const result = runStatus(dir, {
          backupDir: flags['backup-dir'],
          extraExcludeGlobs: flags.exclude,
        });
        const stdout = flags.json
          ? JSON.stringify(result, null, 2)
          : formatStatusOutput(result);
        return { exitCode: 0, stdout, stderr: '', command, data: result };
      }

      case 'init': {
        const result = runInit(dir, {
          force: flags.force === true,
          mode: flags.mode,
          colorScheme: flags['color-scheme'],
          keyColor: flags['key-color'],
          shiftColor: flags['shift-color'],
          rainbowWave: flags.rainbow === true ? true : undefined,
        });
        const stdout = flags.json
          ? JSON.stringify(result, null, 2)
          : formatInitOutput(result);
        const exitCode = result.status === 'already-exists' ? 1 : 0;
        return { exitCode, stdout, stderr: '', command, data: result };
      }

      default:
        return {
          exitCode: 1,
          stdout: '',
          stderr: `Unknown command "${command}". Run "googlize --help" for usage.`,
          command,
        };
    }
  } catch (err) {
    return {
      exitCode: 1,
      stdout: '',
      stderr: `Error: ${err.message}`,
      command,
    };
  }
}

/**
 * `/googlize ...` または `googlize ...` 形式のコマンド文字列をそのまま実行する。
 * プラグインツール（`/googlize ~`）と CLI バイナリの完全パリティを保証するエントリポイント。
 *
 * @param {string} rawCommand
 */
export function executeCommandString(rawCommand) {
  const argv = tokenizeCommandString(rawCommand);
  const res = executeCli(argv);
  return {
    ...res,
    argv,
    rawCommand: String(rawCommand || ''),
  };
}
