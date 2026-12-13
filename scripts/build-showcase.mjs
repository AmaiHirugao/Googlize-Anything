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
const SHOWCASE_DIR = path.join(ROOT, 'showcase');
const ENERGY_UI_SRC = fs.readFileSync(
  path.join(ROOT, 'packages/energy-ui/src/google-energy-ui.js'),
  'utf8',
);

// ブラウザの file:// 直開きでもモジュール CORS 制限を受けず動作させるため、
// 実コードの export 宣言のみ外したインライン Web Components 登録スクリプトを構築
const INLINE_ENERGY_UI = `(function(){${ENERGY_UI_SRC.replace(/\bexport\s+/g, '')}})();`;
// インライン化した Web Components スクリプトに構文エラーが無いことをビルド冒頭で厳格検証
new vm.Script(INLINE_ENERGY_UI, { filename: 'google-energy-ui.inline.js' });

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
    category: '日本語版 Vector 2022 3カラム構成（CC BY-SA / MediaWiki）',
    mode: 'utility',
    colorScheme: 'light',
    summary:
      '実サイト（ja.wikipedia.org）の Vector 2022 3 カラム構造（左目次・中央記事＋出典 Ambox＋右フロート Infobox・右表示設定）を忠実に再現した上で Googlize を適用。検索バーを連続コメットスイープ付きピルへ昇華し、全体を読みやすい無彩色 Google ミニマリズムへ刷新します。',
    highlights: [
      'Vector 2022 の 3 カラム（208px / 752px / 196px）・タブ下線・Infobox を実測再現',
      'Wikipedia リンクブルー #3366CC をアンカーに 4 層ヒューシフト配色へ統一',
      'ヘッダー検索バーは待機時無発光、フォーカス時に上辺左→右カーブ大減速→右下消灯の連続スイープ',
    ],
    extraFiles: [],
  },
  {
    id: 'hacker-news',
    title: 'Hacker News',
    category: 'news.ycombinator.com テーブルリスト構造（Y Combinator 調）',
    mode: 'utility',
    colorScheme: 'light',
    summary:
      '実サイト（news.ycombinator.com）の 85% 幅・24px オレンジ帯・#F6F6EF サーフェス・Verdana 2 行番号リスト・下部 Algolia 検索欄を忠実に再現。Googlize により無骨な 2000 年代テーブル UI が清潔な Google ニュートラルサーフェスと等幅データ表・ピル検索バーへ変貌します。',
    highlights: [
      '実サイトの 24px オレンジ帯・10pt タイトル＋7pt メタの 2 行リスト構造を忠実再現',
      'HN オレンジ #FF6600 をアンカーに、清潔な白サーフェス＆ピルナビへモダン化',
      '最下部の検索欄を <energy-bar> へ変換し、普段は静かに佇みアクション時のみ反応',
    ],
    extraFiles: [],
  },
  {
    id: 'nasa',
    title: 'NASA',
    category: 'nasa.gov 86px 黒ヘッダー＆実写宇宙ヒーロー',
    mode: 'utility',
    colorScheme: 'dark',
    summary:
      '実サイト（www.nasa.gov）の 86px 黒ヘッダー（Explore・Search・NASA 公式ロゴ・NASA+ LIVE）、本物 ISS 船外活動パブリックドメイン写真による 620px フルブリードヒーロー、Featured News 実写 4 列グリッドを忠実再現。写真メディアを一切損なわず Google ダーク UI へ刷新します。',
    highlights: [
      '86px 黒ヘッダー＋本物 ISS 船外活動写真ヒーロー直結型（標準のゆったりナビを維持）',
      'NASA レッド #F64137 をアンカーに CTA・4 列実写ニュースカード（水平下端境界）を Google ダーク UI へ統一',
      'ヘッダー検索バーを待機時無発光・フォーカス時 1.75s 連続スイープの動的 UI へ変換',
    ],
    extraFiles: [],
  },
  {
    id: 'nodejs',
    title: 'Node.js',
    category: 'nodejs.org ダーク 2カラム＆コードエディタ構成（MIT）',
    mode: 'utility',
    colorScheme: 'dark',
    summary:
      '実サイト（nodejs.org/en）のダークモード（#0D121C）、上部アンバー通知バナー、64px ナビ＋⌘K 検索バー、左 Run JavaScript Everywhere（2 ボタン＋パートナータイル）＋右タブ付きコードボックスを忠実再現。背景の六角形グロー <canvas> を保護しつつ Google ダーク UI へ昇華します。',
    highlights: [
      '実測 1056px 2 カラム（400px 左ヒーロー＋544px コードエディタ）と上部通知バナーを忠実再現',
      'Node グリーン #417E38 をアンカーにダークニュートラル面・ピル CTA・検索バーへ統一',
      'engine.js と六角形グリッド <canvas> は変更 0 件、ヘッダー ⌘K 検索バーに連続スイープを付与',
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

    // 出力直前の全インライン <script> の JS 構文を検証（SyntaxError による UI 消失を完全防止）
    for (const m of afterHtml.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
      new vm.Script(m[1], { filename: `${site.id}/after.html::<script>` });
    }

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
