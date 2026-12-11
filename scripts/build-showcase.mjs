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
      setTimeout(() => els.forEach((el) => el.setAttribute('state', 'thinking')), 1850);
      setTimeout(() => els.forEach((el) => el.setAttribute('state', 'responding')), 3650);
      setTimeout(() => els.forEach((el) => el.setAttribute('state', 'idle')), 4350);
    }
  });
})();
</script>
`;

const SITES = [
  {
    id: 'wikipedia',
    title: 'Wikipedia',
    category: 'フリー百科事典（CC BY-SA / MediaWiki GPL）',
    mode: 'utility',
    colorScheme: 'light',
    summary:
      '古典的な枠線とセリフ体で構成された百科事典 UI を、Google AI 時代の無彩色ミニマリズム・16px カード・ピル型サイドバーナビ・等幅インフォボックス表へ刷新。検索バーは普段フラットに佇み、フォーカス時のみ上辺左から右カーブを経て右下へ抜ける連続コメット光が流れます。',
    highlights: [
      '白＆無彩色ライトグレーの面階層・16px カード・フルブリード水平サムネイルへ統一刷新',
      '百科事典ブルー #3366CC をアンカーにロゴ・CTA・リンクを4層ヒューシフト配色へ変換',
      '待機時は完全無発光、検索フォーカス時に 1.75s の連続加速度スイープで反応し自動退潮',
    ],
    extraFiles: [],
  },
  {
    id: 'hacker-news',
    title: 'Hacker News',
    category: '開発者ニュースコミュニティ（Y Combinator 調レイアウト）',
    mode: 'utility',
    colorScheme: 'light',
    summary:
      'オレンジ帯とベージュ背景の超ミニマルな開発者向けリスト UI を、清潔な Google Design System へ劇的に再構築。広い同色縦余白を自動検知して compactNav（縦パディング 6px）を適用し、スロップ感のない引き締まったナビゲーションを実現しています。',
    highlights: [
      '広い同色縦余白のヘッダーを自動検知し compactNav（padding: 6px 12px）でピルを圧縮整列',
      'HN オレンジ #FF6600 をアンカーに、待機時マット単色＋アクション時ワンショット光の CTA へ変換',
      'リストカード・フィルターチップ・検索ピルを無彩色ニュートラル基調で読みやすく整理',
    ],
    extraFiles: [],
  },
  {
    id: 'nasa',
    title: 'NASA Portal',
    category: '宇宙ミッションポータル（米国連邦パブリックドメイン題材）',
    mode: 'utility',
    colorScheme: 'dark',
    summary:
      '濃い宇宙ヒーロー面がヘッダーに直結するダークポータル。濃い色面ヒーロー直結時は標準のゆったりしたナビピルを維持しつつ、60fps 軌道シミュレーター <canvas> と engine.js を 1 バイトも改変せず保護したまま、ミッションカード群と探索バーを Google ダーク UI へ刷新します。',
    highlights: [
      '濃いヒーロー面直結レイアウトでは標準ナビピルを維持し、カードサムネイルの下端を水平に保持',
      'ミッションレッド #E63946 のヒューシフト配色＋ニュートラルダーク面（#131314 / #1C1C1E）へ統一',
      'engine.js と軌道 <canvas> は excluded 保護（変更 0 件）、探索バーはアクション時のみ連続発光',
    ],
    extraFiles: ['engine.js'],
  },
  {
    id: 'nodejs',
    title: 'Node.js',
    category: 'オープンソース JS ランタイム（OpenJS Foundation / MIT）',
    mode: 'utility',
    colorScheme: 'light',
    summary:
      '方眼紙グリッドと広い白縦余白を持つ現代の開発者向け公式サイト。方眼紙背景を含む同色縦余白を正しく検知して compactNav を自動適用し、リアルタイム libuv イベントループ <canvas> を保護しながら、ドキュメント検索と機能カードを Google の静かなミニマリズムへ統合します。',
    highlights: [
      '方眼紙グリッドの広い白縦余白を自動検知し compactNav を適用（のっぺり感・スロップ防止）',
      'Node グリーン #339933 をアンカーに六角形アイコン・CTA・検索バーの4層スペクトルを自動導出',
      'engine.js と libuv イベントループ <canvas> は変更 0 件、ドキュメント検索は連続コメット演出',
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
