# Googlize Anything

既存の Web サイトやブラウザゲームの UI を、ワンコマンドで **Google AI 時代（2025–2026）のデザイン言語**へ洗練させるツールです。

ターミナルから使える **CLI（`googlize`）** と、Antigravity チャットからそのまま呼び出せる **Plugin（`/googlize`）** の 2 つを用意しています。

---

## 特徴

- **元のデザインと動作を壊さない**: 元サイトのブランドカラー・余白バランス・ステータス色を活かしつつ、`<canvas>`・WebGL・ゲームループ・シェーダー・ビルド済みファイルには一切触れません。
- **静かで控えめな動的 UI**: 待機中は落ち着いた無彩色ベースを保ち、検索・入力バーのフォーカス時や最優先ボタンの押下時だけ、必要な反応を返します。
- **差し色・虹色ウェーブに即切替**: `-p #HEX` で差し色（shift color）を好みの色に変更でき、`-p` で Google 準拠の 4 色虹色ウェーブへ切り替えられます。
- **いつでも安全に元に戻せる**: 適用時に自動バックアップを作成するため、`revert` コマンド 1 つで適用前の状態へ復元できます。

---

## クイックスタート

**動作環境**: Node.js 18 以上（外部パッケージ依存なし）

### 1. CLI クイックスタート

#### インストール
```bash
# GitHub から直接グローバル導入（推奨）
npm install -g github:AmaiHirugao/Googlize-Anything
```

クローンしたフォルダから導入する場合：
```bash
git clone https://github.com/AmaiHirugao/Googlize-Anything.git
cd Googlize-Anything
npm install -g .
```

> インストールせずに試したい場合は、`googlize` の代わりに `node packages/cli/bin/googlize.mjs` を実行できます。

#### 基本の使い方
ディレクトリでも単一の HTML ファイルでもそのまま指定できます。

```bash
# 指定のサイトを Googlize する（バックアップ作成＋自動チェック付き）
googlize "./my-site"

# 差し色（shift color）を任意の HEX カラーに変更して Googlize する
googlize -p #FF4D8D "./my-site"

# 入力バーなどのアニメーションを Google 準拠の虹色ウェーブにして Googlize する
googlize -p "./my-site"

# ファイルを書き換えずに変更内容だけ確認する
googlize --dry-run "./my-site"
```

#### 便利なコマンド一覧
```bash
googlize palette "./my-site"           # 自動抽出されるカラーパレットとコントラストを確認
googlize diff    "./my-site"           # 変更差分（Unified Diff）だけをプレビュー
googlize status  "./my-site"           # 適用状態・バックアップ有無を確認
googlize scan    "./my-site"           # 変換対象と保護対象（除外ファイル）を一覧表示
googlize revert  "./my-site" -y        # 適用前の状態へ完全復元
googlize init    "./my-site"           # 設定ファイル（googlize.config.json）を作成
googlize --help                        # 全コマンド・オプションを表示
```

#### よく使うオプション
| オプション | 説明 |
| :--- | :--- |
| `-p #HEX` | カラーパレットの `shift` カラーを任意の HEX に変更（例: `-p #FF4D8D`） |
| `-p` / `--rainbow` | 動的コンポーネントを Google 準拠の虹色ウェーブにする |
| `-k #HEX` | メインのブランドカラーを手動指定する |
| `--light` / `--dark` | ライト／ダーク基調を指定する |
| `-t "<テーマ>"` | 自由テーマ名で配色を生成する（例: `-t "sunset"`） |
| `-e "<glob>"` | 変更したくないファイル・フォルダを追加で除外する |
| `--dry-run` | ファイルを変更せずプレビューのみ実行する |

#### 設定ファイルで既定値を保存する（任意）
`googlize init "./my-site"` で生成される `googlize.config.json` に好みの設定を保存しておけます。

```json
{
  "mode": "utility",
  "colorScheme": "light",
  "keyColor": "#34A853",
  "shiftColor": "#FF4D8D",
  "rainbowWave": false,
  "excludeGlobs": ["legacy/**", "src/custom-canvas/**"]
}
```

---

### 2. Plugin クイックスタート（`/googlize`）

Antigravity のチャットから、CLI とまったく同じコマンドを `/googlize` で呼び出せます。

#### 導入手順
1. 先に CLI を導入しておきます（`npm install -g github:AmaiHirugao/Googlize-Anything`）。
2. リポジトリ内の `plugins/googlize/` フォルダを Antigravity のプラグインフォルダへコピーします：

```bash
git clone https://github.com/AmaiHirugao/Googlize-Anything.git
mkdir -p ~/.gemini/config/plugins
cp -R Googlize-Anything/plugins/googlize ~/.gemini/config/plugins/googlize
```

> 特定のプロジェクトだけで使いたい場合は、対象プロジェクトの `.agents/plugins/googlize` へコピーしてください。

#### チャットでの使い方
導入後（再起動不要）、チャット欄でそのまま実行できます：

```text
/googlize "./my-site"
/googlize -p #FF4D8D "./my-site"
/googlize -p "./my-site"
/googlize palette "./my-site"
/googlize diff "./my-site"
/googlize status "./my-site"
/googlize revert "./my-site" -y
```

---

## Before / After デモを見る

リポジトリ内の [`showcase/index.html`](./showcase/index.html) をブラウザで開くと、4 種類のサイトに対する Before / After 比較と実際のインタラクションを体験できます。

- **Wikipedia** — 3 カラム百科事典レイアウト
- **Hacker News** — 超高密度ニュースリスト
- **NASA** — ダークヘッダー＆宇宙実写ヒーロー
- **Node.js** — ダーク 2 カラム＆コードエディタ（背景 `<canvas>` 保護デモ）

---

## ライセンス

MIT License（詳細は [LICENSE](./LICENSE) を参照）
