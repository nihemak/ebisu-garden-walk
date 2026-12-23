# docs/EXTERIOR_REFERENCE.md — 恵比寿ガーデンプレイス外観の参考資料と外観カルテ（Step 0・2026-12-22）

> **扱い**: この文書は外観を現実に近づけるための**参考・照合メモ**です。参考画像・参考動画のフレームは `/tmp/opencode/egp-refs/` に一時保存して観察するだけで、**リポジトリ・作品には取り込まない**（画像・動画・音声・サムネイルの同梱・再配布なし、実行時の外部 URL 読み込みなし）。看板・店名・ロゴは実在のものを再現せず、これまでどおり創作の名称で位置・大きさ・発光感だけを近づける。
>
> **Street View／地図データによる再確認（2026-12-23）**: [`docs/STREETVIEW_REFERENCE.md`](./STREETVIEW_REFERENCE.md) に、Google Street View・国土地理院航空写真・OpenStreetMap で確認した屋根・坂道両サイド・タワー1階ロビーの所見を記録しています（画像・APIキーはリポジトリ外）。
>
> **更新（R8.12・R8.13）**: この調査を受けた Batch 1 の試作結果（入口パビリオン・時計塔・時計広場の背景）は [`docs/R8_12_REFERENCE.md`](./R8_12_REFERENCE.md)、Batch 2 の試作結果（サッポロ本社・サッポロ広場の抽象彫刻・ブリュワリー棟と角塔屋）は [`docs/R8_13_REFERENCE.md`](./R8_13_REFERENCE.md) に記録しています。

## 1. 目的と今回の範囲

- R8.8までのヒーロービューと比べると、建物の外観（素材・色・窓のリズム・屋根・固有ディテール）に実物との差が大きいという課題がある。
- 今回（Step 0）はコードを変更せず、**情報の集め方・既存資料の棚卸し・外観カルテ・差分の整理**を行った。
- 対象は現行の Zone A〜G（ガーデンプレイス内）。駅・アトレ・スカイウォークは現行どおり対象外。
- ゴールの目安は「配置・シルエット・素材・色・窓のリズム・固有ディテールを参考写真と照合して近づけること」。写真との完全一致（スキャン・パストレース）ではない。

## 2. 今回試した情報収集の方法

### 2.1 既存資料の棚卸し

- `docs/RESEARCH.md`（公式サイト・Wikipedia・OpenStreetMap・GSI標高・既存参考動画の記録）、`docs/MAP.md`、`docs/VIEWPOINTS.md`、`docs/R2`〜`R8` の各記録を確認した。
- 既存の参考動画（`PEQXwUvCBIY`、`AIUZO46xCD8`、`bx5lxwpDK8w`、`H1eK-iEpr0A`、`N3Cx3AlWIMM`）は記録済み。今回、`AIUZO46xCD8` と `H1eK-iEpr0A` のフレームを追加抽出し、`vWKuJnXC440`・`7RZAq-2aqXE` を新たに試した。

### 2.2 Wikimedia Commons API（ライセンス明確な公開写真）

- Commons API のカテゴリ (`categorymembers`) と `imageinfo` を使い、次のカテゴリからファイル名・ライセンス・解像度・サムネイル URL のメタデータを取得した。
  - `Category:Yebisu Garden Place`、`Category:Yebisu Garden Place Tower`、`Category:Yebisu Garden Place at night`
  - `Category:Entrance Pavilion (Yebisu Garden Place)`、`Category:Central Square (Yebisu Garden Place)`、`Category:Central Square (Yebisu Garden Place) at night`
  - `Category:Baccarat Eternal Lights at Yebisu Garden Place`
  - `Category:Sapporo Holdings Headquarters`、`Category:Sapporo Beer Station`、`Category:Yebisu Brewery Tokyo`
  - `Category:Joël Robuchon (Tokyo)`、`Category:Tokyo Metropolitan Museum of Photography`
  - `Category:Glass Square`、`Category:Yebisu Garden Cinema`、`Category:Yebisu Garden Terrace Ichibankan`、`Category:Yebisu Garden Terrace Nibankan`、`Category:Westin Tokyo`
- 219件のファイルメタデータを取得し、外観参照に使える93件を選んで 1000px サムネイルを `/tmp/opencode/egp-refs/commons/` に一時保存した。レート制限（HTTP 429）には待機・再試行で対応し、1件ずつ間隔をあけて取得した。
- ライセンスは CC0 / Public domain / CC BY 2.0〜4.0 / CC BY-SA 2.0〜4.0。作品への取り込み・再配布はせず、出典記録のためだけに使用する。

### 2.3 YouTube の参考フレーム（既存の `yt-watch.sh` と同趣旨の一時抽出）

- `yt-dlp -J` で動画メタデータ・チャプターを取得し、`yt-dlp -g` で得たストリーム URL に `ffmpeg -ss` を使い、**指定タイムスタンプの静止画だけ**を `/tmp/opencode/egp-refs/yt/<動画ID>/` に抽出した（動画・音声本体は保存しない）。
- フレームはランドマークごとのコンタクトシートにして視覚で確認し、要点だけをこの文書に記録した。AI は連続再生や音声聴取はできないため、フレームからの観察と割り切る。
- 抽出スクリプトはリポジトリ外の `/tmp/opencode/egp-research/` に置いた（`commons_collect.py`、`download_commons.py`、`extract_yt.py`）。ゲーム本体には組み込まない。

### 2.4 YouTube 参考動画の一覧

