/**
 * @googlize/core — Unified Public API
 * CLI（@googlize/cli）とハーネスプラグイン（@googlize/harness-plugin）の両方から
 * 同一ロジックを共有する純粋コア層エントリポイント。
 */

export {
  EXCLUSION_RULES,
  normalizePath,
  globToRegExp,
  extractEmbeddedElements,
  classifyFile,
  analyzeProject,
} from './classifier.js';

export {
  REFERENCE_ANCHOR_PALETTES,
  normalizeHex,
  hexToRgb,
  rgbToHsl,
  hslToHex,
  classifyHueFamily,
  deriveHueShiftedPalette,
  deriveCustomShiftPalette,
  extractKeyColorFromFiles,
  resolveFreeThemePalette,
  resolveDesignPalette,
  applyGradientToSvg,
} from './palette.js';

export {
  relativeLuminance,
  contrastRatio,
  generateSurfaceTokens,
  renderSurfaceTokensCss,
} from './tokens.js';

export {
  createUnifiedDiff,
  createMultiFileUnifiedDiff,
} from './diff.js';

export {
  isPngGooglizeManaged,
  decodePng,
  encodePng,
  applyGradientToPngBuffer,
} from './png.js';

export {
  TEXT_EXTS,
  BINARY_ASSET_EXTS,
  loadProjectConfig,
  scanProjectFiles,
  sha256Short,
} from './fs-utils.js';

export { createTransformPlan } from './planner.js';

export {
  applyTransformPlan,
  revertProject,
  verifyProject,
} from './applier.js';
