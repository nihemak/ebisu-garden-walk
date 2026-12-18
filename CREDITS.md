# CREDITS — クレジットと出典

本作「恵比寿ガーデンプレイス クリスマスウォーク」は、公開情報をもとに構成した**オリジナルの 3D 散策体験（フィクション）**です。施設・鉄道事業者・店舗・ブランドとは関係ありません。公式の再現物・測量図・学術的な復元図だと主張するものではありません。

## 参考資料（参照のみ・素材は不使用）

### 公式・公的・地図

- **恵比寿ガーデンプレイス公式サイト**（サッポロ不動産開発株式会社）
  - アクセス、施設案内、バリアフリールート、エリアマップ、2026年「イルミネーション＆クリスマスマルシェ」「Baccarat ETERNAL LIGHTS」の各ページ
  - テキスト情報・公式アクセスマップ・アクセス案内写真を**閲覧のみ**し、順路・階層・相対配置・イベント期間・寸法の事実確認に使用。画像・文章の転載はしていません
- **Wikipedia 日本語版**「恵比寿駅」「恵比寿ガーデンプレイス」
  - 出典: https://ja.wikipedia.org/wiki/恵比寿駅 、 https://ja.wikipedia.org/wiki/恵比寿ガーデンプレイス
  - ライセンス: CC BY-SA 4.0（要約・参照のみ。本文の転載はしていません）
- **OpenStreetMap contributors**
  - 出典: https://www.openstreetmap.org/
  - ライセンス: Open Data Commons Open Database License (ODbL)
  - 出口ノード・スカイウォークの歩道形状・建物外形・道路線形を参照し、ローカル座標の換算に使用。地図データの再配布はしていません
- **国土地理院・その他の公的地図** — 必要に応じた確認対象（本リポジトリへの地図データの取り込みなし）

### 参考動画（reference only・映像・音声・サムネイルは不使用）

以下は概要欄・チャプター・公開日・見どころ一覧の手掛かり（補助）としてのみ参照しました。本編は視聴しておらず、映像・音声・サムネイルは作品にもリポジトリにも取り込んでいません。

| ID | タイトル | 投稿者 | 公開日 |
|---|---|---|---|
| PEQXwUvCBIY | 4K【恵比寿駅④歩く歩道～恵比寿スカイウォーク～アトレ駅まで】【2024山手線1周シリーズJY21】【恵比寿ガーデンプレイスから】【アトレ恵比寿】#山手線 | kou channel 4K Walk & Drive in Tokyo | 2024-08-31 |
| AIUZO46xCD8 | 恵比寿ガーデンプレイス 散歩【4K60p】 | 4K SANPO Japan | 2025-10-05 |
| H1eK-iEpr0A | 【東京散歩vlog】恵比寿ガーデンプレイスのイルミネーションとクリスマス散歩 ｜YEBISU BREWERY TOKYO \| 4K（2026年） | 紅狐の東京散歩 | 2026-12-13 |
| N3Cx3AlWIMM | 【4K】恵比寿ガーデンプレイスイルミネーション2026 最新今年も美しすぎた…！Tokyo Yebisu Garden Place Illumination Christmas Market | kibikibi | 2026-11-14 |

### 公開静止画（参照のみ・画像は不使用）

Wikimedia Commons の以下のファイルを構図・光・素材感の参考として**閲覧のみ**しました。各ファイルのライセンス（CC BY / CC BY-SA 等）は Commons のファイルページに従います。画像ファイルは作品にもリポジトリにも含めていません。

- `Lustre Baccarat, Yebisu Garden Place.jpg` / `Lustre Baccarat, Yebisu Garden Place -64199.jpeg`
- `Christmas illuminations in Yebisu Garden Place.jpg` / `Christmas illuminations in Yebisu Garden Place 2.jpg` / `Christmas illuminations in Yebisu Garden Place 3.jpg`
- `Yebisu Garden Place.jpg` / `Yebisu Garden Place Tower.jpg` / `Yebisu Garden Place Tower 2012.jpg`
- `Ebisu SouthBridge 03.jpg` / `Ebisu-Tokyo---2024-08-28 044.jpg` / `Around Yebisu Garden Place.jpg` ほか

## 素材・音

- **3D モデル・テクスチャ・看板・店名**: すべて TypeScript（three.js）のコードによる手続き生成・CanvasTexture です。Blender 等の既成モデルや参考画像は取り込んでいません。店名・看板の名称（AOI BOOKS、KISSA LUMI、PAN & CO.、FLOWER ATELIER、SWEETS MIMOSA、TEA ROOM KASA、RECORD & COFFEE、BAKERY HINATA、STUDIO SORA、CAVE DE VIN、LITTLE TOY BOX、MIMOSA FLORIST など）はすべて創作です。実在の店舗ロゴ・広告・商品名・ブランド名は使用していません
- **音**: すべて Web Audio API によるオリジナル合成です（環境音6レイヤー、足音、動く歩道のモーター音・ベルトの継ぎ目、時計塔の鐘、BGM、チャイム）。実在の駅アナウンス・発車メロディ・店内BGM・動画音声は録音も模倣もしていません。アナウンス風音声はブラウザの Web Speech API（SpeechSynthesis）による創作の一般的な文言で、利用不可の環境ではテロップ＋チャイムにフォールバックします
- **フォント**: システムフォント（Hiragino / Yu Gothic / Noto Sans JP / system-ui 等）のみ。外部フォントは読み込みません
- **画像・動画・音声ファイル**: リポジトリに含まれるアセットファイルはありません（実行時にすべてコード生成）

## ライブラリ・ツール

- [three.js](https://threejs.org/) — MIT License
- [Vite](https://vite.dev/) — MIT License
- [TypeScript](https://www.typescriptlang.org/) — Apache License 2.0
- [Vitest](https://vitest.dev/) — MIT License
- [Playwright](https://playwright.dev/) — Apache License 2.0
- [Node.js](https://nodejs.org/) — MIT License
- その他の開発依存パッケージは `package-lock.json` を参照

## スキル（任意の道具・リポジトリには含めない）

開発時は `.opencode/skills/` に導入した第三者スキル（three.js ゲーム開発・グラフィック・音・QA 等、MIT / Apache-2.0）を任意の参考として利用できるようにしましたが、スキル本体はリポジトリにコミットしていません。入手元・固定コミット・ライセンス・再インストール手順は `docs/SKILLS.md` と `scripts/install-skills.sh` を参照してください。本作のコード・素材に第三者のスキルパックのコードは含まれていません。

## 制作

- 本作は OpenCode の実装エージェントによる自律制作プロジェクトです（公開リポジトリ向けに個人を特定できる情報は記載していません）
- 参考資料の利用規約・著作権を守り、参考動画・写真・ロゴ・実在音声は調査と照合のみに使用しています