| 動画ID | タイトル・撮影 | 時間 | 今回の抽出 | 主な用途 |
|---|---|---:|---|---|
| `AIUZO46xCD8` | 恵比寿ガーデンプレイス 散歩【4K60p】／2025-10-05 昼 | 1193秒 | 39フレーム（章の代表時刻） | 坂道、センター広場、シャトー、サッポロ広場、BRICK END、美術館など昼の外観全般 |
| `H1eK-iEpr0A` | 【東京散歩vlog】恵比寿ガーデンプレイスのイルミネーションとクリスマス散歩／2026-12-13 夕方〜夜 | 424秒 | 13フレーム | 夜のライトアップ、ツリー、エントランスパビリオン、バカラ、シネマ、シャトー、BRICK END |
| `vWKuJnXC440` | Walking Yebisu Garden Place in Ebisu. 恵比寿ガーデンプレイスの昼の姿／2020-01-21 昼 | 600秒 | 15フレーム | 入口パビリオン、センタープラザ、シャトー、ガラス屋根の別角度（やや古いが建築確認に有効） |
| `brirLTVzVgQ` | A Beautiful Autumn Walk Through Yebisu Garden Place／2026-11-18 秋の昼（BSP Japan） | 942秒 | 23フレーム | 最新のセンター広場・ガラス屋根・シャトー・BRICK END・ロッジアの昼の外観。2026年の現況確認に有効 |
| `72lLMTkqYTA` | 【4K】恵比寿ガーデンプレイスをお散歩／2022-02-01 冬の昼 | 1555秒 | 17フレーム | ビアステーション、サッポロ本社、ロッジア、植栽・水景・園路の昼の確認 |
| `EkdTV0tIPe8` | 恵比寿ガーデンプレイス ジョエル・ロブションの周囲を一周／2021-08-03 昼 | 1084秒 | 18フレーム | シャトーの正面・側面、センター広場のガラス屋根とピンク石の柱列、階段・欄干 |
| `458AJEq0Cik` | 恵比寿ガーデンプレイス／ヱビスビール記念館／Museum of Yebisu Beer／2022-09-03 | 200秒 | 14フレーム | ビール記念館入口、センタープラザ／B1のオープンな広場、ロッジア（館内は参考外） |
| `b7ruVee5iew` | Tokyo Walk, Ebisu Station - Yebisu Garden Place／2020-08-10 昼（Japan Osanpo Walker） | 409秒 | 8フレーム（一部タイムスタンプは403で未取得） | 恵比寿駅側から北入口・時計広場・エントランスパビリオン・ガラスアーチへ至る外観確認 |
| `7RZAq-2aqXE` | 【東京・恵比寿】朝の恵比寿さんぽ／2026-12-11 朝 | 910秒 | 10フレーム（370〜720秒） | 主に園外の線路沿い・路地が中心で、今回の外観比較には不採用（参考候補として記録） |
| `PEQXwUvCBIY` | 恵比寿駅④歩く歩道〜スカイウォーク〜アトレ駅まで／2024-08-31 | 704秒 | 既存記録（R2） | スカイウォーク・駅側（今回の外観対象外） |
| `bx5lxwpDK8w` | 2026.12 恵比寿ガーデンプレイス『Baccarat ETERNAL LIGHTS』／2026-12-05 夜 | 500秒 | 既存記録 | 夜の大屋根・シャンデリア・坂道の光 |
| `N3Cx3AlWIMM` | 恵比寿ガーデンプレイスイルミネーション2026／2026-11-14 | 1849秒 | 既存記録 | 夜のイルミネーション全体 |
| `jjWhZbEKXb4` | 三越撤退から4年…恵比寿ガーデンプレイスは変わったのか？／2025-07-26 | 561秒 | 未抽出（候補） | 施設の現況・説明映像。外観の連続散策としては要確認 |
| `UDAz4oB8fwU` | 【4K】恵比寿散歩（モデルコース）／2026-06-07 | 582秒 | 未抽出（候補） | 恵比寿駅〜ガーデンプレイス周辺の参考 |

- 今回の新規抽出台数は **+80フレーム**（`brirLTVzVgQ` 23、`72lLMTkqYTA` 17、`EkdTV0tIPe8` 18、`458AJEq0Cik` 14、`b7ruVee5iew` 8）。既存のAIUZO・H1eK・vWKu・7RZAqと合わせ、蓄積した抽出フレームは合計 **157枚**（テスト失敗分は含まない）。
- 参考動画のフレームは `/tmp/opencode/egp-refs/sheets/yt/` にコンタクトシートを置いた（リポジトリ外・一時作業用）。
- 既存の参考動画・参考画像の取り扱い（本編の直接視聴はせず、フレームとメタデータのみ、リポジトリに含めない）は `docs/RESEARCH.md` の規定を継続する。

## 3. 既存資料のカバレッジ棚卸し

凡例: ◎ 十分 / ○ 概ね確認できる / △ 不足・追加確認が必要 / × なし

| ランドマーク | 既存資料（公式・OSM等） | Wikimedia | 昼の動画 | 夜の動画 | 総合 | 足りない情報 |
|---|---|---|---|---|---|---|
| 北入口ゲート・くすのき通り | ○（配置・テキスト） | △（周辺写真はあるが正面が少ない） | ○（`b7ruVee5iew` 245〜285秒で横断歩道側からパビリオン・広場を確認） | △ | ○ | 北入口の門柱・車寄せの近接写真、夜の入口 |
| エントランスパビリオン・時計塔 | ○（公式テキスト・イベント記事） | ◎（6枚） | ◎（AIUZO 0/39秒、vWKu 120秒） | ○（H1eK 30秒） | ◎ | 時計塔の正面ディテール、夜のライティング |
| 時計広場・ツリー・マルシェ | ◎（公式2026情報） | ○（ツリー・夜の写真） | ◎（AIUZO 0〜47秒、`b7ruVee5iew` 245〜345秒、`brirLTVzVgQ` 690〜740秒） | ○（H1eK 48〜68秒） | ◎ | 冬のマルシェ小屋の正確な配置 |
| 坂道のプロムナード | ◎（寸法・時系列の記録） | ○（夜の並木・赤絨毯） | ◎（AIUZO 70/95秒、`b7ruVee5iew` 325〜365秒、`EkdTV0tIPe8` 420〜520秒） | ◎（H1eK 55〜80秒） | ◎ | 沿道ファサードの正面・看板位置・舗装パターンの拡大 |
| センター広場B1・ガラス大屋根 | ◎（公式・シャンデリア寸法） | ◎（昼・夜・曇天） | ◎（AIUZO 70〜240秒） | ◎（H1eK 80〜92秒） | ◎ | 屋根の正確な範囲・断面、B1店先の正面 |
| バカラ シャンデリア・ケース | ◎（公式2026情報） | ◎（7枚） | ○（`brirLTVzVgQ` 320〜400秒、`EkdTV0tIPe8` 220秒） | ◎（H1eK 92秒） | ◎ | ケースの細部・フレームのディテール |
| サッポロ本社・サッポロ広場 | ○（OSM・公式） | ◎（13枚） | ◎（AIUZO 745〜816秒、vWKu） | ○（H1eK 195秒） | ◎ | 広場の植栽・彫刻・入口まわりの正面 |
| YEBISU BREWERY／ビアステーション | ○（公式） | ◎（7枚） | ◎（AIUZO 760〜960秒） | ◎（H1eK 350秒） | ◎ | 醸造所ファサードと本社ビルの接続関係 |
| センタープラザ・グラススクエア・シネマ | ○（フロア案内） | ○（11枚） | ◎（AIUZO 860〜1005秒、`brirLTVzVgQ` 250〜320/800〜900秒、`72lLMTkqYTA` 110/395/1440秒） | ○（H1eK 112〜250秒） | ◎ | 店先の連続写真・看板の位置 |
| シャトー・シャトー広場 | ○（公式・OSM） | ◎（7枚） | ◎（AIUZO 262〜340秒、vWKu 400〜580秒） | ◎（H1eK 128秒） | ◎ | 正面ディテール・屋根・バルコニー |
| プラタナス通り・ガーデンホール | ○（公式・OSM） | ○（6枚） | ◎（AIUZO 484〜710秒、`brirLTVzVgQ` 640〜900秒、`72lLMTkqYTA` 300〜680秒） | ○（H1eK 310秒） | ○ | ガーデンホール正面の昼の写真 |
| 東京都写真美術館 | ○（公式） | ◎（6枚） | ○（AIUZO 1167秒〜） | ○（H1eK 165〜178秒） | ○ | 正面・側面の素材ディテール |
| BRICK END | ○（公式） | △（2枚） | ○（AIUZO 1086〜1160秒） | ◎（H1eK 295〜350秒） | ○ | 正面・アーチ・階段まわりの昼の写真 |
| ウェスティン・タワー・テラス・背景 | ○（OSM・高さ） | ○（21枚） | △（遠景中心） | △ | ○ | 近接立面は不要だが、正面構成・色・窓割りの整理 |
| 看板・街灯・植栽・柵・雪 | ○（創作看板の記録） | △（一部） | ○ | ○ | △ | 実在ロゴは使わない前提で、位置・大きさ・素材の追加確認 |

