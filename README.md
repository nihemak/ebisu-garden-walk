# 恵比寿ガーデンプレイス クリスマスウォーク

> **公開デモ**: <https://nihemak.github.io/ebisu-garden-walk/> — ブラウザ（WebGL2）でそのまま遊べます。`main` に push すると GitHub Actions が自動で再ビルド・再デプロイします。

冬の夕方〜夜の**恵比寿ガーデンプレイス**を一人称視点で自由に歩く 3D 散策体験です。シャンパンゴールドのイルミネーション、クリスマスツリー、時計塔、ガラス大屋根、サッポロ広場、シャトー広場、粉雪の夜を、ブラウザだけで楽しめます。公開情報をもとにしたオリジナル作品で、実行時に外部 URL は読みません。

## 見どころ

- **時計広場のクリスマスツリーと時計塔** — 赤い花鉢に立つツリー、時計塔、マルシェ小屋、アーチ屋根のキャノピー
- **坂道のプロムナードとガラス大屋根** — 幅 12m・全長約 46.4m の赤絨毯の坂道、金色のプラタナス並木、沿道の店先
- **センター広場 B1 とシャンデリア** — ガラス大屋根の下に広がる吹き抜け、多段クリスタルのシャンデリア、店先アーケード
- **サッポロ広場とブリュワリー** — 芝生と噴水、赤レンガのファサード、`HOT WINE` ワゴン
- **センタープラザとシャトー広場** — ローズピンクのアーチ、窓枠と鎧戸のあるシャトー、屋台、赤絨毯
- **北入口ゲートとプラタナス通り** — 石の門柱と `GARDEN PLACE` サイン、金色の並木、ガーデンホール、粉雪の夜
- **ミニマップと全体マップ** — 常時表示のミニマップに現在地の矢印、タップ／`Tab` で全体マップを表示

## 更新のあゆみ

| 版 | 内容 | 詳細 |
|---|---|---|
| **R8.2** | BGM をパブリックドメインの定番クリスマス・キャロル 10 曲に置き換え、音をデフォルト OFF に。タイトルに音トグル、HUD に曲名表示 | [`docs/BGM_REFERENCE.md`](./docs/BGM_REFERENCE.md) |
| R8.1 | スマホのタッチ操作（左スティック・ドラッグ）、iPhone の音声アンロック、ミニマップ／全体マップ | [`docs/MOBILE_MAP.md`](./docs/MOBILE_MAP.md) |
| **R8** | 屋外の映え位置（北入口・センタープラザ・サッポロ広場・シャトー・ガーデンホール）と粉雪・点光源 22 灯。ロビーは R9 に保留 | [`docs/R8_REFERENCE.md`](./docs/R8_REFERENCE.md) |
| R7 | 坂道を幅 12m・全長約 46.4m に拡張、赤い花鉢、ケースの 45° 回転、坂道下側からのスタート | [`docs/R7_REFERENCE.md`](./docs/R7_REFERENCE.md) |
| R6 | ツリー〜坂道〜大屋根を一直線の軸に再構築、赤絨毯のプロムナード、B1 を追加 | [`docs/R6_REFERENCE.md`](./docs/R6_REFERENCE.md) |
| R5 | 時計広場→坂道→B1 の破綻修正、葉カード化、小物・雪・光の質感 | [`docs/R5_GAP_ANALYSIS.md`](./docs/R5_GAP_ANALYSIS.md) |
| R4 | Blender アセット、選択的ブルーム、植物と光の磨き込み | [`docs/R4_REFERENCE.md`](./docs/R4_REFERENCE.md) |
| R3 | ガーデンプレイス集中改修、駅・アトレ・スカイウォーク区間を休止（旧実装はタグ `r2`） | [`docs/FINAL_REPORT.md`](./docs/FINAL_REPORT.md) |
| M0〜M4 / R1〜R2 | 地図・順路・基本実装、参考動画との照合 | [`docs/FINAL_REPORT.md`](./docs/FINAL_REPORT.md) |

## 遊び方

公開 URL を開き「散策をはじめる」をクリックします（マウス視点には Pointer Lock を使います）。**音は既定でオフ**です。タイトル画面の「音: OFF」、`M` キー、設定、またはタッチ端末の右上「音 OFF」ボタンでオンにできます。順路は強制せず自由に散策でき、モデルルートと所要時間の目安は [`docs/ROUTE.md`](./docs/ROUTE.md) にあります。

