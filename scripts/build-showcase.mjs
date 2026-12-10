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
      '硬質なラック枠線と旧来の角張り UI を、Google AI 時代のミュートなニュートラルスレート面・26px 角丸・ピル型 CTA・ヒューシフト配色へ全面刷新。60fps オシロスコープ <canvas> は完全保護し、AI 音色生成バーは普段静かに佇み、生成時のみほのかに輝いて収束します。',
    highlights: [
      '画面全体を Material 3 トーナル面＋26px 角丸＋ピル型ボタンへ統一刷新',
      '元色 #0FBC5F を 70% 維持しロゴ・CTA・ノブ・ステップを隣接色相へシフト',
      'engine.js と <canvas> は変更 0 件、AI 入力欄は待機時無発光・介入時のみほのかに点灯',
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
      '明朝体・生成り紙・細線枠のクラシックな焙煎所 EC を、Google Workspace 調の清潔な白＆アイスグレー（#F0F4F9）の面階層・Google Sans 系サンセリフ・ピル型ナビ＆CTA へ一新。クリムゾン #E52E38 はコーラルマゼンタへシフトし、AI バリスタ診断は操作時のみ穏やかに反応します。',
    highlights: [
      '白＋#F0F4F9 トーナルサーフェス・枠線レスの大きな角丸・サンセリフへ全面刷新',
      '元色 #E52E38 をアンカーにロゴ・ヒーロー面・ピル型 CTA をコーラルマゼンタへシフト',
      '待機時はコンテンツ主役（無発光）、診断送信時のみほのかな光が出て回答後すぐ後退',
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
      '濃紺ベース＆硬質ボーダーの金融管理画面を、Google Cloud / Gemini 系のニュートラルスレート面・ピル型サイドバーナビ・26px トーナルカード・ヒューシフト資産配分バーへ刷新。AI 検索バーは Search 型ピルとして静かに佇み、分析実行時のみオーブ・パルスと連動します。',
    highlights: [
      'サイドバーのピル型アクティブナビ・26px トーナルカード・等幅数値テーブルへ刷新',
      'ロイヤルブルー #2B7FFF → ペリウィンクルへのヒューシフトをロゴ・CTA・配分バーへ統一',
      '普段は静かな Search 型ピル、分析開始時のみほのかなシマー＆音声オーブが合図し後退',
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
      'リアルタイム宇宙星雲 <canvas> と回転 SMIL レーダーへの変更を 0 件に保ちつつ、HUD パネル群を Google Glass 風の滑らかな 26px フロスト面・ピル型指令バー・ヒューシフト艦隊エンブレムへ刷新。AI 戦術参謀と副官 ARIA は作戦立案時のみ明瞭に合図し完了で後退します。',
    highlights: [
      'HUD パネル・資源バー・作戦ボタンを 26px フロストサーフェス＆ピル形状へ統一刷新',
      'ソーラーイエロー #FFCA0A → ウォームブラッシュピンクのヒューシフトをエンブレムと CTA へ適用',
      'engine.js / <canvas> / SMIL レーダー変更 0 件、AI 介入時のみ光り回答後に静かに後退',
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
    afterHtml = afterHtml.replace(
      /<script type="module" data-googlize-managed="true">\nimport '@googlize\/energy-ui';/,
      `<script data-googlize-managed="true">\n${INLINE_ENERGY_UI}`,
    );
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