## 4. 外観カルテ（参考画像・フレームからの所見）

### 4.1 エントランスパビリオン・時計塔（北入口側）

- 赤レンガの3階建てに近い歴史的な外観で、**クリーム色の石の帯・窓枠・隅石**がアクセントになっている。窓は縦長の角窓とアーチ窓が混在し、上層はアーチ窓の列に見える。
- 中央に**時計塔（塔屋）**があり、時計文字盤の上に段状の破風・屋根・頂飾りを持つ。現在の3Dにある「単純な箱＋尖塔」より立体的な装飾が必要。
- 1階はガラス張りの入口・テラス席・店先で、**白いフレームのガラス・キャノピー／サンシェード**が通りに張り出している。周囲には低い黒いボラード、植栽、雪よけの植木鉢。
- 背後に高層のガーデンプレイスタワーが見える。入口前は赤茶系の舗装で、信号・横断歩道と接続する。
- 参照: 入口シート 01〜06、`AIUZO46xCD8` 0/39/47秒、`H1eK-iEpr0A` 30秒。
- **追加確認（2026-12-22）**: `b7ruVee5iew` 245〜285秒で、横断歩道側から赤レンガのパビリオンと時計塔、白いテント、クリーム／黄土色のクラシック調の建物（1階に青緑の日除け）が並ぶ時計広場側の全景を確認。パビリオンの赤レンガ＋白い石の帯、時計塔の丸い装飾と尖塔、隣接ビルの色の対比が重要。北入口の門柱そのものは近接フレームが限られるため引き続き追加確認が必要。

### 4.2 時計広場・クリスマスツリー・マルシェ

- 冬は高さ約10mのツリー（赤を中心に300個以上のオーナメント）と、イルミネーション、マルシェ小屋。夜は暖色の光に包まれる。
- 参考写真・動画では、ツリーの背後・周囲に**赤レンガのエントランスパビリオン**、低い商業ビル（BLUE NOTE PLACEなど）、ガラス屋根のアーチが見える。現在の3Dのように、周囲を高層オフィスビルで囲む印象とは異なる。
- 広場はレンガ／石畳で、ツリーの周囲に低い縁取り・植栽・ベンチ。イベント用の白いテントやマーケット小屋は季節・イベントで位置が変わる。
- 参照: 入口シート、`H1eK-iEpr0A` 48/68秒、`AIUZO46xCD8` 0/18/39秒、中央シート。
- **追加確認（2026-12-22）**: `b7ruVee5iew` 305〜345秒、`brirLTVzVgQ` 690〜740秒、`72lLMTkqYTA` 205〜300秒で、時計広場の西〜北側に**クリーム／黄土色のクラシック調の建物と青緑の日除け**、白いマルシェテント、奥に緑がかったガラスアーチが見えることを確認。
- **追加確認（2026-12-22・R8.15）**: 2026 公式特設ページ・イベント詳細ページの静止画で、時計広場のマルシェは**白い山型テントが広場の端に一列**に並び、**背後に金色に光る並木**が続く構成であることを確認（手前は開けたレンガ広場）。シャトー広場もシャトー前の奥にテントが一列。公式ページに配置図・正確な方位はなく、正確な実位置は未確認のまま。現在の3Dの「紺色のオフィスビルに囲まれた時計広場」という印象とは異なる。

### 4.3 坂道のプロムナードと沿道ファサード

- 実際の坂道は**ゆるやかな広い歩行者空間**で、中央に樹木（プラタナス）が並び、両側に**ローズピンク〜テラコッタ系の石の低い縁取り・植栽帯**と店先ファサードが続く。
- 舗装はローズ／ベージュ系の石タイルで、夜のイルミネーション時は中央に赤絨毯風の演出が入る（参考動画・写真）。現在の3Dは赤絨毯・レンガ舗装・並木はあるが、**沿道ファサードの色・階数・窓割り・庇**が均一な箱型で、実物の連続したファサードのリズムと異なる。
- 坂道の下側には、**深緑の鉄骨リブを持つ大きなアーチ状のガラス屋根**が見える。参考の昼画像では青緑がかったガラスと濃い緑の骨格が印象的で、現在の青緑の密閉トンネルとは見え方が違う。
- 側溝・植栽枡・ベンチ・街灯・案内板など、石や金属の小物が多い。
- 参照: `AIUZO46xCD8` 70/95/210/120秒、`vWKuJnXC440` 440/480秒、`gallery_street` シート 03/04、`Yebisu Garden Place Plantanus Square 201912.jpg`。
- **追加確認（2026-12-22）**: `b7ruVee5iew` 325〜365秒、`brirLTVzVgQ` 800秒、`EkdTV0tIPe8` 420〜520秒で、坂道の下り側に続くガラスアーチが**深緑のリブと青緑ガラスの大きな半楕円アーチ**で、周囲にピンク石の柱・ローズ石の壁・樹木・階段が連続することを確認。密閉トンネルではなく、屋外の広場に開かれたアーチとして見える。

### 4.4 センター広場 B1・ガラス大屋根・シャンデリア

