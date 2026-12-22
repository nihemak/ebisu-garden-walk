# docs/R8_20_REFERENCE.md — Batch 6（P2・LOD）: 背景の高層ビル、看板・街灯・植栽・柵・ベンチ・雪、低画質での省略（2026-12-23）

> **位置づけ**: Step 0 の差分整理の **Batch 6（P2: #10・#11・低画質での省略・LOD）** を 1 回にまとめて実装した記録です。屋根の範囲・形状、建物の外形・当たり判定、順路81ウェイポイント、ヒーロービュー11視点のカメラ、点光源22、完全オフラインは維持しています。参考画像は `/tmp/opencode/egp-refs/` に置いたまま観察・照合のみに使い、リポジトリや実行時には取り込んでいません。

## 1. 目的と方針

- Batch 6 の対象は、#10（背景のタワー・ウェスティン・テラス・遠景ビル）、#11（創作看板の質感・街灯・植栽・柵・ベンチ・雪の統一）、低画質での省略・LOD。
- 建物の形は変えず、**テクスチャ・マテリアル・色・雪の載り方**で参考の「素材と色の対比」「夜の窓明かりの層」へ寄せる。
- 低画質はコール上限300に対して余裕が少ない（R8.19 時点 269 コール）ため、新規追加は共有マテリアル・インスタンス・`lowHide` の活用で抑える。

## 2. 参考にした所見

- `docs/EXTERIOR_REFERENCE.md` 4.9・4.10 と `/tmp/opencode/egp-refs/commons/` のウェスティン・タワー・テラス・背景ビル（`westin_tower/`・`general/`）を確認した。
- ガーデンプレイスタワーは**明るいグレー／青みがかったガラスと縦格子**が印象的で、従来の暗い格子状ファサードより明るい。
- ウェスティンはベージュ／グレーの高層ホテルで、上部に**段状のクラウン**がある。テラス壱番館・弐番館はベージュ／ガラスの高層住宅棟で、低層にシネマやショップが入る。
- 背景の街並みは紺色の箱＋均一な窓明かりに統一されていたが、実物は赤レンガ・ローズ石・クリーム石・青緑ガラス・明るいグレーのガラスなど素材の差が大きい。
- 看板は創作名のまま、金属文字風の濃い背景＋明るい文字・発光感が参考の雰囲気に近い。雪は屋根・看板の天端・植栽・ベンチなどに薄く積もる。

## 3. 主な変更

### 3.1 背景の高層ビル（#10）

- **ガーデンプレイスタワー**（`textures.ts`・`materials.ts`・`garden_facilities.ts`）
  - 新テクスチャ `makeTowerGlassFacadeTexture()`（512×1024）を追加し、`towerFacade` を従来の `makeFacadeTexture`（256×512）から差し替えた。
  - 青みがかった明るいガラス（`#63798c`→`#526879`→`#3f5262`）に、**太い縦格子の柱**（`#b8c4cf`、8ベイ）と階の帯（24層）、少なめの窓明かり（点灯率0.27、寒色寄り）・暗いガラスに映る斜光・細い縦横桟・冬の薄い汚れを描く。
  - `garden_facilities.ts` の `towerMap` の tint を `#f2f7ff`→`#ffffff`、`crownMat` を `#f2f7ff`→`#f4f8ff`、角のガラスフィン `finMat` を `#dfe8f4`→`#e8f0fa`（emissive `#a9bdd6`・0.72）に明るくした。シャフト・クラウン・アンテナ・航空灯・当たり判定は維持。
- **ウェスティンホテル**（`textures.ts`・`materials.ts`・`garden_finale.ts`）
  - `makeFacadeTexture` に `balcony?: boolean` を追加し、階ごとにバルコニーの床スラブ・手すり・縦桟・影を描くようにした。
  - `hotelFacade` を base `#696359`→`#8c8376`、litRatio `0.34`→`0.30`、`balcony: true` にしてベージュ／グレーの高層ホテルらしい横のリズムにした。tint は `#fff3e2`。
  - `westin-hotel-crown` の材質を暗い `mats.metalDark` からクリーム系の `mats.b5CreamTrim` に変更し、上に段状キャップ `westin-hotel-crown-step`（22×16m・`G+92.2`〜`G+94.7`）を追加した。航空灯（`beacon` と `ctx.addRed`）を `G+92.8`→`G+95.3` に移した。本体・上層・当たり判定は維持。