スマホ・タブレット（iPhone / iPad / Android）では **左スティックで歩き、画面ドラッグで見回し**、右上のボタンで地図・写真・音・一時停止を操作します。音が出ないときは端末のサイレントスイッチと音量を確認し、HUD に「音声をオンにする」が出ていればタップしてください。操作の詳細は [`docs/MOBILE_MAP.md`](./docs/MOBILE_MAP.md) にまとめています。

### 操作

| キー | 動作 |
|---|---|
| `W` `A` `S` `D` / `↑` `←` `↓` `→` | 歩く（前後左右） |
| マウス（Pointer Lock） / ドラッグ | 視点を動かす |
| `Q` / `E` | 左 / 右を向く |
| `R` / `F` | 上 / 下を見る |
| `Shift` | 少し速く歩く（2.35m/s、通常 1.45m/s） |
| `Space` | 押している間その場で立ち止まる |
| `P` | 写真モード（HUD を隠す）。写真モード中は `1`〜`9` `0` `-` でヒーロービューへ移動 |
| `M` | 音の ON／OFF 切替（ミュート） |
| `Esc` | 一時停止メニュー |
| `Tab` | マップを開く・閉じる（散策中） |
| 左スティック（スマホ） | 歩く（倒した量で速さが変わる） |
| 画面ドラッグ（スマホ） | 見回す |
| 右上のボタン（スマホ） | 地図・写真・音・停止 |

- 設定（タイトル／一時停止メニュー）: FOV（55〜95°）、マウス感度、全体音量（既定 50%）、BGM、環境音、効果音、画質（高/中/低）、時間帯（夜/夕方）、ミュート（既定 ON＝音 OFF）。設定は `localStorage` に保存されます（旧 v1 設定は FOV・画質などを引き継ぎつつ音 OFF に移行）。
- 時間帯は夜が既定で、夕方プリセットもあります。連続歩行の目安は約 10〜13 分、立ち止まりや写真モード込みで 20〜30 分です。
- 常時表示のミニマップは左上にあり、タップ／クリックで全体マップを開きます（デスクトップは `Tab` でも開閉可）。全体マップは開いている間だけ散策を止め、現在地のエリア名・Zone・向きを表示します。
- **BGM はパブリックドメインの定番クリスマス・キャロル 10 曲**（もろびとこぞりて／ジングル・ベル／もみの木／神の御子は今宵しも／Carol of the Bells／きよしこの夜／The First Noel／Hark! The Herald Angels Sing／We Wish You a Merry Christmas／オー・ホーリー・ナイト）を順番に巡回します。約 4 分で一巡し、いる場所に応じてベル／チェレスタ／弦／オルゴール風などの編成が切り替わります。音がオンのときは HUD 右下に「♪ 曲名」を表示します（アナウンス音声・テロップはありません）。

## 起動と検証

前提: Linux（aarch64 含む）/ Node.js 22 / npm。実行時に外部 URL・外部画像・外部音声・外部フォントは読みません（完全オフライン）。

```bash
npm install
npm run dev       # 開発サーバー（http://127.0.0.1:5173）
npm run build     # 型チェック + 本番ビルド（dist/）
npm run preview   # ビルド済みをローカルで確認
npm run verify    # 型チェック・単体テスト・ビルド・スモーク・踏破・予算計測を一括実行
```

`npm run verify` は `typecheck` → `test`（vitest 23 件）→ `build` → `smoke`（デスクトップ 60 項目）→ `smoke:mobile`（タッチ端末エミュレーション 28 項目）→ `traverse`（全ゾーン A〜G・81 ウェイポイント）→ `budget`（26 視点 × 高/中/低）を順に実行します。R8.2 の最終検証は **約 5 分 37 秒・すべて成功**（vitest 23/23、デスクトップ 60/60、モバイル 28/28、踏破 81/81、高 456 コール／低 229 コール、三角形 最大 726,541、テクスチャ概算 30.41MB、dist 1.53MB、点光源 22）。証跡は `artifacts/`（gitignore 対象）に出力されます。詳細と既知の限界は [`docs/FINAL_REPORT.md`](./docs/FINAL_REPORT.md) 第 19 節（R8.1 は第 18 節、R8 は第 17 節）を参照してください。

