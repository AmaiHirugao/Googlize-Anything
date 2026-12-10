#!/usr/bin/env node
/**
 * プロモーション・ショーケースビルダー (`scripts/build-showcase.mjs`)
 *
 * 4 種類のダミーサイト（Before）に対して本物の @googlize/core パイプライン
 * （Stage 1 Scan -> Stage 2 Palette & Tokens -> Stage 3 Plan -> Stage 4 Apply -> Stage 5 Verify）
 * を実行し、以下を自動生成します：
 *   1. showcase/sites/<id>/after.html（file:// でも即動作する Googlized 実機 HTML）
 *   2. showcase/showcase-data.js（本物の分類結果・4層トークン・Unified Diff・Verify 結果）
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  analyzeProject,
  createTransformPlan,
  applyTransformPlan,
  verifyProject,
} from '../packages/core/src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SHOWCASE_DIR = path.join(ROOT, 'showcase');
const ENERGY_UI_SRC = fs.readFileSync(
  path.join(ROOT, 'packages/energy-ui/src/google-energy-ui.js'),
  'utf8',
);

// ブラウザの file:// 直開きでもモジュール CORS 制限を受けず動作させるため、
// 実コードの export 宣言のみ外したインライン Web Components 登録スクリプトを構築
const INLINE_ENERGY_UI = `(function(){${ENERGY_UI_SRC.replace(/\bexport\s+/g, '')}})();`;

// 親ショーケース画面からの X-Ray オーバーレイ切替 & ライブ状態トリガー（Listening/Thinking/Responding）を受信するヘルパー
const SHOWCASE_BRIDGE_SCRIPT = `
<script>
(function initShowcaseBridge() {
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

  // X-Ray 用の視覚タグ付け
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
      setTimeout(() => els.forEach((el) => el.setAttribute('state', 'thinking')), 900);
      setTimeout(() => els.forEach((el) => el.setAttribute('state', 'responding')), 2200);
      setTimeout(() => els.forEach((el) => el.setAttribute('state', 'idle')), 3200);
    }
  });
})();
</script>
`;

const SITES = [
  {
    id: 'aether-synth',
    title: 'AETHER-8 Modular',
    category: '音楽制作 DAW / Web シンセサイザー',
    mode: 'dialogue',
    colorScheme: 'dark',
    summary:
      '60fps で連続描画されるオシロスコープ <canvas> と 8 ステップシーケンサーを完全保護（Excluded）したまま、ブランドロゴの緑→ミントシアン・ヒューシフトと AI サウンド生成バー（<energy-bar> / <energy-pulse>）だけを安全に Googlize。',
    highlights: [
      '元色 #0FBC5F（エメラルド）を 70% 維持しミントシアンへヒューシフト',
      'engine.js と <canvas#oscilloscope-canvas> を除外保護し常時発動バグ 0 件',
      'AI 音色パッチ入力欄に有界ライフサイクル付き <energy-bar> を適用',
    ],
    extraFiles: ['engine.js'],
  },
  {
    id: 'kurokawa-roastery',
    title: 'KUROKAWA ROASTERY',
    category: 'スペシャルティコーヒー焙煎所 EC（ライト）',
    mode: 'dialogue',
    colorScheme: 'light',
    summary:
      '清澄白河のコーヒー焙煎所 EC（明朝体＋生成り紙のライトテーマ）を壊さず、クリムゾンレッド #E52E38 をコーラルマゼンタへヒューシフト。AI バリスタ豆診断プロンプトと待機インジケータに穏やかな発光エネルギーを統合。',
    highlights: [
      'ライトテーマ専用サーフェストークン（WCAG 2.1 AA 4.5:1 以上）を自動適用',
      '元色 #E52E38 をアンカー固定し、白混色でないコーラルマゼンタへシフト',
      '注文カタログ（Content is King）を邪魔せず AI 診断時のみ発光・収束',
    ],
    extraFiles: [],
  },
  {
    id: 'solaris-finance',
    title: 'SOLARIS WEALTH',
    category: '資産管理・ポートフォリオ分析 SaaS',
    mode: 'dialogue',
    colorScheme: 'dark',
    summary:
      '総資産・アセットアロケーション・約定履歴を備えたフィンテック SaaS ダッシュボード。ロイヤルブルー #2B7FFF をペリウィンクルへシフトさせ、<energy-bar>・<energy-pulse>・<energy-orb> の 3 コンポーネントすべてを統合。',
    highlights: [
      'ロイヤルブルー #2B7FFF → ペリウィンクル発光＋バイオレット加算交差（1+1=3）',
      'サイドバーの音声アドバイザーに Canvas 加算合成の <energy-orb> を自動配置',
      'AI ポートフォリオ分析実行で 3 コンポーネントが連動して思考→収束',
    ],
    extraFiles: [],
  },
  {
    id: 'starforge-odyssey',
    title: 'STARFORGE: ODYSSEY IX',
    category: 'リアルタイム宇宙開拓ブラウザゲーム',
    mode: 'dialogue',
    colorScheme: 'dark',
    summary:
      'リアルタイム宇宙星雲 <canvas> と回転 SMIL レーダー <svg> が常時稼働する SF ブラウザゲーム。ゲーム描画と SMIL レーダーへの変更を 0 件に保証しつつ、艦隊エンブレムと AI 戦術参謀 HUD だけを Googlize。',
    highlights: [
      'ソーラーイエロー #FFCA0A → ウォームブラッシュピンクの「1+1=3」発光',
      'engine.js / <canvas#starfield-canvas> / SMIL <svg#radar-smil> への変更 0 件',
      'AI 戦術参謀コマンド欄と AI 副官 ARIA（<energy-orb>）を有界ライフサイクル化',
    ],
    extraFiles: ['engine.js'],
  },
];

const showcaseSitesOutput = [];

for (const site of SITES) {
  const siteDir = path.join(SHOWCASE_DIR, 'sites', site.id);
  const beforeHtmlPath = path.join(siteDir, 'before.html');
  const beforeHtml = fs.readFileSync(beforeHtmlPath, 'utf8');

  // 本物の @googlize/core パイプラインを実行するためのクリーンな一時プロジェクトを作成
  const tmpProject = fs.mkdtempSync(path.join(os.tmpdir(), `googlize-showcase-${site.id}-`));
  try {
    fs.writeFileSync(path.join(tmpProject, 'index.html'), beforeHtml, 'utf8');
    for (const extra of site.extraFiles) {
      fs.copyFileSync(path.join(siteDir, extra), path.join(tmpProject, extra));
    }

    // Stage 1: Scan
    const filesForScan = [
      { path: 'index.html', content: beforeHtml },
      ...site.extraFiles.map((f) => ({
        path: f,
        content: fs.readFileSync(path.join(siteDir, f), 'utf8'),
      })),
    ];
    const scanReport = analyzeProject(filesForScan, { includeEmbedded: true });

    // Stage 2 & 3: Plan
    const plan = createTransformPlan({
      rootDir: tmpProject,
      mode: site.mode,
      colorScheme: site.colorScheme,
    });

    // Stage 4: Apply (--write)
    const applyResult = applyTransformPlan(plan, { write: true });

    // Stage 5: Verify
    const verifyResult = verifyProject(tmpProject, {
      mode: site.mode,
      keyColor: plan.palette.keyColor,
    });

    if (!verifyResult.passed) {
      throw new Error(`Verify failed for ${site.id}: ${verifyResult.errors.join('; ')}`);
    }

    // 変換後の index.html を取得し、スタンドアロンプレビュー用にインライン @googlize/energy-ui + X-Ray ブリッジを同梱
    let afterHtml = fs.readFileSync(path.join(tmpProject, 'index.html'), 'utf8');
    // ライトテーマサイトでは <energy-bar> の内側サーフェスが馴染むよう明示微調整
    const lightFixCss = site.colorScheme === 'light'
      ? `<style data-googlize-preview-polish="true">energy-bar[data-googlize-managed="true"] { --e-surface: #ffffff; --e-border: #dfd5c8; --e-radius: 14px; } energy-bar[data-googlize-managed="true"] .prompt-bar { background: transparent; border: none; }</style>`
      : `<style data-googlize-preview-polish="true">energy-bar[data-googlize-managed="true"] .prompt-bar, energy-bar[data-googlize-managed="true"] .ai-prompt-bar { background: transparent; border: none; }</style>`;

    afterHtml = afterHtml.replace(
      /<script type="module" data-googlize-managed="true">\nimport '@googlize\/energy-ui';/,
      `<script data-googlize-managed="true">\n${INLINE_ENERGY_UI}`,
    );
    afterHtml = afterHtml.replace(/<\/head>/i, `${lightFixCss}\n</head>`);
    afterHtml = afterHtml.replace(/<\/body>/i, `${SHOWCASE_BRIDGE_SCRIPT}\n</body>`);

    // before.html にも X-Ray オーバーレイ受信用の軽量ブリッジ版（before-preview.html）を出力（元の before.html は純粋なまま維持）
    const beforePreviewHtml = beforeHtml.replace(/<\/body>/i, `${SHOWCASE_BRIDGE_SCRIPT}\n</body>`);

    fs.writeFileSync(path.join(siteDir, 'before-preview.html'), beforePreviewHtml, 'utf8');
    fs.writeFileSync(path.join(siteDir, 'after.html'), afterHtml, 'utf8');

    showcaseSitesOutput.push({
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
      `[showcase] Built "${site.id}": key=${plan.palette.keyColor} | ops=${plan.operations.length} | excluded=${scanReport.excluded.length} | verify=${verifyResult.passed ? 'PASS' : 'FAIL'}`,
    );
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
}

const dataJs = `// Auto-generated by scripts/build-showcase.mjs using real @googlize/core pipeline\nwindow.GOOGLIZE_SHOWCASE_DATA = ${JSON.stringify(
  showcaseSitesOutput,
  null,
  2,
)};\n`;

fs.writeFileSync(path.join(SHOWCASE_DIR, 'showcase-data.js'), dataJs, 'utf8');
console.log(`[showcase] Wrote showcase/showcase-data.js (${showcaseSitesOutput.length} sites)`);