- **テラス壱番館・弐番館**（`textures.ts`・`materials.ts`・`garden_finale.ts`）
  - `terraceFacade` を base `#6f6358`→`#93877a`、litRatio `0.38`→`0.33`、`balcony: true` にし、tint を `#fff2e4` にした。
  - `terrace2Facade` を base `#9a8274`、litRatio `0.42`、`balcony: true` にして、低層のシネマ改修（R8.19）を維持しつつ高層部にバルコニー感を出した。
- **背景の街並み**（`textures.ts`・`materials.ts`・`garden_finale.ts`）
  - `makeCityBlockTexture` に任意の `palette?: string[]` を追加し、`cityA`（`#1b2836`・冷色ガラス・litRatio 0.38）、`cityB`（`#2b2a2c`・暖色コンクリート・litRatio 0.34・暖色パレット）、`cityC`（`#141b28`・濃いスレート・litRatio 0.46）へ描き分けた。
  - `garden_finale.ts` に `bgMatC = markLowHide(mats.cityC.clone())` を追加し、背景ブロックの割り当てを `b.mat` に応じて `bgMatA`／`bgMatB`／`bgMatC` の3種にした（従来は cityC も bgMatA に寄っていた）。
  - 遠景スカイラインの `farMat` の色を `#93a4c6`→`#a7b5c9` に調整した。背景・屋上設備の `lowHide` は維持。

### 3.2 看板・街灯・植栽・柵・ベンチ・雪（#11）

- **看板**（`materials.ts` の `signDefs`・`textures.ts` の `makeSignTexture`）
  - 既存の創作名・文言は変えず、主要看板の配色を濃い背景＋明るい文字＋アクセントへ統一した（`gardenPlace` `#1c1612`、`centerPlaza` `#1c1510`、`glassSquare` `#121d26`、`blueNote` `#0f1524`、`cinema` `#0f1f19`、`hotel` `#1b1510`、`gardenHall` `#221612`、`photoGallery` `#121c22`、`brickEnd` `#1c110d`、`chateau` `#1d1410`、`platanus` `#1b1410`、`promenadeCafe` `#4b2612` など）。
  - `makeSignTexture` の描画末尾に、看板の天端へ薄く積もる雪（`createRng(hashString(text) ^ 0x5a0)` による不規則な雪の縁取り・`rgba(247,251,255,0.94)` のグラデーション）を追加した。テクスチャ枚数は増えていない。
- **植栽・ベンチ・街灯**（`garden_common.ts`）
  - `garden-planters` のマテリアルを `mats.stoneDark`→`mats.b5RoseStone`、`garden-topiary-pots` も `mats.stoneDark`→`mats.b5RoseStone` にしてローズ石へ統一した。
  - `garden-bench-seats` を `mats.creamStone`→`mats.b5CreamTrim`、`garden-bench-legs` を `mats.tealMetal`→`mats.b5TealSteel` にしてクリーム石＋青緑の脚へ統一した（既存の GLB ベンチモデル `bench-model` はそのまま）。
  - 街灯は既存の GLB モデル `lamp-model`・点光源22・点灯の光の粒を維持し、色味は既存のまま。
- **雪の追加**（`garden_common.ts`）
  - 新インスタンス `street-snow-caps`（ジオメトリは `SphereGeometry(1, 8, 5)` を扁平にスケール）を追加し、次の雪帽子を1回の描画にまとめた。
    - 生け垣・植栽 `this.hedges` の天端に沿う薄い雪（幅・奥行は `sx*0.47`／`sz*0.47`、厚さ0.05m、`y = 天端 + 0.02`）。
    - フォールバックのベンチ座面 `this.benchSeats` の天端の雪。
    - モデルベンチ `this.modelBenches` の座面相当（`baseY+0.56`）に沿う雪 2 か所（長手方向に ±0.4m）。
  - マテリアルは `markLowHide(sharedSnowMat().clone())` とし、低画質では非表示にした（高・中画質のみ描画）。
  - 既存の屋根・コーニス・マルシェ・広場の雪（`market-hut-roof-snow`・`boundary-snow-caps`・`plaza-snow-piles` など）は維持した。

### 3.3 低画質での省略・LOD（`materials.ts`・`textures.ts`・`garden_finale.ts`・`garden_common.ts`）

