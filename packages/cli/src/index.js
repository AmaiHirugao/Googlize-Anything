/**
 * @googlize/cli — Programmatic API & CLI Argument Dispatcher
 */

import { runScan, formatScanReport } from './commands/scan.js';
import { runPlan, formatPlanOutput } from './commands/plan.js';
import { runApply, formatApplyOutput } from './commands/apply.js';
import { runVerify, formatVerifyOutput } from './commands/verify.js';
import { runRevert, formatRevertOutput } from './commands/revert.js';

export {
  runScan as scan,
  runPlan as plan,
  runApply as apply,
  runVerify as verify,
  runRevert as revert,
};

const HELP_TEXT = `
googlize — Safely apply Google AI-Era (2025-2026) Design System to Web Apps & Browser Games

Usage:
  googlize scan   [dir] [--json] [--out <file>] [--no-embedded]
  googlize plan   [dir] [--mode utility|dialogue] [--key-color <#HEX>] [--theme <text>] [--json]
  googlize apply  [dir] [--dry-run] [--write] [--backup-dir <dir>] [--mode ...] [--key-color ...] [--theme ...] [--json]
  googlize verify [dir] [--strict] [--backup-dir <dir>] [--json]
  googlize revert [dir] [--yes] [--backup-dir <dir>] [--json]
`.trim();

/**
 * CLI 引数を依存ゼロでパースする
 * @param {string[]} argv
 */
export function parseArgs(argv) {
  const positional = [];
  const flags = {
    exclude: [],
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) {
      if (token === '-h') flags.help = true;
      else if (token === '-y') flags.yes = true;
      else positional.push(token);
      continue;
    }

    const eqIdx = token.indexOf('=');
    const key = eqIdx >= 0 ? token.slice(2, eqIdx) : token.slice(2);
    const inlineVal = eqIdx >= 0 ? token.slice(eqIdx + 1) : null;

    const valueFlags = new Set(['out', 'mode', 'key-color', 'theme', 'backup-dir', 'exclude']);
    if (valueFlags.has(key)) {
      const val = inlineVal !== null ? inlineVal : argv[++i];
      if (key === 'exclude') flags.exclude.push(val);
      else flags[key] = val;
    } else {
      flags[key] = true;
    }
  }

  return {
    command: positional[0] || 'help',
    dir: positional[1] || '.',
    flags,
  };
}

/**
 * CLI を実行し、終了コード・標準出力・標準エラーを返す（テスト容易性のため純粋関数化）
 *
 * @param {string[]} argv
 * @returns {{ exitCode: number, stdout: string, stderr: string }}
 */
export function executeCli(argv) {
  const { command, dir, flags } = parseArgs(argv);

  if (flags.help || command === 'help') {
    return { exitCode: 0, stdout: HELP_TEXT, stderr: '' };
  }

  try {
    switch (command) {
      case 'scan': {
        const report = runScan(dir, {
          includeEmbedded: !flags['no-embedded'],
          extraExcludeGlobs: flags.exclude,
          out: flags.out,
        });
        const stdout = flags.json
          ? JSON.stringify(report, null, 2)
          : formatScanReport(dir, report);
        return { exitCode: 0, stdout, stderr: '' };
      }

      case 'plan': {
        const planView = runPlan(dir, {
          mode: flags.mode,
          keyColor: flags['key-color'],
          theme: flags.theme,
          extraExcludeGlobs: flags.exclude,
        });
        const serializable = { ...planView };
        delete serializable._rawPlan;
        const stdout = flags.json
          ? JSON.stringify(serializable, null, 2)
          : formatPlanOutput(dir, planView);
        return { exitCode: 0, stdout, stderr: '' };
      }

      case 'apply': {
        const result = runApply(dir, {
          dryRun: flags['dry-run'] === true,
          write: flags.write === true,
          backupDir: flags['backup-dir'],
          mode: flags.mode,
          keyColor: flags['key-color'],
          theme: flags.theme,
          extraExcludeGlobs: flags.exclude,
        });
        const stdout = flags.json
          ? JSON.stringify(result, null, 2)
          : formatApplyOutput(dir, result);
        return { exitCode: 0, stdout, stderr: '' };
      }

      case 'verify': {
        const result = runVerify(dir, {
          strict: flags.strict === true,
          backupDir: flags['backup-dir'],
          mode: flags.mode,
          keyColor: flags['key-color'],
          theme: flags.theme,
        });
        const stdout = flags.json
          ? JSON.stringify(result, null, 2)
          : formatVerifyOutput(dir, result);
        const exitCode = flags.strict && !result.passed ? 1 : 0;
        return { exitCode, stdout, stderr: '' };
      }

      case 'revert': {
        const result = runRevert(dir, {
          yes: flags.yes === true,
          backupDir: flags['backup-dir'],
        });
        const stdout = flags.json
          ? JSON.stringify(result, null, 2)
          : formatRevertOutput(dir, result);
        const exitCode = result.status === 'confirmation-required' ? 1 : 0;
        return { exitCode, stdout, stderr: '' };
      }

      default:
        return {
          exitCode: 1,
          stdout: '',
          stderr: `Unknown command "${command}". Run "googlize --help" for usage.`,
        };
    }
  } catch (err) {
    return {
      exitCode: 1,
      stdout: '',
      stderr: `Error: ${err.message}`,
    };
  }
}