- 実物のセンター広場は**ローズ／ピンク系の石を張った、開けた半地下の広場**で、広い階段・手すり・テラス・店先（ピンクの柱、緑の日除け、暖色の店内）が周囲を囲む。空が開けて見える部分が多く、高層ビルが直接ガラス越しに大きく見える現在の3Dとは開放感が異なる。
- **大屋根は深緑の鉄骨リブ＋青緑がかったガラスの大きなアーチ**で、坂道側から見上げる形が印象的。半楕円ヴォールトのリブ・パーリン・ガラスの汚れ・雨筋は現在の3Dも近い方向だが、屋根の範囲・架かり方・周囲の壁の色・開放感は要調整。
- バカラのシャンデリアは、**高さ約10mの縦長のガラスケース**に収められ、暗い色の細いフレームとガラス面、内部のきらめきが特徴。夜は暖色の光と青い夕方の空のコントラストが美しい。
- 床は幾何学的な石タイル（同心円・直線の象嵌）で、現在の3Dの円形台座・床模様は方向性は近いが、色はもっとローズ／ベージュ寄り。
- 参照: 中央シート 03〜13、`central_night`、`baccarat`／`baccarat_extra`、`AIUZO46xCD8` 70〜240秒、`H1eK-iEpr0A` 80〜92秒。
- **追加確認（2026-12-22）**: `brirLTVzVgQ` 280〜400秒、`EkdTV0tIPe8` 220/420/470秒、`458AJEq0Cik` 65秒、`72lLMTkqYTA` 395/490/1440秒、`b7ruVee5iew` 345〜365秒で、次の点を確認。
  - センター広場は**オープンな半地下の広場**で、ピンク／ローズ石の柱・壁・床が連続し、ガラス屋根は**白い球状の街灯が付くロッジア（柱列）の上に架かる大きなアーチ**。屋根のない開放的な部分や階段・テラスが多い。
  - `72lLMTkqYTA` 395/490/1440秒には、**白黒の市松模様の床のロッジア（柱列）**やエスカレーター、ピンク石の大階段が確認できる。
  - `baccarat`／`baccarat_extra` の写真では、暗いフレームの縦長ガラスケースが暖色に灯り、周囲にピンク石の柱列と青緑のガラス屋根が見える。
  - 現在の3Dの「青緑のガラスに完全に囲まれたトンネル」という見え方とは、開放感・屋根の架かり方・壁の色が大きく異なる。

### 4.5 サッポロホールディングス本社・サッポロ広場・YEBISU BREWERY

- サッポロ本社は**7階建ての赤褐色レンガのオフィスビル**。窓は小さめの正方形に近い窓が規則正しく並び、上層には白いペントハウス、屋上に「SAPPORO」のサイン（実在ロゴは模倣しない）。入口はガラス張りのキャノピーと大きな開口。
- 前面のサッポロ広場には、**黒い抽象彫刻（不定形の石のような造形）**、低いレンガ／石の植栽帯、花壇、芝生、樹木があり、現在の3Dにある大きな円形噴水は参考画像では確認できない（噴水は別の場所・別構成の可能性があるため要確認）。
- 北東側には**赤レンガの歴史的なビアステーション／ブリュワリー**があり、アーチ窓の連続、角の塔屋・スパイア、切妻屋根、白い石の帯が特徴。現在の3Dは本社と醸造所を1つの大きな箱として扱っているため、外観の分離・再構成が必要。
- 夜は赤レンガの壁に暖色の照明が当たり、窓明かりと相まって重厚な赤い印象になる。
- 参照: `sapporo` シート、`brewery` シート、`AIUZO46xCD8` 745〜816秒、`H1eK-iEpr0A` 195/350秒。
- **追加確認（2026-12-22）**: `72lLMTkqYTA` 965秒で、赤褐色レンガの7階建てオフィスビル（小さい正方形窓の規則的な格子）を確認。`458AJEq0Cik` 50〜80秒でビール記念館／MUSEUM OF YEBISU BEERの入口と、ピンク石の壁・青い庇のファサードを確認。`sapporo` シートの彫刻・植栽帯は再確認できたが、**大きな円形噴水は今回の追加フレームでも確認できなかった**。噴水の有無はさらに要確認。

### 4.6 シャトー・シャトー広場

- 実物は**18世紀フランス風のシャトー**で、クリーム色の石材の外壁、暗いスレートのマンサード屋根、煙突、ドーマー窓、中央のアーチ型ポーチ、バルコニー、石の欄干テラスが特徴。
- 現在の3Dにある**両脇の丸い塔（円筒＋円錐屋根）は参考画像には見当たらず**、外観の印象が大きく異なる。屋根はマンサード屋根＋中央の切妻・ペディメントが正しい方向。
- 前庭はローズ系の石畳で、曲線的な模様・石の欄干・低い植栽の鉢が並ぶ。夜は暖色の窓明かりと街灯。
- 参照: `chateau` シート、`AIUZO46xCD8` 262〜340秒、`vWKuJnXC440` 400〜580秒、`H1eK-iEpr0A` 128秒。
- **追加確認（2026-12-22）**: `EkdTV0tIPe8` 270/870秒、`brirLTVzVgQ` 60/110秒、`72lLMTkqYTA` 205秒で、クリーム石の外壁・マンサード屋根・ドーマー・煙突・中央アーチ・バルコニーに加え、**石の欄干・宝珠形の飾り柱・階段、前景の彫像（人物像）**が確認できる。現在の3Dの丸い塔・単純な城とは大きく異なる。

### 4.7 センタープラザ・グラススクエア・シネマ

- センタープラザ／グラススクエア周辺は**ピンク〜ローズの石の外壁**に、大きなガラス窓・店先・柱・日除けが並ぶ商業建築。現在の3Dの紺色の箱型ビルとは色・素材感が異なる。
- グラススクエアの館内は白い骨組みのガラストップ、赤い絨毯、石床、緑の壁面。屋外から見えるファサードは明るい石とガラスが中心。
- シネマの入口はローズ系の石タイルの壁に金属文字のサイン、ガラス扉、ポスタースタンド。
- 夜は暖色の店内と、建物の軒・窓枠を照らす照明がにじむ。
- 参照: `glass_cinema_terrace` シート、中央シート 06〜12、`H1eK-iEpr0A` 112/152/250秒。
- **追加確認（2026-12-22）**: `brirLTVzVgQ` 250〜320/800〜900秒、`72lLMTkqYTA` 110/395/680秒、`EkdTV0tIPe8` 470〜570秒で、ピンク／ローズ石の外壁・柱・日除け・ガラス窓の連続、赤レンガのアーチ・階段、白黒市松のロッジア・エスカレーターを確認。現在の均一な紺色の箱型ファサードとは素材・色・開口のリズムが大きく異なる。