- 既存の `applyQuality` の `lowHide` の仕組みを維持し、次のように低画質のコールを調整した。
  - 新設の `street-snow-caps` のマテリアル、背景の `bgMatC` を `lowHide` にした（高・中画質のみ描画）。
  - 重要度の低い小看板 `sign_b1Directory`・`sign_casePlaque`・`sign_plazaMap`・`sign_treeGreeting` のマテリアルを `lowHide` にし、低画質では非表示にした（主要なランドマーク看板は表示を維持）。
  - 既存の背景ビル群（`city-building`・`skyline-*`・`background-*`・`garden-bg-*` の低画質非表示）は維持。
- 未使用になっていた `makeClassicalBackdropTexture`（R8.12 の時計広場北西の疑似背景用）を `textures.ts` から削除した（描画への影響なし）。
- 建物の当たり判定・順路・カメラ・点光源22に変更はない。

## 4. 検証

- `npm run verify`: **成功（exit 0）**（ログ: `artifacts/verify-r8_20.log`）。

| 項目 | 結果 |
|---|---|
| `typecheck` | 成功（`tsc --noEmit`） |
| `test`（vitest） | **30 / 30 成功** |
| `build` | 成功。dist **3.71MB**（11ファイル、≤100MB） |
| `smoke` | **79 / 79 成功**（ヒーロービュー1 mean=57.12・3 mean=112.70・7 mean=60.08・8 mean=112.81・10 mean=95.27・11 mean=96.44 を含む全11視点の輝度基準、予算チェック、エラー0） |
| `smoke:mobile` | **33 / 33 成功** |
| `traverse` | **8 / 8 成功**。**81 / 81ウェイポイント**、必須ゾーンA〜G、訪問エリア13種、エラー0 |
| `budget` 高画質 | 最大 **546コール／955,233三角形**（最悪 north_gate） |
| `budget` 中画質 | 最大 **546コール／955,233三角形**（最悪 north_gate） |
| `budget` 低画質 | 最大 **265コール／448,605三角形**（最悪 north_gate） |
| テクスチャ | 概算 **99.73MB**（高71／中102／低88枚、≤128MB） |
| 点光源・光の粒 | 点光源 **22**、金色ポイント **39,258**、きらめき **6,845**、赤307 |
| コンソール/ページエラー・失敗・HTTP 4xx/5xx・外部リクエスト | 0 |

- 比較画像（`artifacts/shots/`、参考画像は不使用）:
  - `r820-hero01.png` — 北入口から見た時計塔と、明るい青灰ガラスのタワー・背景の街並み
  - `r820-hero03.png` — 時計広場のツリーと雪の載った看板（`BLUE NOTE PLACE`）、背景の暖色ファサード
  - `r820-hero07.png` — サッポロ広場と本社ビル、奥に見える明るいタワー・ウェスティン・テラスの高層群
  - `r820-hero08.png` — センタープラザ（R8.19 のローズ石ファサード）と雪の載った `CENTER PLAZA` 看板
  - `r820-hero10.png` — プラタナス通りのローズ石畳とベンチ、奥の明るいタワー
  - `r820-hero11.png` — タワー1階ロビーと `TOWER LOBBY` 看板
  - `r820-tower.png` — ガーデンプレイスタワーの明るいガラス＋縦格子
  - `r820-platanus.png` — プラタナス通り・植栽枡・ベンチ・雪の載り方
  - `r820-chateau.png` — シャトー広場と背景の高層棟（明るいタワー・ベージュ系のタワー）
  - `r820-clock.png` — 時計広場と背景の暖色ファサード

## 5. 限界・申し送り

- 背景のタワー・ホテル・テラスは**テクスチャと色・クラウンの材質変更のみ**で、建物の形状・階数・当たり判定は変えていない。窓の一枚ごとの立体やバルコニーの実形状は追加していない。
- 遠景の街並みはテクスチャの色・窓割りの描き分けで、建物ごとの正確な意匠の再現ではない。背景の一部は低画質で非表示のまま。
- 看板の雪はテクスチャ内の演出で、立体の雪の塊は追加していない。街灯は既存の GLB モデルを維持しており、雪の載り方は植栽・ベンチ・屋根・看板が中心。
- 新テクスチャは追加しておらず（`towerFacade` を 512×1024 へ高解像度化、他は既存サイズのまま）、テクスチャ概算は 97.73MB → 99.73MB。
- 屋根の範囲・形状の再設計は引き続き別途検討。タワー1階ロビー（Zone G）の再建は R9 に保留したまま。
- Batch 1〜6 の外観改修はこれで一区切り。残る候補は屋根の範囲再設計、R9 のロビー再建、追加参考資料が得られた場合の細部の追い込み。
