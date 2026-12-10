# Googlize UI 統合実装指示書（Antigravity エージェント向け）

本ドキュメントは、Google AI 時代（2025–2026）のデザイン言語を既存の Web アプリケーションおよびブラウザゲームの UI 層へ安全に適用するための統合システムを、**① CLI ライブラリ** と **② ハーネス直結プラグイン** の 2 形態でパッケージング・実装するための仕様書兼作業指示書です。

---

## 1. ゴールと設計不変条件（Invariants）

### 統合する 3 つのコアモジュール
1. **分類・安全弁（`ui-element-classifier`）**: 対象プロジェクトのファイル構造・ソースコードを解析し、`static`（静的ブランド資産）、`dynamic`（有界な動的 UI）、`excluded`（除外対象）の 3 つへ分離する。
2. **静的デザイン規則（`google-modern-design`）**: `static` 対象のロゴ・アイコンに対し、元色をキーカラーに据えた単色基調＋隣接色相ヒューシフト（約 65–75% をアンカー色で維持）を適用し、ロスレス PNG / SVG として出力する。
3. **動的エネルギー UI（`google-energy-ui`）**: `dynamic` 対象に対し、依存ゼロの Web Components（`<energy-orb>` / `<energy-bar>` / `<energy-pulse>`）を適用し、`idle → listening → thinking → responding（収束）` の会話リズムを実装する。

### 絶対に破ってはならない安全ルール（常時発動バグの防止）
- **`excluded` 要素への変更禁止**: ゲームループ（`requestAnimationFrame`、`THREE`/`Phaser`/`PIXI`/WebGL/Canvas 連続描画）、プロシージャル生成（Perlin/Simplex ノイズ、フラクタル、地形・ダンジョン生成、パーティクル系）、GLSL シェーダー、Lottie/GSAP/SMIL 連続アニメ、自動生成成果物（`dist/`、`node_modules/`、`@generated`、`*.min.js`）には **いかなる変換・ラップも適用しない**。
- **有界ライフサイクルの強制（Content is King）**: 動的エネルギーは必ず開始トリガー（フォーカス・入力・送信・処理開始）と終了トリガー（応答完了・エラー・キャンセル）を持ち、完了後は静かに後退（recede）してコンテンツを主役にする。
- **カラーパレットの 2 モード原則**:
  - **リファレンス準拠モード（デフォルト）**: 元ロゴ／ブランドカラーが存在する場合、その色をキーカラーに固定し、白を混ぜるチョーク調の明度変化を避けて隣接色相へヒューシフトさせる（青→ペリウィンクル、赤→コーラルマゼンタ、黄→ブラッシュピンク、緑→ミントシアン）。重なり面では暗く濁らせず「1 + 1 = 3」の加算発光を用いる。
  - **自由テーマモード**: ユーザーが明示的にテーマやムードを指定した場合のみ、元色に縛られず自由に配色を組み立てる。

---

## 2. 推奨モノレポ構成

単一のロジックを CLI とハーネスプラグインの両方から共有できるよう、コア層とアダプタ層を明確に分離して構築してください。

```text
googlize-kit/
├── package.json                     # workspaces: ["packages/*"]
├── packages/
│   ├── core/                        # 純粋ロジック（Node / Browser 共通・依存ゼロ）
│   │   ├── src/
│   │   │   ├── classifier.js        # ui-element-classifier（static / dynamic / excluded）
│   │   │   ├── palette.js           # キーカラー抽出・ヒューシフト4層トークン生成
│   │   │   ├── tokens.js            # ミュートなグレースケールの器（Surface / Radius / Contrast）
│   │   │   ├── planner.js           # 分類結果から非破壊の変換計画（TransformPlan JSON）を生成
│   │   │   └── applier.js           # AST/文字列パッチ生成（Unified Diff 出力・ドライラン対応）
│   │   └── package.json
│   ├── energy-ui/                   # ブラウザ配布用 Web Components（<energy-orb/bar/pulse>）
│   │   ├── src/google-energy-ui.js
│   │   └── package.json
│   ├── cli/                         # パッケージング①：CLI ライブラリ（googlize）
│   │   ├── bin/googlize.mjs
│   │   ├── src/commands/            # scan / plan / apply / verify / revert
│   │   └── package.json
│   └── harness-plugin/              # パッケージング②：ハーネス直結プラグイン
│       ├── src/index.js             # ツール定義・ライフサイクルフック・スキーマ公開
│       ├── src/tools.js             # googlize_scan / plan / apply / verify ハンドラ
│       ├── plugin.manifest.json     # ハーネス登録用マニフェスト
│       └── package.json
└── tests/
    ├── fixtures/
    │   ├── hybrid-game-ai-app/      # Three.js ゲームループ + AI 検索バー混在フィクスチャ
    │   └── productivity-webapp/     # 一般的な Web アプリフィクスチャ
    └── pipeline.test.mjs            # 除外保証・冪等性・収束状態の自動テスト
```

