/**
 * `googlize palette [options] <PATH>` コマンド実装
 * 対象サイトのカラーパレット・4層ヒューシフトトークン・カスタム shift 色・
 * Google 虹色ウェーブ設定および WCAG コントラスト比を事前診断・可視化する
 */

import {
  analyzeProject,
  loadProjectConfig,
  scanProjectFiles,
  resolveDesignPalette,
  generateSurfaceTokens,
} from '../../../core/src/index.js';
import { resolveTarget } from '../target.js';

/**
 * パレットとサーフェストークンを解決して診断オブジェクトを返す
 *
 * @param {string} [targetPath='.']
 * @param {object} [options]
 */
export function runPalette(targetPath = '.', options = {}) {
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

  const mode = options.mode || config.mode || 'utility';
  const colorScheme = options.colorScheme || config.colorScheme || 'dark';
  const palette = resolveDesignPalette({
    keyColor: options.keyColor || config.keyColor,
    shiftColor: options.shiftColor || config.shiftColor,
    rainbowWave: options.rainbowWave !== undefined ? Boolean(options.rainbowWave) : Boolean(config.rainbowWave),
    theme: options.theme || config.theme,
    files,
    staticItems: scanReport.static,
  });

  const surfaceTokens = generateSurfaceTokens({
    palette,
    colorScheme,
    mode,
  });

  return {
    target: target.displayTarget,
    mode,
    colorScheme,
    paletteMode: palette.paletteMode,
    name: palette.name,
    keyColor: palette.keyColor,
    keyColorSource: palette.keyColorSource,
    shiftColor: palette.shiftColor || null,
    rainbowWave: Boolean(palette.rainbowWave),
    energyPalette: palette.energyPalette || null,
    tokens: palette.tokens,
    onPrimary: surfaceTokens.tokens['--googlize-on-primary'],
    contrastCheck: surfaceTokens.contrastCheck,
  };
}

/**
 * パレット診断結果を人間可読形式で整形する
 */
export function formatPaletteOutput(result) {
  const wave = result.rainbowWave
    ? 'Google Rainbow Wave (#4285F4 -> #34A853 -> #FBBC05 -> #EA4335 -> #A142F4)'
    : result.shiftColor
      ? `Custom Shift (${result.shiftColor})`
      : 'Hue-Shift (Adjacent Spectrum)';

  const c = result.contrastCheck;
  return [
    `[googlize palette] ${result.target}`,
    `Mode      : ${result.paletteMode} (${result.name})`,
    `Key Source: ${result.keyColorSource}`,
    `Wave Mode : ${wave}`,
    `Primary   : ${result.tokens.primary} (on-primary: ${result.onPrimary})`,
    `Shift     : ${result.tokens.shift}`,
    `Glow      : ${result.tokens.glow}`,
    `Spark     : ${result.tokens.spark}`,
    `Surface   : ${result.colorScheme} | WCAG AA: ${c.meetsAA ? 'PASS' : 'FAIL'} (bg=${c.primaryOnBg}:1, surface=${c.primaryOnSurface}:1, sub=${c.secondaryOnSurface}:1)`,
  ].join('\n');
}