### 4.8 プラタナス通り・ガーデンホール・写真美術館・BRICK END

- プラタナス通りはローズ系の石畳の歩道、低い石の植栽帯、ベンチ、街灯が続く。中央付近には浅い水景（長方形の池・噴水）を持つエリアがある。
- ガーデンホールはモダンな箱型のホールで、夜は正面の大開口が暖色に発光し、白いサインが浮かぶ。
- 写真美術館は**グレーの重厚な直方体に、青緑の鉄骨トラスと縦長の「TOP MUSEUM」サイン**が付くモダンな外観。入口はガラス張りで、白黒の市松模様の床が見える。
- BRICK ENDは赤レンガの階段・アーチ・店先が続くエリアで、夜は暖色の照明と赤レンガの質感が強い。
- 参照: `gallery_street` シート、`museum` シート、`AIUZO46xCD8` 484〜710秒・1086〜1180秒、`H1eK-iEpr0A` 165〜178/295〜350秒。
- **追加確認（2026-12-22）**: `brirLTVzVgQ` 640〜900秒、`72lLMTkqYTA` 300〜680/775/870/1155秒、`EkdTV0tIPe8` 520〜720秒で、樹木の多い園路、赤レンガの壁と植栽帯、水景（壁から落ちる水）、赤レンガのアーチ・階段、市松床のロッジア、彫像や神社風の小施設を確認。プラタナス通り・BRICK END周辺の「赤レンガ＋ローズ石＋植栽＋水」の組み合わせが現在の3Dより豊か。

### 4.9 背景の高層ビル（タワー・ウェスティン・テラス）

- ガーデンプレイスタワーは**ガラスとコンクリートの縦格子**が印象的な高層タワー。現在の3Dの暗い格子状ファサードも方向性は近いが、色はもう少し明るいグレー／青みがかったガラス。
- ウェスティン東京はベージュ／グレーの高層ホテルで、低層にダークなエントランスと車寄せ、上部に段状のクラウンがある。
- テラス壱番館・弐番館はベージュ／ガラスの高層住宅棟で、低層にシネマやショップが入る。
- これらは背景扱いのため優先度は下がるが、現在の3Dは全体に紺色の箱＋均一な窓明かりで統一されており、実物の「赤レンガ・ローズストーン・クリーム石材・青緑ガラス」の色の対比が不足している。

### 4.10 素材・色・サイン・街路の共通所見

- 実物の主要な色は、**赤レンガ（サッポロ本社・パビリオン・BRICK END）／ローズピンクの石（センター広場・坂道・プラタナス通り）／クリーム石材（シャトー・パビリオン装飾）／青緑ガラスと深緑鉄骨（大屋根）**。現在の3Dは夜の影響もあり、紺色・グレーの箱が多く、素材の色の差がつぶれている。
- 窓のリズム（縦長・正方形・アーチ・大きなショーウィンドウ）は建物ごとに異なる。現在は共通のファサードテクスチャ（256〜512px）を使う建物が多く、壁の色・階の帯・コーニス・窓枠の統一感が実物と合っていない。
- サインは実在の店名・ロゴを模倣せず、創作名で「位置・大きさ・発光感・書体の雰囲気」だけを合わせる。街灯・植栽・柵・ベンチ・雪・路面の模様も建物ごとの色に合わせる。

## 5. 参考画像の一覧（選定93件・出典メタデータ）

### 収集した参考画像（Wikimedia Commons・93件）

> 画像ファイルは `/tmp/opencode/egp-refs/commons/` に一時保存した参考用で、リポジトリには含めていません。下記は出典メタデータのみです。

#### 入口・エントランスパビリオン（6件）