---

## 3. 統合パイプライン仕様（Core 層）

すべての変換は以下の 5 ステージを順に通過する設計にしてください。

1. **Stage 1: Scan & Classify（解析・分類）**
   - 対象ディレクトリを走査し、`analyzeProject(files)` で `static[]`・`dynamic[]`・`excluded[]` を生成する。
   - HTML / JSX / TSX 内の埋め込み `<canvas>`、SMIL 付き `<svg>`、プロンプト `<form>` をファイル単位だけでなく要素単位で抽出する。
2. **Stage 2: Palette & Surface Token Resolution（配色・器の確定）**
   - リファレンス準拠モードでは、`static` 資産（SVG の `fill` や CSS 変数 `--brand-color` 等）から支配色（キーカラー）を自動抽出し、`primary / shift / glow / spark` の 4 層トークンを生成する。
   - 併せて、エネルギー表現が映えるミュートなグレースケールの器（背景・カード面・角丸・4.5:1 以上の文字コントラスト）を CSS カスタムプロパティ（`:root`）として生成する。
3. **Stage 3: Plan（変換計画の生成）**
   - ファイルを直接書き換える前に、どのファイルのどの箇所に何を適用するかを記述した `TransformPlan` JSON を生成する。
   - `excluded` に分類されたファイル・要素が 1 件でも計画に混入していないことをアサーションで保証する。
4. **Stage 4: Apply（安全なパッチ適用）**
   - **静的要素**: SVG/PNG アイコンにヒューシフトグラデーションを適用（4 倍スーパーサンプリング→Lanczos 縮小・ロスレス PNG 保存）し、差し替えパッチを生成する。
   - **動的 UI 要素**: `dynamic` 対象に `google-energy-ui` のインポートとコンポーネントラップ（プロンプト欄→`<energy-bar>`、待機インジケータ→`<energy-pulse>`、音声/対話プレゼンス→`<energy-orb>`）を適用し、管理マーカー属性 `data-googlize-managed="true"` を付与して冪等性（2 回実行しても二重ラップされないこと）を担保する。
   - 必ず `prefers-reduced-motion: reduce` を尊重する。
5. **Stage 5: Verify（事後検証）**
   - 適用後の差分に対し、以下を自動検証する：
     - `excluded` リストのファイル変更数が `0` であること。
     - 適用したすべての `<energy-*>` 要素に終了／収束状態（`responding` または `idle` 復帰）が紐づいていること。
     - 生成された JS / HTML / CSS に構文エラーがないこと。

---

## 4. パッケージング仕様 A：CLI ライブラリ（`@googlize/cli`）

開発者がローカル環境や CI から単体実行できる npm パッケージとして構成してください。

### `package.json` 要件
- `"type": "module"`、`bin: { "googlize": "./bin/googlize.mjs" }`、`exports` でプログラマティック API も同時公開する。
- Node.js 18+ 標準モジュールのみで動作する軽量設計を基本とし、ネイティブ依存は任意オプショナルにする。

### サブコマンド体系
| コマンド | 役割 | 主なオプション |
| :--- | :--- | :--- |
| `googlize scan [dir]` | 静的・動的・除外要素を解析して一覧表示 | `--json`, `--out <file>` |
| `googlize plan [dir]` | 変換計画と Unified Diff プレビューを出力（非破壊） | `--mode utility\|dialogue`, `--key-color <#HEX>`, `--theme <text>` |
| `googlize apply [dir]` | 計画に基づきパッチを適用 | `--dry-run`（既定）, `--write`, `--backup-dir` |
| `googlize verify [dir]` | 除外要素への非干渉・構文・冪等性を検証 | `--strict`（違反時に終了コード `1`） |
| `googlize revert [dir]` | 管理マーカー／バックアップから適用前の状態へ復元 | `--yes` |

