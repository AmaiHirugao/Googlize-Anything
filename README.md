# Googlize Anything (CLI / Harness Plugin)

既存の Web アプリケーションおよびブラウザゲームの UI 層へ、**Google AI 時代（2025–2026）のデザイン言語**（Designing Google for the AI Era）を安全かつ非破壊に適用するための統合モノレポキットです。

単一のゼロ依存コアエンジン（`@googlize/core`）を共有し、以下の 2 形態でパッケージングされています。

1. **CLI ライブラリ（`@googlize/cli`）**: ローカル開発環境や CI から単体実行できる `googlize` コマンドおよびプログラマティック API
2. **ハーネス直結プラグイン（`@googlize/harness-plugin`）**: Antigravity 等のエージェントハーネスから JSON Schema 準拠の構造化ツールとして直接呼び出せるプラグイン

---

## 設計不変条件（Safety Invariants）

- **常時発動バグの完全防止（`excluded` 非干渉）**:
  - ゲームループ（`requestAnimationFrame`、`THREE`/`Phaser`/`PIXI`/WebGL/Canvas 連続描画）、プロシージャル生成（Perlin/Simplex ノイズ、地形・ダンジョン生成、パーティクル）、GLSL シェーダー、Lottie/GSAP/SMIL 連続アニメ、自動生成成果物（`dist/`、`node_modules/`、`*.min.js`、`@generated`）、およびカスタム `excludeGlobs` には **一切の変換・ラップを適用しません**。
  - 混在 HTML 内の `<canvas>` や SMIL `<svg>` も要素単位で保護シールド処理され、1 バイトも変更されません。
- **有界ライフサイクル（Content is King）**:
  - 動的エネルギー UI（`<energy-bar>` / `<energy-pulse>` / `<energy-orb>`）は開始トリガー（フォーカス・入力・送信）と終了トリガー（応答完了・エラー・キャンセル）を持ち、`idle → listening → thinking → responding` を経て静かに後退します。
  - すべてのアニメーションで `prefers-reduced-motion: reduce` を尊重します。
- **カラーパレットの 2 モード原則**:
  - **リファレンス準拠モード（デフォルト）**: 元ロゴ／ブランドカラーをキーカラー（面積比 約 65–75%）に固定し、白混色のチョーク調を避けて隣接色相へヒューシフト＋「1 + 1 = 3」加算発光を適用します。
  - **自由テーマモード（`--theme` / `theme` 指定時）**: 指定されたテーマ・ムードに合わせて高彩度な隣接スペクトラム配色を自由に構築します。
- **冪等性 & ドライラン既定**:
  - `data-googlize-managed="true"` マーカーおよび PNG `tEXt` チャンクにより、2 回連続で適用しても 2 回目の差分は 0 行です。
  - CLI は `--dry-run`、ハーネスプラグインは `confirmWrite: true` 未指定時のドライランを既定とします。

---

## モノレポ構成

```text
.
├── package.json                     # npm workspaces: ["packages/*"]
├── design-rules/
│   └── google-modern-design.md      # 静的ロゴ・アイコン設計規則
├── GOOGLIZE_INTEGRATION_GUIDE.md    # 統合実装仕様書
├── packages/
│   ├── core/                        # @googlize/core（Node / Browser 共通・依存ゼロ）
│   │   └── src/
│   │       ├── classifier.js        # Stage 1: static / dynamic / excluded 分類
│   │       ├── palette.js           # Stage 2: キーカラー抽出・2モードヒューシフト・SVG グラデーション
│   │       ├── tokens.js            # Stage 2: グレースケールの器（WCAG >= 4.5:1 保証）
│   │       ├── png.js               # Stage 4: 4x スーパーサンプリング + Lanczos ロスレス PNG 処理
│   │       ├── diff.js              # 決定論的 Unified Diff 生成
│   │       ├── planner.js           # Stage 3: 非破壊 TransformPlan 生成 + excluded 非混入アサーション
│   │       └── applier.js           # Stage 4–5: 安全適用・バックアップ復元・事後検証
│   ├── energy-ui/                   # @googlize/energy-ui（依存ゼロ Web Components）
│   │   └── src/google-energy-ui.js  # <energy-orb> / <energy-bar> / <energy-pulse>
│   ├── cli/                         # @googlize/cli（bin: googlize）
│   │   ├── bin/googlize.mjs
│   │   └── src/commands/            # googlize / scan / plan / diff / palette / apply / verify / revert / status / init
│   └── harness-plugin/              # @googlize/harness-plugin（ハーネス直結）
│       ├── plugin.manifest.json     # 公開ツール（googlize_command 含む）・JSON Schema・推奨ワークフロー宣言
│       └── src/
│           ├── index.js             # スキーマバリデータ・ライフサイクルフック・executeSlashCommand
│           └── tools.js             # googlize_scan / plan / apply / verify / command
├── plugins/
│   └── googlize/                    # Antigravity ネイティブプラグイン（/googlize スラッシュコマンド）
│       ├── plugin.json
│       ├── skills/googlize/SKILL.md
│       └── rules/AGENTS.md
└── tests/
    ├── fixtures/
    │   ├── hybrid-game-ai-app/      # Three.js + Perlin + GLSL + dist/ + ロゴ + AI プロンプト混在
    │   └── productivity-webapp/     # Web アプリ + googlize.config.json
    ├── core.test.mjs
    ├── cli.test.mjs
    ├── harness-plugin.test.mjs
    └── pipeline.test.mjs
```