- [File:YebisuGardenPlace EntrancePavilion.JPG](<https://commons.wikimedia.org/wiki/File:YebisuGardenPlace_EntrancePavilion.JPG>) — CC BY 3.0
- [File:Ebisu-Tokyo---2024-08-28 106.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu-Tokyo---2024-08-28_106.jpg>) — CC BY 4.0
- [File:Ebisu Tokyo August 2014 02.JPG](<https://commons.wikimedia.org/wiki/File:Ebisu_Tokyo_August_2014_02.JPG>) — CC BY-SA 3.0
- [File:Ebisu Tokyo August 2014 03.JPG](<https://commons.wikimedia.org/wiki/File:Ebisu_Tokyo_August_2014_03.JPG>) — CC BY-SA 3.0
- [File:Ebisu Tokyo August 2014 04.JPG](<https://commons.wikimedia.org/wiki/File:Ebisu_Tokyo_August_2014_04.JPG>) — CC BY-SA 3.0
- [File:Yebisu Garden Place 2011 January.jpg](<https://commons.wikimedia.org/wiki/File:Yebisu_Garden_Place_2011_January.jpg>) — CC BY-SA 3.0

#### センター広場・センタープラザ（昼）（13件）

- [File:EbisuGardenPlace6458.jpg](<https://commons.wikimedia.org/wiki/File:EbisuGardenPlace6458.jpg>) — Public domain
- [File:Ebisu Tokyo August 2014 09.JPG](<https://commons.wikimedia.org/wiki/File:Ebisu_Tokyo_August_2014_09.JPG>) — CC BY-SA 3.0
- [File:Ebisu Tokyo August 2014 56.JPG](<https://commons.wikimedia.org/wiki/File:Ebisu_Tokyo_August_2014_56.JPG>) — CC BY-SA 3.0
- [File:YebisuGardenPlace 1.JPG](<https://commons.wikimedia.org/wiki/File:YebisuGardenPlace_1.JPG>) — CC BY 3.0
- [File:YebisuGardenPlace 2.JPG](<https://commons.wikimedia.org/wiki/File:YebisuGardenPlace_2.JPG>) — CC BY 3.0
- [File:Ebisu Garden Place Square view 2015.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu_Garden_Place_Square_view_2015.jpg>) — CC BY-SA 4.0
- [File:Ebisu Garden Place Square 2015.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu_Garden_Place_Square_2015.jpg>) — CC BY-SA 4.0
- [File:Yebisu Garden Place P8310816.jpg](<https://commons.wikimedia.org/wiki/File:Yebisu_Garden_Place_P8310816.jpg>) — CC BY-SA 4.0
- [File:Under the Arch - Flickr - Guwashi999.jpg](<https://commons.wikimedia.org/wiki/File:Under_the_Arch_-_Flickr_-_Guwashi999.jpg>) — CC BY 2.0
- [File:Ebisu-Tokyo---2024-08-28 045.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu-Tokyo---2024-08-28_045.jpg>) — CC BY 4.0
- [File:Ebisu-Tokyo---2024-08-28 047.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu-Tokyo---2024-08-28_047.jpg>) — CC BY 4.0
- [File:恵比寿ガーデンプレイス - panoramio (1).jpg](<https://commons.wikimedia.org/wiki/File:%E6%81%B5%E6%AF%94%E5%AF%BF%E3%82%AC%E3%83%BC%E3%83%87%E3%83%B3%E3%83%97%E3%83%AC%E3%82%A4%E3%82%B9_-_panoramio_%281%29.jpg>) — CC BY 3.0
- [File:恵比寿ガーデンプレイス - panoramio (4).jpg](<https://commons.wikimedia.org/wiki/File:%E6%81%B5%E6%AF%94%E5%AF%BF%E3%82%AC%E3%83%BC%E3%83%87%E3%83%B3%E3%83%97%E3%83%AC%E3%82%A4%E3%82%B9_-_panoramio_%284%29.jpg>) — CC BY 3.0

#### センター広場（夜）（5件）

- [File:Illuminations in Ebisu Garden Place 2.jpg](<https://commons.wikimedia.org/wiki/File:Illuminations_in_Ebisu_Garden_Place_2.jpg>) — CC0
- [File:Christmas illuminations in Yebisu Garden Place 2.jpg](<https://commons.wikimedia.org/wiki/File:Christmas_illuminations_in_Yebisu_Garden_Place_2.jpg>) — CC0
- [File:Tokyo PA021566 (6225268416).jpg](<https://commons.wikimedia.org/wiki/File:Tokyo_PA021566_%286225268416%29.jpg>) — CC BY 2.0
- [File:コロナ悪化中の恵比寿ガーデンプレイスのイルミネーション 2.jpg](<https://commons.wikimedia.org/wiki/File:%E3%82%B3%E3%83%AD%E3%83%8A%E6%82%AA%E5%8C%96%E4%B8%AD%E3%81%AE%E6%81%B5%E6%AF%94%E5%AF%BF%E3%82%AC%E3%83%BC%E3%83%87%E3%83%B3%E3%83%97%E3%83%AC%E3%82%A4%E3%82%B9%E3%81%AE%E3%82%A4%E3%83%AB%E3%83%9F%E3%83%8D%E3%83%BC%E3%82%B7%E3%83%A7%E3%83%B3_2.jpg>) — CC0
- [File:コロナ悪化中の恵比寿ガーデンプレイスのイルミネーション 4.jpg](<https://commons.wikimedia.org/wiki/File:%E3%82%B3%E3%83%AD%E3%83%8A%E6%82%AA%E5%8C%96%E4%B8%AD%E3%81%AE%E6%81%B5%E6%AF%94%E5%AF%BF%E3%82%AC%E3%83%BC%E3%83%87%E3%83%B3%E3%83%97%E3%83%AC%E3%82%A4%E3%82%B9%E3%81%AE%E3%82%A4%E3%83%AB%E3%83%9F%E3%83%8D%E3%83%BC%E3%82%B7%E3%83%A7%E3%83%B3_4.jpg>) — CC0

#### バカラ シャンデリア（4件）

- [File:Symmetric lights, symmetric shots, symmetric love (8304641101).jpg](<https://commons.wikimedia.org/wiki/File:Symmetric_lights%2C_symmetric_shots%2C_symmetric_love_%288304641101%29.jpg>) — CC BY-SA 2.0
- [File:Baccarat Chandelier in Tokyo.JPG](<https://commons.wikimedia.org/wiki/File:Baccarat_Chandelier_in_Tokyo.JPG>) — CC BY-SA 4.0
- [File:Ebisu (24905050485).jpg](<https://commons.wikimedia.org/wiki/File:Ebisu_%2824905050485%29.jpg>) — CC BY-SA 2.0
- [File:Ygp-illumination2-20061228.jpg](<https://commons.wikimedia.org/wiki/File:Ygp-illumination2-20061228.jpg>) — CC BY-SA 3.0

#### バカラ シャンデリア（追加）（3件）

- [File:Lustre Baccarat, Yebisu Garden Place.jpg](<https://commons.wikimedia.org/wiki/File:Lustre_Baccarat%2C_Yebisu_Garden_Place.jpg>) — CC0
- [File:Ebisu Garden Place, Lustre Baccarat Eternal Light.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu_Garden_Place%2C_Lustre_Baccarat_Eternal_Light.jpg>) — CC0
- [File:Baccarat Chandelier 2026–1-6.jpg](<https://commons.wikimedia.org/wiki/File:Baccarat_Chandelier_2026%E2%80%931-6.jpg>) — CC0

#### サッポロ本社・ビール工場・サッポロ広場（13件）

- [File:Sapporo Holdings Headoffice.JPG](<https://commons.wikimedia.org/wiki/File:Sapporo_Holdings_Headoffice.JPG>) — CC0
- [File:Sapporobeer Entrance.JPG](<https://commons.wikimedia.org/wiki/File:Sapporobeer_Entrance.JPG>) — CC0
- [File:YebisuGardenPlace SapporoBeerHeadOffice.JPG](<https://commons.wikimedia.org/wiki/File:YebisuGardenPlace_SapporoBeerHeadOffice.JPG>) — CC BY 3.0
- [File:Ebisu Garden Place - panoramio - kcomiida (6).jpg](<https://commons.wikimedia.org/wiki/File:Ebisu_Garden_Place_-_panoramio_-_kcomiida_%286%29.jpg>) — CC BY-SA 3.0
- [File:Ebisu Garden Place - panoramio - kcomiida (7).jpg](<https://commons.wikimedia.org/wiki/File:Ebisu_Garden_Place_-_panoramio_-_kcomiida_%287%29.jpg>) — CC BY-SA 3.0
- [File:Ebisu Garden Place - panoramio - kcomiida (10).jpg](<https://commons.wikimedia.org/wiki/File:Ebisu_Garden_Place_-_panoramio_-_kcomiida_%2810%29.jpg>) — CC BY-SA 3.0
- [File:Ebisu Garden Place - panoramio - kcomiida (11).jpg](<https://commons.wikimedia.org/wiki/File:Ebisu_Garden_Place_-_panoramio_-_kcomiida_%2811%29.jpg>) — CC BY-SA 3.0
- [File:Ebisu Garden Place - panoramio - kcomiida (13).jpg](<https://commons.wikimedia.org/wiki/File:Ebisu_Garden_Place_-_panoramio_-_kcomiida_%2813%29.jpg>) — CC BY-SA 3.0
- [File:サッポロ 恵比寿ガーデンプレイス.jpg](<https://commons.wikimedia.org/wiki/File:%E3%82%B5%E3%83%83%E3%83%9D%E3%83%AD_%E6%81%B5%E6%AF%94%E5%AF%BF%E3%82%AC%E3%83%BC%E3%83%87%E3%83%B3%E3%83%97%E3%83%AC%E3%82%A4%E3%82%B9.jpg>) — CC0
- [File:Ebisu-Tokyo---2024-08-28 017.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu-Tokyo---2024-08-28_017.jpg>) — CC BY 4.0
- [File:Ebisu-Tokyo---2024-08-28 018.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu-Tokyo---2024-08-28_018.jpg>) — CC BY 4.0
- [File:Ebisu-Tokyo---2024-08-28 019.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu-Tokyo---2024-08-28_019.jpg>) — CC BY 4.0
- [File:Ebisu-Tokyo---2024-08-28 033.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu-Tokyo---2024-08-28_033.jpg>) — CC BY 4.0

#### YEBISU BREWERY／ビアステーション（7件）

- [File:Yebisu brewery Tokyo.jpg](<https://commons.wikimedia.org/wiki/File:Yebisu_brewery_Tokyo.jpg>) — CC0
- [File:YEBISU BREWERY TOKYO.jpg](<https://commons.wikimedia.org/wiki/File:YEBISU_BREWERY_TOKYO.jpg>) — CC0
- [File:Ebisu Tokyo August 2014 05.JPG](<https://commons.wikimedia.org/wiki/File:Ebisu_Tokyo_August_2014_05.JPG>) — CC BY-SA 3.0
- [File:Ebisu Tokyo August 2014 08.JPG](<https://commons.wikimedia.org/wiki/File:Ebisu_Tokyo_August_2014_08.JPG>) — CC BY-SA 3.0
- [File:YebisuGardenPlace BeerStation.JPG](<https://commons.wikimedia.org/wiki/File:YebisuGardenPlace_BeerStation.JPG>) — CC BY 3.0
- [File:Ebisu-Tokyo---2024-08-28 043.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu-Tokyo---2024-08-28_043.jpg>) — CC BY 4.0
- [File:Ebisu-Tokyo---2024-08-28 105.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu-Tokyo---2024-08-28_105.jpg>) — CC BY 4.0

#### シャトー／ジョエル・ロブション（7件）

- [File:ガストロノミー ジョエル・ロブション.jpg](<https://commons.wikimedia.org/wiki/File:%E3%82%AC%E3%82%B9%E3%83%88%E3%83%AD%E3%83%8E%E3%83%9F%E3%83%BC_%E3%82%B8%E3%83%A7%E3%82%A8%E3%83%AB%E3%83%BB%E3%83%AD%E3%83%96%E3%82%B7%E3%83%A7%E3%83%B3.jpg>) — CC0
- [File:ガストロノミー ジョエル・ロブション 正面から.jpg](<https://commons.wikimedia.org/wiki/File:%E3%82%AC%E3%82%B9%E3%83%88%E3%83%AD%E3%83%8E%E3%83%9F%E3%83%BC_%E3%82%B8%E3%83%A7%E3%82%A8%E3%83%AB%E3%83%BB%E3%83%AD%E3%83%96%E3%82%B7%E3%83%A7%E3%83%B3_%E6%AD%A3%E9%9D%A2%E3%81%8B%E3%82%89.jpg>) — CC0
- [File:ガストロノミー ジョエル・ロブション 斜めから.jpg](<https://commons.wikimedia.org/wiki/File:%E3%82%AC%E3%82%B9%E3%83%88%E3%83%AD%E3%83%8E%E3%83%9F%E3%83%BC_%E3%82%B8%E3%83%A7%E3%82%A8%E3%83%AB%E3%83%BB%E3%83%AD%E3%83%96%E3%82%B7%E3%83%A7%E3%83%B3_%E6%96%9C%E3%82%81%E3%81%8B%E3%82%89.jpg>) — CC0
- [File:Joël Robuchon Tōkyō.jpg](<https://commons.wikimedia.org/wiki/File:Jo%C3%ABl_Robuchon_T%C5%8Dky%C5%8D.jpg>) — CC0
- [File:Ebisu Tokyo August 2014 10.JPG](<https://commons.wikimedia.org/wiki/File:Ebisu_Tokyo_August_2014_10.JPG>) — CC BY-SA 3.0
- [File:Ebisu Tokyo August 2014 52.JPG](<https://commons.wikimedia.org/wiki/File:Ebisu_Tokyo_August_2014_52.JPG>) — CC BY-SA 3.0
- [File:Japan 2016 (26283216440).jpg](<https://commons.wikimedia.org/wiki/File:Japan_2016_%2826283216440%29.jpg>) — CC BY 2.0

#### プラタナス通り・ガーデンホール・夜の並木（6件）

- [File:Yebisu Garden Place The Garden Hall 201912.jpg](<https://commons.wikimedia.org/wiki/File:Yebisu_Garden_Place_The_Garden_Hall_201912.jpg>) — CC BY 4.0
- [File:Yebisu Garden Place Plantanus Square 201912.jpg](<https://commons.wikimedia.org/wiki/File:Yebisu_Garden_Place_Plantanus_Square_201912.jpg>) — CC BY 4.0
- [File:Yebisu Garden Place at night 2014 Ⅱ.JPG](<https://commons.wikimedia.org/wiki/File:Yebisu_Garden_Place_at_night_2014_%E2%85%A1.JPG>) — CC BY-SA 4.0
- [File:Illuminations in Ebisu Garden Place.jpg](<https://commons.wikimedia.org/wiki/File:Illuminations_in_Ebisu_Garden_Place.jpg>) — CC0
- [File:Tokyo PA021562 (6225267998).jpg](<https://commons.wikimedia.org/wiki/File:Tokyo_PA021562_%286225267998%29.jpg>) — CC BY 2.0
- [File:Tokyo PA021568 (6225268782).jpg](<https://commons.wikimedia.org/wiki/File:Tokyo_PA021568_%286225268782%29.jpg>) — CC BY 2.0

#### 東京都写真美術館（6件）

- [File:Tokyo Metropolitan Museum of Photography entrance 2011 January.jpg](<https://commons.wikimedia.org/wiki/File:Tokyo_Metropolitan_Museum_of_Photography_entrance_2011_January.jpg>) — CC BY-SA 3.0
- [File:Syabi1.jpeg](<https://commons.wikimedia.org/wiki/File:Syabi1.jpeg>) — CC BY-SA 3.0
- [File:Syabi2.jpeg](<https://commons.wikimedia.org/wiki/File:Syabi2.jpeg>) — CC BY-SA 3.0
- [File:東京都写真美術館.jpg](<https://commons.wikimedia.org/wiki/File:%E6%9D%B1%E4%BA%AC%E9%83%BD%E5%86%99%E7%9C%9F%E7%BE%8E%E8%A1%93%E9%A4%A8.jpg>) — CC0
- [File:Tokyo-Metropolitan-Museum-of-Photography-01.jpg](<https://commons.wikimedia.org/wiki/File:Tokyo-Metropolitan-Museum-of-Photography-01.jpg>) — CC BY-SA 3.0
- [File:Tokyo Metropolitan Museum of Photography - Jan 8, 2014.jpg](<https://commons.wikimedia.org/wiki/File:Tokyo_Metropolitan_Museum_of_Photography_-_Jan_8%2C_2014.jpg>) — CC BY 2.0

#### グラススクエア・シネマ・テラス（6件）

- [File:Yebisu Garden Place GLASS SQUARE 2015.jpg](<https://commons.wikimedia.org/wiki/File:Yebisu_Garden_Place_GLASS_SQUARE_2015.jpg>) — CC BY-SA 4.0
- [File:GLASS SQUARE Restaurants 201912.jpg](<https://commons.wikimedia.org/wiki/File:GLASS_SQUARE_Restaurants_201912.jpg>) — CC BY 4.0
- [File:Yebisu Garden Cinema.jpg](<https://commons.wikimedia.org/wiki/File:Yebisu_Garden_Cinema.jpg>) — CC BY-SA 3.0
- [File:Yebisu Garden Cinema Entrance 201912.jpg](<https://commons.wikimedia.org/wiki/File:Yebisu_Garden_Cinema_Entrance_201912.jpg>) — CC BY 4.0
- [File:Yebisu Garden Terrace 1.jpg](<https://commons.wikimedia.org/wiki/File:Yebisu_Garden_Terrace_1.jpg>) — CC BY-SA 3.0
- [File:Around Yebisu Garden Place 2.jpg](<https://commons.wikimedia.org/wiki/File:Around_Yebisu_Garden_Place_2.jpg>) — CC0

#### ウェスティン・タワー・背景ビル（8件）

- [File:WestinHotelTokyo.JPG](<https://commons.wikimedia.org/wiki/File:WestinHotelTokyo.JPG>) — CC BY-SA 3.0
- [File:TheWestinTokyo2.JPG](<https://commons.wikimedia.org/wiki/File:TheWestinTokyo2.JPG>) — CC BY-SA 3.0
- [File:Yebisu Garden Place from south.JPG](<https://commons.wikimedia.org/wiki/File:Yebisu_Garden_Place_from_south.JPG>) — CC BY-SA 3.0
- [File:Yebisu Garden Place Tower.jpg](<https://commons.wikimedia.org/wiki/File:Yebisu_Garden_Place_Tower.jpg>) — CC BY-SA 3.0
- [File:Yebisu Garden Place Tower 2012.jpg](<https://commons.wikimedia.org/wiki/File:Yebisu_Garden_Place_Tower_2012.jpg>) — CC BY-SA 3.0
- [File:Yebisu-Garden-Place-Tower-Tokyo-Japan.jpg](<https://commons.wikimedia.org/wiki/File:Yebisu-Garden-Place-Tower-Tokyo-Japan.jpg>) — CC BY 4.0
- [File:Ebisu-Tokyo---2024-08-28 044.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu-Tokyo---2024-08-28_044.jpg>) — CC BY 4.0
- [File:Ebisu-Tokyo---2024-08-28 046.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu-Tokyo---2024-08-28_046.jpg>) — CC BY 4.0

#### その他（北入口・ツリー・周辺）（9件）

- [File:Yebisu Garden Place.jpg](<https://commons.wikimedia.org/wiki/File:Yebisu_Garden_Place.jpg>) — CC0
- [File:Ebisu Garden Place (9044396223).jpg](<https://commons.wikimedia.org/wiki/File:Ebisu_Garden_Place_%289044396223%29.jpg>) — CC BY 2.0
- [File:Night view of Tokyo Ebisu Garden - panoramio.jpg](<https://commons.wikimedia.org/wiki/File:Night_view_of_Tokyo_Ebisu_Garden_-_panoramio.jpg>) — CC BY 3.0
- [File:Christmas tree at Yebisu Garden Place, Tokyo - Nov 2, 2011.jpg](<https://commons.wikimedia.org/wiki/File:Christmas_tree_at_Yebisu_Garden_Place%2C_Tokyo_-_Nov_2%2C_2011.jpg>) — CC BY 2.0
- [File:X'mas Tree (11367808683).jpg](<https://commons.wikimedia.org/wiki/File:X%27mas_Tree_%2811367808683%29.jpg>) — CC BY 2.0
- [File:Around Yebisu Garden Place.jpg](<https://commons.wikimedia.org/wiki/File:Around_Yebisu_Garden_Place.jpg>) — CC0
- [File:Signboards in Yebisu Garden Place.jpg](<https://commons.wikimedia.org/wiki/File:Signboards_in_Yebisu_Garden_Place.jpg>) — CC BY 2.0
- [File:Ebisu Garden Place near the Yamanote line.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu_Garden_Place_near_the_Yamanote_line.jpg>) — CC0
- [File:Ebisu Garden Place near the Yamanote line 3.jpg](<https://commons.wikimedia.org/wiki/File:Ebisu_Garden_Place_near_the_Yamanote_line_3.jpg>) — CC0


## 6. 次の調査課題

1. **北入口ゲートと時計塔の近接**: 現状の参考画像では正面ディテールが不足。公式アクセス写真・追加の動画フレームで、門柱・車寄せ・時計塔の意匠を確認する。
2. **B1アーケードと店先の正面**: 夜のH1eKフレームはあるが、昼のAIUZOフレームで各店先の位置・色・看板の大きさを照合する。
3. **サッポロ広場の噴水・彫刻の有無**: 現在の3Dの円形噴水は参考画像では確認できないため、別の写真・公式マップで再確認する。実物に合わせて噴水を撤去・変更するかは要判断。
4. **大屋根の正確な形状**: 屋根の長さ・幅・アーチ断面・開口の位置を、曇天の中央シートと夜の写真から推定し、現在のB1全体を覆う形との差分を整理する。
5. **Mapillaryなどの街路画像**: APIトークンが用意できれば、ストリートビューに近い角度の写真を追加できる。今回は公式・Wikimedia・YouTubeフレームで代用した。
6. **現地の最新情報**: 参考画像には2014〜2026年のものが混在している（特にサッポロビールステーション周辺の改修・三越撤退など）。基本的には公式2026情報と2025〜2026年の動画・写真を優先し、古い写真は「形の参考」に限定する。