> ヘッドレス検証は SwiftShader のため実機 GPU と見え方が異なる場合があります。フレームレートや音量バランス、iPhone 実機での音声アンロックの最終確認は実機で行ってください。

## 公開（GitHub Pages）

- **公開 URL**: <https://nihemak.github.io/ebisu-garden-walk/>
- **仕組み**: `.github/workflows/deploy.yml` が `main` への push と手動実行で Node 22 の `npm ci` → `typecheck` → `test` → `build` を実行し、`dist/` を GitHub Pages にデプロイします（`dist/` はコミットしません）。
- **初回設定（済み）**: Settings → Pages → Source を「GitHub Actions」に設定します（`GITHUB_TOKEN` では Pages サイトを自動作成できないため手動）。
- 手順・確認チェックリスト・トラブルシューティングは [`docs/DEPLOY.md`](./docs/DEPLOY.md) にまとめています。

## 実装している範囲

ゾーン A〜G を自由に歩けます。詳しい内訳は [`docs/MAP.md`](./docs/MAP.md) と [`docs/R8_REFERENCE.md`](./docs/R8_REFERENCE.md) を参照してください。

| Zone | 主なエリア |
|---|---|
| A | 北入口ゲート・JR 線路沿いプロムナード・エントランスパビリオンと時計塔 |
| B | 時計広場（クリスマスツリー、マルシェ、アーチ屋根キャノピー） |
| C | サッポロ広場・サッポロ本社／ブリュワリー（芝生と噴水、赤レンガのファサード） |
| D | 坂道のプロムナード（赤絨毯、金色の並木、石積みの擁壁、屋根付き入口） |
| E | センター広場 B1（ガラス大屋根、シャンデリア、店先アーケード） |
| F | プラタナス通り・シャトー広場・ガーデンホール・写真美術館・BRICK END・センタープラザ |
| G | タワー1階ロビー（現状は R7 のまま。R9 で再建予定） |

## 技術メモ

- **描画**: three.js（WebGL2）、夜の空シェーダー、星・月、点光源最大 22、ACES トーンマッピング（露出 1.27）、薄い霧。高・中画質は選択的ブルーム、低画質はブルームオフ。
- **マップ**: `src/ui/map.ts` が `layout.ts` の座標定数から Canvas 2D で描くオフラインのベクター地図（外部地図タイル・画像は不使用）。ミニマップと全体マップで共通の投影を使います。
- **スマホ操作・音声**: タッチ端末では左スティック（Touch Events）と画面ドラッグで操作し、`AudioContext` は最初のユーザー操作で無音バッファを再生してアンロックします（iOS Safari 向け）。`navigator.audioSession` が使える場合は `playback` を設定します。
- **夜の空気感**: 粉雪パーティクル 1,400 粒（屋内の B1・ロビーでは非表示）。
- **音**: Web Audio API による自前のシンセサイザー演奏。環境音 4 レイヤー（屋外・人の気配・噴水・屋内）、足音、時計塔の鐘。BGM はパブリックドメインの定番キャロル 10 曲を `src/audio/carols.ts` に定義し、和音・伴奏・音色・テンポはすべて自前の編曲で再生します（既存の録音・既存の編曲・歌詞・実在曲は不使用）。ゾーンで編成が変わり（`festive` / `promenade` / `gallery` / `musicbox` / `lobby`）、音は既定でオフ。ミュート中は BGM の予約を止めて負荷を抑えます。
- **アセット**: 手続き生成のオリジナル GLB 7 種（合計約 0.62MB）と CanvasTexture・手続きジオメトリ。既成モデル・参考画像・実在のロゴ／店舗名／音声は使っていません。
- **予算**: 高 ≤550／低 ≤300 コール、三角形 ≤900,000、テクスチャ ≤128MB、dist ≤100MB（R8 実測は上記）。

## ディレクトリ構成