---

## クイックスタート

Node.js 18+ 標準モジュールのみで動作します（外部 npm パッケージ依存なし）。
**CLI** と **Plugin（`/googlize` スラッシュコマンド / `@googlize/harness-plugin`）** はそれぞれ独立して導入できます。

```bash
# リポジトリの取得と動作確認（全自動テスト）
git clone https://github.com/AmaiHirugao/Googlize-Anything.git
cd Googlize-Anything
npm test
```

---

### 1. CLI クイックスタート（`@googlize/cli`）

#### 導入
```bash
# 方法 A（推奨）: グローバルに `googlize` コマンドを登録
npm install -g .
# ※ リポジトリをクローンせず GitHub から直接導入する場合:
# npm install -g github:AmaiHirugao/Googlize-Anything

# 方法 B（インストール不要）: リポジトリ内から直接実行
node packages/cli/bin/googlize.mjs --help
```

#### すぐ使う（ダイレクト Googlize）
```bash
# 指定のサイト（ディレクトリまたは単一 HTML ファイル）を安全バックアップ付きで Googlize 適用＆検証
googlize "./my-app"

# カラーパレットの shift color を任意の HEX カラーに変更して Googlize
googlize -p #FF4D8D "./my-app"

# 入力ウィンドウ等のヒューシフト準拠コンポーネントを Google 準拠の虹色ウェーブにして Googlize
googlize -p "./my-app"

# ファイルを書き換えずに差分のみプレビュー
googlize --dry-run "./my-app"
```

#### その他のサブコマンド
```bash
googlize scan    "./my-app" --json                # 解析・分類（static / dynamic / excluded）
googlize palette "./my-app" -p #FF4D8D            # 4層ヒューシフトトークン・WCAG コントラスト事前診断
googlize diff    "./my-app" -p                    # ファイルを変更せず Unified Diff のみ表示
googlize plan    "./my-app" --mode utility        # 非破壊の変換計画と Diff プレビュー
googlize apply   "./my-app" --write               # パッチ適用（既定は --dry-run、実書き込みは --write）
googlize verify  "./my-app" --strict              # 事後検証（除外変更 0 件・収束・構文・冪等性・reduced-motion）
googlize status  "./my-app"                       # 適用状態・管理ファイル・バックアップ確認
googlize revert  "./my-app" -y                    # バックアップまたは管理マーカーから完全復元
googlize init    "./my-app"                       # googlize.config.json テンプレート生成
```

プロジェクトルートに `googlize.config.json` を配置すると既定値を上書きできます（`googlize init` で自動生成可）：

```json
{
  "mode": "utility",
  "colorScheme": "dark",
  "keyColor": "#34A853",
  "shiftColor": "#FF4D8D",
  "rainbowWave": false,
  "excludeGlobs": ["legacy/**", "src/custom-canvas/**"]
}
```

---

### 2. Plugin クイックスタート（`/googlize` & `@googlize/harness-plugin`）

