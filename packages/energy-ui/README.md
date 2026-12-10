# Google Energy UI (`google-energy-ui.js`)

Google Design「Designing Google for the AI Era — Designing for Intelligence」の設計原則に基づく、依存ライブラリゼロの独立 ES モジュール（Web Components）です。

## 含まれるコンポーネント

1. **`<energy-orb>`** — モデル主導（Gemini 型）の対話プレゼンス。Canvas 上で半透明の発光レイヤーを `lighter` 合成（「1 + 1 = 3」の色彩交差）し、待機・聴取・思考・応答の会話リズムを表現します。
2. **`<energy-bar>`** — ユーティリティ優先（Search / Workspace 型）の適応コンテナ。待機時はコンテンツの邪魔をせず控えめに留まり、入力・推論時だけ発光し、応答完了とともに静かに収束します。
3. **`<energy-pulse>`** — 2 枚の半透明ジオメトリが交差して第 3 の色相を発光させるインライン待機インジケータ。

## 使い方

```html
<script type="module" src="./google-energy-ui.js"></script>

<energy-orb state="thinking" mode="dialogue" palette="blue" size="160"></energy-orb>

<energy-bar state="listening" mode="utility" key-color="#34a853">
  <input type="text" placeholder="質問を入力..." />
</energy-bar>

<energy-pulse state="thinking" palette="red" size="28"></energy-pulse>
```

## 属性・API

- `state`: `"idle"` | `"listening"` | `"thinking"` | `"responding"`
- `mode`: `"dialogue"` | `"utility"`
- `palette`: `"blue"` | `"red"` | `"yellow"` | `"green"` | `"platform"`
- `key-color`: 任意の HEX（例 `#34a853`）を指定すると、ヒューシフトした発光コンパニオン色と交差色を自動生成します。
- `audio-level`（`<energy-orb>` のみ）: `0` 〜 `1` の音声レベルで聴取時の集束・共鳴をリアルタイム制御できます。
- `prefers-reduced-motion: reduce` に自動対応しています。