### 設定ファイル（`googlize.config.json`）
プロジェクトルートに配置可能とし、カスタム除外パターン（`excludeGlobs`）、既定モード（`mode`: `"utility"` または `"dialogue"`）、固定キーカラー（`keyColor`）を上書きできるようにしてください。

---

## 5. パッケージング仕様 B：ハーネス直結プラグイン（`@googlize/harness-plugin`）

Antigravity などのエージェントハーネス上で、シェル出力のパースを介さず **構造化ツールとして直接呼び出せるプラグイン** として実装してください。

### 公開するツールインターフェース（JSON Schema 準拠）
1. **`googlize_scan`**:
   - **Input**: `{ rootDir: string, includeEmbedded?: boolean, extraExcludeGlobs?: string[] }`
   - **Output**: `{ summary, static, dynamic, excluded }`（構造化 JSON）
2. **`googlize_plan`**:
   - **Input**: `{ rootDir: string, mode?: "utility" | "dialogue", keyColor?: string, theme?: string, targetIds?: string[] }`
   - **Output**: `{ planId, paletteTokens, operations[], unifiedDiff, excludedUntouched: true }`
3. **`googlize_apply`**:
   - **Input**: `{ planId: string, dryRun?: boolean, confirmWrite?: boolean }`
   - **Output**: `{ appliedFiles[], skippedExcluded[], backupRef, status }`
   - **安全制約**: `confirmWrite: true` が明示されない限り既定でドライラン（差分返却のみ）とし、ハーネス側の承認フローと自然に統合できるようにする。
4. **`googlize_verify`**:
   - **Input**: `{ rootDir: string, planId?: string }`
   - **Output**: `{ passed: boolean, checks: { zeroExcludedModified, syntaxValid, idempotent, reducedMotionSupported } }`

### ハーネス連携要件
- **`plugin.manifest.json`**: プラグイン名、バージョン、公開ツール一覧、推奨スキル指示（いつどの順で `scan → plan → apply → verify` を呼ぶか）を宣言する。
- **仮想 FS / パッチ出力対応**: ハーネスが直接ファイル書き込みを仲介する場合に備え、`apply` だけでなく「Unified Diff のみ返すモード（`emitDiffOnly: true`）」を備える。
- **ステートレス＋決定論的実行**: 同一のプロジェクト状態と入力に対して常に同一の `TransformPlan` を返し、リトライ時に重複変更が起きないようにする。

---

## 6. Antigravity エージェントへの実装ステップ & 受け入れ基準（DoD）

以下の順序で実装とテストを進めてください。

1. **Step 1**: `googlize-kit` モノレポ骨格と `packages/core`（`classifier.js` / `palette.js` / `tokens.js`）を構築し、単体テストを通す。
2. **Step 2**: `packages/energy-ui` を配置し、`<energy-orb>`・`<energy-bar>`・`<energy-pulse>` が外部依存ゼロで ES Module として読み込めることを確認する。
3. **Step 3**: `packages/core/src/planner.js` と `applier.js` を実装し、ドライラン差分生成・`data-googlize-managed` による冪等性・`revert` 機能を完成させる。
4. **Step 4**: `packages/cli` を実装し、`googlize scan / plan / apply --dry-run / apply --write / verify / revert` がローカルフィクスチャ上で完走することを確認する。
5. **Step 5**: `packages/harness-plugin` と `plugin.manifest.json` を実装し、ツール呼び出し契約（JSON Schema バリデーション・ドライラン既定・Diff 出力）をテストする。

### 受け入れ基準（Definition of Done）
- [ ] **必須ネガティブテスト通過**: `tests/fixtures/hybrid-game-ai-app/`（Three.js ゲームループ・Perlin ノイズ地形生成・GLSL シェーダー・`dist/bundle.min.js` と、ブランドロゴ・AI プロンプトバーが混在）に対し `scan → plan → apply → verify` を実行したとき、**ゲーム関連・自動生成ファイルへの変更が 0 件** であり、ブランドロゴと AI プロンプトバーのみが変換されること。
- [ ] **冪等性テスト通過**: `apply --write` を連続 2 回実行しても、2 回目の差分が 0 行であること。
- [ ] **両パッケージ独立動作**: `@googlize/cli` は単体 CLI として、`@googlize/harness-plugin` はハーネス経由のツール呼び出しとして、それぞれ同じ `packages/core` を使い同一の判定・出力を返すこと。
