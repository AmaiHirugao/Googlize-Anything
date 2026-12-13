#!/usr/bin/env node
/**
 * インタラクティブデモビルダー (`scripts/build-demo.mjs`)
 *
 * 3 種類のサイト（NASA / Stripe / GitHub）の Before HTML に対して本物の @googlize/core パイプライン
 * （Stage 1 Scan -> Stage 2 Palette & Tokens -> Stage 3 Plan -> Stage 4 Apply -> Stage 5 Verify）
 * を実行し、以下を自動生成します：
 *   1. demo/sites/<id>/after.html（file:// でも即動作する Googlized 実機 HTML）
 *   2. demo/sites/<id>/before-preview.html（X-Ray オーバーレイ受信対応 Before HTML）
 *   3. demo/demo-data.js（本物の分類結果・4層トークン・Unified Diff・Verify 結果）
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  analyzeProject,
  createTransformPlan,
  applyTransformPlan,
  verifyProject,
} from '../packages/core/src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DEMO_DIR = path.join(ROOT, 'demo');
const ENERGY_UI_SRC = fs.readFileSync(
  path.join(ROOT, 'packages/energy-ui/src/google-energy-ui.js'),
  'utf8',
);

// ブラウザの file:// 直開きでもモジュール CORS 制限を受けず動作させるため、
// 実コードの export 宣言のみ外したインライン Web Components 登録スクリプトを構築
const INLINE_ENERGY_UI = `(function(){${ENERGY_UI_SRC.replace(/\bexport\s+/g, '')}})();`;
// インライン化した Web Components スクリプトに構文エラーが無いことをビルド冒頭で厳格検証
new vm.Script(INLINE_ENERGY_UI, { filename: 'google-energy-ui.inline.js' });

// 親デモ画面からの X-Ray オーバーレイ切替 & ライブ状態トリガーを受信するヘルパー
const DEMO_BRIDGE_SCRIPT = `
<script>
(function initDemoBridge() {
  const style = document.createElement('style');
  style.textContent = \`
    body.googlize-xray [data-googlize-xray="static"] {
      outline: 2px solid #34A853 !important;
      outline-offset: 4px !important;
      box-shadow: 0 0 0 5px rgba(52, 168, 83, 0.22) !important;
    }
    body.googlize-xray [data-googlize-xray="dynamic"] {
      outline: 2px solid #2B7FFF !important;
      outline-offset: 4px !important;
      box-shadow: 0 0 0 5px rgba(43, 127, 255, 0.24) !important;
    }
    body.googlize-xray [data-googlize-xray="excluded"] {
      outline: 2px dashed #FF4D8D !important;
      outline-offset: 3px !important;
      box-shadow: 0 0 0 5px rgba(255, 77, 141, 0.2) !important;
    }
    .gx-pill {
      position: fixed;
      bottom: 10px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 9999;
      display: none;
      gap: 8px;
      padding: 5px 12px;
      border-radius: 999px;
      background: rgba(12, 15, 22, 0.9);
      border: 1px solid rgba(255,255,255,0.18);
      color: #f1f3f4;
      font: 600 10.5px/1.2 Inter, system-ui, sans-serif;
      backdrop-filter: blur(8px);
      pointer-events: none;
      white-space: nowrap;
    }
    body.googlize-xray .gx-pill { display: flex; }
    .gx-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; margin-right: 4px; }
  \`;
  document.head.appendChild(style);

  function tagXrayTargets() {
    document.querySelectorAll('canvas, svg:has(animate), svg:has(animateTransform)').forEach((el) => {
      el.setAttribute('data-googlize-xray', 'excluded');
    });
    document.querySelectorAll('svg:not([data-googlize-xray="excluded"])').forEach((el) => {
      el.setAttribute('data-googlize-xray', 'static');
    });
    document.querySelectorAll('energy-bar, energy-pulse, energy-orb, form.prompt-bar, form.ai-prompt-bar, .ai-loading, .voice-assistant').forEach((el) => {
      if (!el.closest('energy-bar')) el.setAttribute('data-googlize-xray', 'dynamic');
    });
  }
  tagXrayTargets();

  const legend = document.createElement('div');
  legend.className = 'gx-pill';
  legend.innerHTML =
    '<span><i class="gx-dot" style="background:#34A853"></i>STATIC</span>' +
    '<span><i class="gx-dot" style="background:#2B7FFF"></i>DYNAMIC</span>' +
    '<span><i class="gx-dot" style="background:#FF4D8D"></i>EXCLUDED (PROTECTED)</span>';
  document.body.appendChild(legend);

  window.addEventListener('message', (ev) => {
    const data = ev.data || {};
    if (data.type === 'googlize:xray') {
      document.body.classList.toggle('googlize-xray', Boolean(data.enabled));
    } else if (data.type === 'googlize:set-state') {
      document.querySelectorAll('energy-bar, energy-pulse, energy-orb').forEach((el) => {
        el.setAttribute('state', data.state || 'idle');
      });
    } else if (data.type === 'googlize:demo-cycle') {
      const els = Array.from(document.querySelectorAll('energy-bar, energy-pulse, energy-orb'));
      if (els.length === 0) return;
      els.forEach((el) => el.setAttribute('state', 'listening'));
      setTimeout(() => els.forEach((el) => el.setAttribute('state', 'thinking')), 1850);
      setTimeout(() => els.forEach((el) => el.setAttribute('state', 'responding')), 3650);
      setTimeout(() => els.forEach((el) => el.setAttribute('state', 'idle')), 4350);
    }
  });
})();
</script>
`;

const DEMO_SITES = [
  {
    id: 'nasa',
    title: 'NASA',
    category: '86px 黒ヘッダー＆実写宇宙ヒーロー（ダーク）',
    mode: 'utility',
    colorScheme: 'dark',
    summary:
      '86px の漆黒ヘッダー（Explore・Search・NASA 公式ロゴ・NASA+ LIVE）、ISS 船外活動パブリックドメイン実写写真ヒーロー、Featured News 実写 4 列グリッドを忠実再現。元のヘッダー黒と赤枠 LIVE バッジを保持しつつ、16px カード・水平下端メディア境界・最優先赤 CTA の Z 軸圧力ブルームへ洗練します。',
    highlights: [
      '漆黒ヘッダー背景・白ナビ・赤枠 LIVE バッジの色ニュアンスを保持したまま Google ダーク UI へ統一',
      'NASA レッド #F64137 をアンカーに、最優先ヒーロー CTA のみ押下時 Z 軸膨張＋中央上寄り差し色ブルームを付与',
      'Featured News 4 列実写カードの下端水平境界を保持し、ヘッダー検索バーを連続スイープ付きピルへ変換',
    ],
    extraFiles: [],
  },
  {
    id: 'stripe',
    title: 'Stripe',
    category: '決済・金融インフラ（ライト）',
    mode: 'utility',
    colorScheme: 'light',
    summary:
      '4px の硬質なグリッド枠線と四角いボタンで構成された Stripe トップページを、無彩色ニュートラル 16px カード・適応型 compactNav・元幅（560px）を保つピル型検索バーへ刷新。料金カードのパープルステータスチップと背景リボン <canvas>（engine.js）は完全に保護します。',
    highlights: [
      'Stripe 実 SVG ロゴを #635BFF 固定＋45 度ペリウィンクル・ヒューシフト化',
      'プロンプトバーの元幅（560px）と料金カードのパープル配色チップを壊さず 16px トーナルカード＋ピル CTA へ刷新',
      '背景の斜めリボン <canvas> と engine.js は除外保護（変更 0 件）',
    ],
    extraFiles: ['engine.js'],
  },
  {
    id: 'github',
    title: 'GitHub',
    category: '開発者プラットフォーム（ライト）',
    mode: 'utility',
    colorScheme: 'light',
    summary:
      'Primer Light（方眼紙グリッド・細線枠）の GitHub トップページを、無彩色ニュートラル 16px カード・適応型 compactNav・高さ完全一致のピル型 Copilot 入力バーへ刷新。最優先 CTA「GitHub に登録」のみ押下時アニメーションへ絞り込み、背景 <canvas>（engine.js）は 1 バイトも変更しません。',
    highlights: [
      'Octicon SVG ロゴを #1F883D → ミントシアンのヒューシフトグラデーション化',
      'ヒーロー入力バーと隣接ボタンの高さを 0px 誤差で揃え、最優先 CTA 1 箇所のみ押下時圧力ブルームへ集約',
      '背景ネットワーク <canvas>（engine.js）は除外保護（変更 0 件）、入力バーは待機時無発光＆フォーカス時連続スイープ',
    ],
    extraFiles: ['engine.js'],
  },
];

const demoSitesOutput = [];

for (const site of DEMO_SITES) {
  const siteDir = path.join(DEMO_DIR, 'sites', site.id);
  const beforeHtmlPath = path.join(siteDir, 'before.html');
  const beforeHtml = fs.readFileSync(beforeHtmlPath, 'utf8');

  const tmpProject = fs.mkdtempSync(path.join(os.tmpdir(), `googlize-demo-${site.id}-`));
  try {
    fs.writeFileSync(path.join(tmpProject, 'index.html'), beforeHtml, 'utf8');
    for (const extra of site.extraFiles) {
      fs.copyFileSync(path.join(siteDir, extra), path.join(tmpProject, extra));
    }

    const filesForScan = [
      { path: 'index.html', content: beforeHtml },
      ...site.extraFiles.map((f) => ({
        path: f,
        content: fs.readFileSync(path.join(siteDir, f), 'utf8'),
      })),
    ];

    const scanReport = analyzeProject(filesForScan, { includeEmbedded: true });
    const plan = createTransformPlan({
      rootDir: tmpProject,
      mode: site.mode,
      colorScheme: site.colorScheme,
    });
    const applyResult = applyTransformPlan(plan, { write: true });
    const verifyResult = verifyProject(tmpProject, {
      mode: site.mode,
      colorScheme: site.colorScheme,
      keyColor: plan.palette.keyColor,
    });

    if (!verifyResult.passed) {
      throw new Error(`Verify failed for ${site.id}: ${verifyResult.errors.join('; ')}`);
    }

    let afterHtml = fs.readFileSync(path.join(tmpProject, 'index.html'), 'utf8');
    afterHtml = afterHtml.replace(
      /<script type="module" data-googlize-managed="true">\nimport '@googlize\/energy-ui';/,
      `<script data-googlize-managed="true">\n${INLINE_ENERGY_UI}`,
    );
    afterHtml = afterHtml.replace(/<\/body>/i, `${DEMO_BRIDGE_SCRIPT}\n</body>`);

    // 出力直前の全インライン <script> の JS 構文を検証（SyntaxError による UI 消失を完全防止）
    for (const m of afterHtml.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
      new vm.Script(m[1], { filename: `${site.id}/after.html::<script>` });
    }

    const beforePreviewHtml = beforeHtml.replace(/<\/body>/i, `${DEMO_BRIDGE_SCRIPT}\n</body>`);
    fs.writeFileSync(path.join(siteDir, 'before-preview.html'), beforePreviewHtml, 'utf8');
    fs.writeFileSync(path.join(siteDir, 'after.html'), afterHtml, 'utf8');

    demoSitesOutput.push({
      id: site.id,
      title: site.title,
      category: site.category,
      mode: site.mode,
      colorScheme: site.colorScheme,
      summary: site.summary,
      highlights: site.highlights,
      beforeSrc: `./sites/${site.id}/before-preview.html`,
      afterSrc: `./sites/${site.id}/after.html`,
      rawBeforeSrc: `./sites/${site.id}/before.html`,
      planId: plan.planId,
      paletteTokens: plan.paletteTokens,
      scanSummary: scanReport.summary,
      staticItems: scanReport.static.map((x) => ({
        id: x.id,
        reason: x.reason,
        module: x.recommendedModule,
      })),
      dynamicItems: scanReport.dynamic.map((x) => ({
        id: x.id,
        component: x.suggestedComponent,
        reason: x.reason,
      })),
      excludedItems: scanReport.excluded.map((x) => ({
        id: x.id,
        label: x.exclusionLabel,
        reason: x.reason,
      })),
      appliedFiles: applyResult.appliedFiles,
      unifiedDiff: plan.unifiedDiff,
      verify: {
        passed: verifyResult.passed,
        checks: verifyResult.checks,
      },
    });

    console.log(
      `[demo] Built "${site.id}": key=${plan.palette.keyColor} | ops=${plan.operations.length} | excluded=${scanReport.excluded.length} | verify=${verifyResult.passed ? 'PASS' : 'FAIL'}`,
    );
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
}

const dataJs = `// Auto-generated by scripts/build-demo.mjs using real @googlize/core pipeline\nwindow.GOOGLIZE_DEMO_DATA = ${JSON.stringify(
  demoSitesOutput,
  null,
  2,
)};\n`;

fs.writeFileSync(path.join(DEMO_DIR, 'demo-data.js'), dataJs, 'utf8');
console.log(`[demo] Wrote demo/demo-data.js (${demoSitesOutput.length} sites)`);