#### 2-A. Antigravity チャットプラグイン（`/googlize ~` スラッシュコマンド）

1. **CLI を利用可能にする**（任意のワークスペースから `/googlize` を呼ぶ場合は `npm install -g .` 推奨）。
2. **プラグインバンドル（`plugins/googlize/`）を配置する**：
   ```bash
   # 全プロジェクト共通で有効化（グローバル導入）
   mkdir -p ~/.gemini/config/plugins
   cp -R plugins/googlize ~/.gemini/config/plugins/googlize

   # または特定プロジェクトのみ有効化（チーム共有用）
   # mkdir -p /path/to/your-project/.agents/plugins
   # cp -R plugins/googlize /path/to/your-project/.agents/plugins/googlize
   ```
3. **Antigravity チャットから CLI と同一構文で呼び出す**（再起動不要・次のターンから即利用可能）：
   ```text
   /googlize "./my-app"
   /googlize -p #FF4D8D "./my-app"
   /googlize -p "./my-app"
   /googlize palette "./my-app"
   /googlize diff "./my-app"
   /googlize status "./my-app"
   /googlize verify "./my-app" --strict
   /googlize revert "./my-app" -y
   ```

#### 2-B. ハーネスプラグイン（`@googlize/harness-plugin` プログラマティック利用）

エージェントハーネスやカスタムツールから JSON Schema 検証付きで直接呼び出す場合：

```js
import { createHarnessPlugin, executeSlashCommand } from './packages/harness-plugin/src/index.js';

// スラッシュコマンド文字列をそのまま実行（CLI と 100% 同一）
const slashRes = await executeSlashCommand('/googlize -p "./my-app"');

// 個別構造化ツールとして段階実行する場合
const plugin = createHarnessPlugin();

const scan = await plugin.invokeTool('googlize_scan', { rootDir: './my-app' });
const plan = await plugin.invokeTool('googlize_plan', { rootDir: './my-app', mode: 'utility', rainbowWave: true });

// 仮想 FS / 承認フロー向けに Unified Diff のみ取得（または既定ドライラン）
const preview = await plugin.invokeTool('googlize_apply', {
  planId: plan.planId,
  emitDiffOnly: true,
});

// 承認後に書き込み実行
const applied = await plugin.invokeTool('googlize_apply', {
  planId: plan.planId,
  dryRun: false,
  confirmWrite: true,
});

// 事後検証
const verified = await plugin.invokeTool('googlize_verify', {
  rootDir: './my-app',
  planId: plan.planId,
});
```

---

## プロモーション・インタラクティブショーケース（`showcase/`）

誰もが知るオープンプロジェクト・パブリックドメイン系の 4 サイト（非公式レイアウト再構成デモ・独自幾何学アイコン・権利者非提携の免責表記付き）に対して、本物の `@googlize/core` パイプラインを適用した **Before / After 比較ショーケース** を同梱しています。

- **入口 HTML**: `showcase/index.html`（ローカル直開き／HTTP サーバー両対応）
- **収録 4 サイト**（いずれも実サイトの DOM・CSS 計測値＋本物の公式ロゴ／パブリックドメイン写真を用いた忠実クローン）:
  1. `showcase/sites/wikipedia/` — 日本語版 Wikipedia Vector 2022 3 カラム構成（ブルー `#3366CC`、公式パズル地球儀・日本語ワードマーク・Wikimedia ロゴ）
  2. `showcase/sites/hacker-news/` — Hacker News 24px オレンジ帯・2 行番号リスト構成（オレンジ `#FF6600`、公式 `y18.svg`）
  3. `showcase/sites/nasa/` — NASA 86px 黒ヘッダー＆実写宇宙ヒーロー構成（レッド `#F64137`、公式 Meatball SVG・ISS 船外活動＆観測実写写真 5 枚）
  4. `showcase/sites/nodejs/` — Node.js ダーク 2 カラム＆コードエディタ構成（グリーン `#417E38`、公式 Node.js ロゴ SVG・六角形グリッド `<canvas>` 除外保護）

```bash
# 本物の @googlize/core パイプラインでショーケースを再生成
npm run build:showcase
```

---

## ライセンス

MIT License（詳細は [LICENSE](./LICENSE) を参照）