```text
.
├── index.html / src/main.ts        # UI と起動・ループ
├── src/player/controller.ts        # 一人称コントローラ（Pointer Lock・当たり判定）
├── src/audio/audio.ts              # Web Audio による音（環境音・足音・鐘・BGM スケジューラ）
├── src/audio/carols.ts             # パブリックドメインの定番キャロル 10 曲のメロディ・コード定義
├── src/world/                      # 地形・建物・ライト・テクスチャ・モデル
├── src/ui/map.ts                   # ミニマップ・全体マップのベクター描画
├── src/assets/models/              # オリジナル GLB 7 種
├── scripts/                        # smoke / smoke:mobile / traverse / budget / Blender 生成
├── tests/layout.test.ts            # 床高・順路・ゾーン・ヒーロービューの単体テスト
├── .github/workflows/deploy.yml    # GitHub Pages への自動デプロイ
├── docs/                           # 調査・地図・順路・評価・進捗・デプロイ
└── package.json / vite.config.ts / .node-version
```

## ドキュメント

### まず読む

- [`SPEC.md`](./SPEC.md) — 契約（SSOT）
- [`docs/FINAL_REPORT.md`](./docs/FINAL_REPORT.md) — 最終結果・検証・既知の限界
- [`docs/MAP.md`](./docs/MAP.md) — 平面・座標・寸法
- [`docs/ROUTE.md`](./docs/ROUTE.md) — 順路と所要時間
- [`docs/VIEWPOINTS.md`](./docs/VIEWPOINTS.md) — ヒーローショットと所見
- [`docs/DEPLOY.md`](./docs/DEPLOY.md) — 公開・更新・確認手順
- [`docs/MOBILE_MAP.md`](./docs/MOBILE_MAP.md) — スマホ操作・iPhone の音声対策・ミニマップ／全体マップ
- [`docs/BGM_REFERENCE.md`](./docs/BGM_REFERENCE.md) — BGM の定番キャロル化・パブリックドメイン調査・音のデフォルト OFF

### 調査・実装メモ・その他

- [`docs/RESEARCH.md`](./docs/RESEARCH.md) — 参考資料・出典・推定・創作の区別
- [`docs/PROGRESS.md`](./docs/PROGRESS.md) — 進捗・判断・検証記録
- [`docs/RUBRIC.md`](./docs/RUBRIC.md) — 評価基準と自己採点
- [`docs/VIDEO_DIFF_R1.md`](./docs/VIDEO_DIFF_R1.md) — R2 参考動画との差分台帳（駅・スカイウォークは R3 で休止）
- [`docs/R4_REFERENCE.md`](./docs/R4_REFERENCE.md)〜[`docs/R8_REFERENCE.md`](./docs/R8_REFERENCE.md) — 各ラウンドの参考観察・実施結果（R5 は [`docs/R5_GAP_ANALYSIS.md`](./docs/R5_GAP_ANALYSIS.md)）
- [`docs/BUILD_PLAYBOOK.md`](./docs/BUILD_PLAYBOOK.md) — 実装手順書
- [`docs/SKILLS.md`](./docs/SKILLS.md) — スキルの入手元・ライセンス・再インストール
- [`AGENTS.md`](./AGENTS.md) — 実装担当 AI の入口
- [`CREDITS.md`](./CREDITS.md) — 参考資料・ライブラリ・素材のクレジット
- [`LICENSE`](./LICENSE) — MIT ライセンス

## 扱いのルール（公開リポジトリ向け）

- **個人を特定できる情報は書かない**: 氏名・住所・勤務先・学校・通学／通勤履歴・日付を含む個人的なエピソードは含めていません
- **参考資料は素材に流用しない**: 参考動画・写真・ロゴ・実在の店舗名／商品名／ブランド名・実在の音声は調査・照合のみで、作品やリポジトリには取り込んでいません
- **実行時に外部 URL を読まない**: 完全オフラインで動作します（外部リクエスト 0 を自動検証）
- **看板・店名・モデルはオリジナル**: 店舗ロゴや広告は使わず、GLB も含めてすべて手続き生成の創作です
- **事実・推定・創作の区別**: 不明な点は「推定」、独自の脚色は「創作」と明記しています。本作は公開情報をもとにしたオリジナルの追体験作品で、施設・鉄道会社とは関係ありません。参考資料の詳細とクレジットは [`CREDITS.md`](./CREDITS.md) にまとめています
