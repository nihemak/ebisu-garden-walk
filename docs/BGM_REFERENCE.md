# docs/BGM_REFERENCE.md — BGM の定番キャロル化・音のデフォルト OFF（2026-12-20・R8.2 時点の記録）

> **注（R8.3〜R8.5 で更新）**: この文書は R8.2 時点の記録です。R8.3 で「音は既定 ON（控えめな音量）」「BGM は場所ごとの固定割り当て＋4.5 秒クロスフェード」「スレイベル廃止・環境音のピンク／ブラウン化・ローパスでシャー対策」「オート散策モード追加」に変更しました。R8.4 で音楽モード（BGMプレイリスト）・オート散策＋プレイリスト・Pointer Lock 非取得を追加し、R8.5 で場所ごとの BGM を定番 4 曲（もろびとこぞりて／ジングル・ベル／きよしこの夜／We Wish You a Merry Christmas）に絞り、全 10 曲を複数パスで約 2 分 40 秒〜3 分 26 秒へ延長して、音楽モードに「定番4曲／すべての曲（10曲）」タブを追加しました。最新の仕様は [`docs/R8_5_REFERENCE.md`](./R8_5_REFERENCE.md) を参照してください。曲のライセンス・出典・パブリックドメイン調査はこの文書の内容を引き続き使っています。

## 1. 背景と決定

- R8.1 の公開後、ユーザーから「音はデフォルト OFF だと親切（大音量で流れてしまった）」「今のオリジナル BGM も良いがクリスマス感はそこまでなさそう。定番のクリスマスメロディーで自由に使えるものを調べてほしい」との要望があった。
- 調査の結果、パブリックドメインの定番クリスマス・キャロルが多数見つかったため、次の方針を確定した（ユーザー確認済み）。
  - **既存のオリジナル BGM は削除**し、パブリックドメインの定番キャロル 10 曲に置き換える
  - 10 曲は **1 つのプレイリストとして順番に巡回**し、散策中に全部を聴けるようにする
  - **音は既定で OFF（ミュート）** とし、全体音量の既定値も 80% → 50% に下げる
  - 環境音 4 レイヤー・足音・時計塔の鐘・iOS 向け音声アンロックは維持する

---

## 2. パブリックドメインの定番キャロル調査

### 2.1 採用した 10 曲（プレイリスト順）

| # | 表示名 | 英語名 | 作曲・出典 | パブリックドメインの根拠・メモ |
|---:|---|---|---|---|
| 1 | もろびとこぞりて | Joy to the World | 曲: Lowell Mason 編（1839、Handel の主題による）／詞: Isaac Watts（1719） | 19 世紀以前の讃美歌。メロディ・詞ともにパブリックドメイン |
| 2 | ジングル・ベル | Jingle Bells | James Lord Pierpont（1857） | 1857 年発表。パブリックドメイン |
| 3 | もみの木 | O Christmas Tree (O Tannenbaum) | ドイツの伝統曲（歌詞 1824 年） | 伝統的な民謡。パブリックドメイン |
| 4 | 神の御子は今宵しも | O Come, All Ye Faithful (Adeste Fideles) | 17 世紀のラテン語カロル（John Francis Wade に帰属、1740 年代） | 18 世紀以前の讃美歌。パブリックドメイン |
| 5 | Carol of the Bells | Carol of the Bells (Shchedryk) | Mykola Leontovych の旋律（1904〜1916 年） | メロディはパブリックドメイン。**1936 年の Peter Wilhousky の英語詞・編曲は使わない**（メロディのみのインストゥルメンタル） |
| 6 | きよしこの夜 | Silent Night | 曲: Franz Xaver Gruber（1818）／詞: Joseph Mohr（1816） | 19 世紀初頭の讃美歌。パブリックドメイン |
| 7 | The First Noel | The First Noel | イングランドの伝統曲（1823 年刊） | 伝統的なキャロル。パブリックドメイン |
| 8 | Hark! The Herald Angels Sing | Hark! The Herald Angels Sing | 曲: Felix Mendelssohn（1840）／詞: Charles Wesley（1739） | 19 世紀の讃美歌。パブリックドメイン |
| 9 | We Wish You a Merry Christmas | We Wish You a Merry Christmas | イングランドの伝統曲（16〜18 世紀頃） | 伝統的なキャロル。パブリックドメイン |
| 10 | オー・ホーリー・ナイト | O Holy Night (Cantique de Noël) | Adolphe Adam（1847） | 19 世紀のフランスのカロル。メロディはパブリックドメイン（インストゥルメンタル） |

### 2.2 使わなかった定番曲（20 世紀以降の著作物）

「赤鼻のトナカイ（Rudolph the Red-Nosed Reindeer, 1949）」「サンタが街にやってくる（Santa Claus Is Comin' to Town, 1934）」「ホワイト・クリスマス（White Christmas, 1942）」「ウィンター・ワンダーランド（1934）」「レット・イット・スノー（1945）」「リトル・ドラマー・ボーイ（1941）」「クリスマス・ソング（1945）」「そりすべり（Sleigh Ride, 1948）」「ラスト・クリスマス（1984）」「メリー・クリスマス（All I Want for Christmas Is You, 1994）」「Mary, Did You Know?（1991）」などは、定番でも著作権が残っているため使用していない。

### 2.3 権利の扱い

- 使うのは **楽曲のメロディ（パブリックドメイン）だけ**。和音・伴奏・ボイシング・テンポ・音色・アルペジオはすべて自前で作ったオリジナル編曲で、既存の録音・既存の編曲・楽譜の編曲・歌詞（日本語詞・英語詞とも）は使っていない。
- 特に **Carol of the Bells** は Mykola Leontovych のメロディのみを使い、Peter Wilhousky（1936）の英語詞・編曲や、既存の合唱・オーケストラ編曲は流用していない。
- **O Holy Night** も旋律のみのインストゥルメンタルで、英語詞（John Sullivan Dwight, 1855）・フランス語詞（Placide Cappeau, 1847）は使っていない。
- 権利期間は国によって異なる（日本は作者の没後 70 年が原則、米国は 1930 年以前の公表作品がパブリックドメイン等）。上記はいずれも 19 世紀以前〜20 世紀初頭の作曲家・伝統曲で、法的助言ではない点に留意。出典は下記。
  - Wikipedia「List of Christmas carols」<https://en.wikipedia.org/wiki/List_of_Christmas_carols>
  - Wikipedia「O Holy Night」<https://en.wikipedia.org/wiki/O_Holy_Night>（1847 年 Adolphe Adam、詞 Placide Cappeau）
  - Wikipedia「Carol of the Bells」<https://en.wikipedia.org/wiki/Carol_of_the_Bells>（旋律 Mykola Leontovych 1904–1916、1936 年の Wilhousky の英語詞・編曲に権利がある旨）
  - 各曲のページ（Silent Night、O Come, All Ye Faithful、O Tannenbaum、Jingle Bells、The First Noel、We Wish You a Merry Christmas、Hark! The Herald Angels Sing、Joy to the World）
- 参照した音符・楽典の事実確認として Wikipedia の公開楽譜（LilyPond）や ABC notation の伝統曲データを参照したが、リポジトリには取り込んでいない。実行時に外部 URL は読まない。

---

## 3. 実装内容

### 3.1 曲データ（`src/audio/carols.ts`）

- `Carol` インターフェース: `id` / `title` / `titleEn` / `credit` / `tempo` / `stepsPerBar` / `melody` / `chords`。
- メロディは 8 分音符グリッドの MIDI ノート番号配列（`null` は休符・保持）。`stepsPerBar` は 4（2/4）、6（3/4・6/8）、8（4/4）で、`melody.length` は必ず `stepsPerBar` の倍数。
- `makeChord(root, quality)` がルート音と品質（`maj` / `min` / `dom7` など）からパッド用ボイシングとアルペジオ用の音を生成する。既存の BGM と同じく低めのルート音（C3〜D3 付近）を使う。
- `CAROLS` 配列の順番がそのままプレイリスト順（上記 10 曲）。`getCarolByIndex` で巡回する。

### 3.2 プレイリスト再生（`src/audio/audio.ts`）

- 既存のオリジナル曲（`MELODY` / `CHORDS`）と単一ループのスケジューラを削除した。
- `AudioEngine.scheduleBgm()` を、曲ごとの拍子・テンポ・メロディ・コードで再生する汎用スケジューラへ置き換えた。
  - 曲が終わると `playlistIndex` を進め、次の曲の先頭から続けて再生する（10 曲を約 4 分で一巡）。
  - ゾーンごとの編成（`festive` / `promenade` / `gallery` / `musicbox` / `lobby`）と音色ヘルパー（パッド・ベース・ベル・スレイベル・スパークル）は維持し、同じプレイリストでも場所によって表情が変わるようにした。
  - 再生中の曲名を `getLevels().bgmTitle` / `bgmTuneId` / `bgmPlaylistIndex` / `bgmPlaylistLength` と `currentBgmTitle` ゲッターで取得できる。
- ミュート中は BGM の新しい音を予約しない（`update()` で `!this.muted` のときだけ `scheduleBgm()`）。ミュート解除時・タブ復帰時・フォーカス復帰時は `syncSchedule()` で予約時刻を現在時刻へ合わせ、音が連打されないようにした。
- 環境音 4 レイヤー・足音・時計塔の鐘・iOS 向けの `unlock()` / Audio Session / 状態監視（R8.1）はそのまま維持する。

### 3.3 音のデフォルト OFF と音量（`src/main.ts`・`index.html`・`src/style.css`）

- `DEFAULT_SETTINGS` を **`muted: true`（音 OFF）**、`master: 0.5`（50%）、`bgm: 0.4`、`ambient: 0.7`、`sfx: 0.65` に変更した。
- 設定キーを `ebisu-walk-settings-v2` に変更し、旧 `ebisu-walk-settings-v1` が残っている場合は FOV・画質・時間帯などを引き継ぎつつ **`muted` だけ `true` にリセット**して v2 に保存する移行を入れた。
- タイトル画面のボタン列に **「音: OFF／ON」トグル**（`#btn-title-sound`）を追加した。タイトル画面の案内文と散策開始時のトーストにも、音がオフであることとオンにする方法（M キー／設定／右上の音ボタン）を表示する。
- HUD（タッチ端末の右上ボタン）と設定モーダルのミュートチェックも従来どおり連動する。設定スライダーの初期表示値も新しい既定値に合わせた。
- **再生中の曲名表示**: HUD 右下に `#bgm-label` を追加し、散策中かつ音がオンで写真モードでないときに「♪ 曲名」を表示する。曲が切り替わると自動で更新する（`updateBgmLabel()`）。

### 3.4 変更した主なファイル

- `src/audio/carols.ts`（新規） — 10 曲のメロディ・コード・テンポ・クレジット・`makeChord`
- `src/audio/audio.ts` — オリジナル曲を削除、複数曲プレイリストのスケジューラ、曲名ゲッター、ミュート中の予約停止
- `src/main.ts` — 既定設定（音 OFF・音量）、v1→v2 設定移行、タイトル音トグル、開始時トースト、HUD 曲名表示、デフォルト音量に合わせた更新
- `index.html`・`src/style.css` — 音トグルボタン、曲名ラベル、設定初期値、クレジットの音の説明
- `tests/carols.test.ts`（新規） — 曲データ・プレイリスト・コード生成の単体テスト
- `scripts/smoke.mjs`・`scripts/mobile-smoke.mjs` — 既定 OFF・音 ON 後の BGM 確認へ更新

---

## 4. 検証と確認

- `npm run verify`: **成功（exit 0）・約 5 分 37 秒**。証跡は `artifacts/verify-bgm.log`
- 単体テスト: `tests/layout.test.ts`（12 件）＋ `tests/interaction.test.ts`（5 件）＋ `tests/carols.test.ts`（6 件）＝ **23 / 23 成功**
- `npm run build`: 成功（dist **1.53MB・10 ファイル**、≤100MB）
- `npm run smoke`: **60 / 60 成功**（既定 OFF の確認、M キーで音 ON、BGM・環境音・足音の信号、ミュート・再開、設定の v2 保存。ヒーロー平均輝度は R8 と同等で基準内）
- `npm run smoke:mobile`: **28 / 28 成功**（既定 OFF・右上の音ボタンで音 ON・BGM と曲名表示・ミニマップ・スティック・見回し・地図・写真・ミュート）
- `npm run traverse`: **8 / 8 成功・81 / 81 ウェイポイント・124.1 秒**、必須ゾーン A〜G・訪問エリア 13 種・エラー 0 を維持
- `npm run budget`: 26 視点 × 高/中/低で **高 最大 456 コール／726,541 三角形、低 最大 229 コール／347,699 三角形**（R8 から変化なし）、テクスチャ概算 30.41MB、点光源 22、エラー 0
- 詳細な最終結果は `docs/FINAL_REPORT.md` 第 19 節に記載する。
- 実機確認（人間）:
  - タイトル画面で「音: OFF」であること、開始後に音が鳴らないこと
  - 「音: OFF」を押す／M キー／右上の音ボタンで音をオンにすると、BGM（定番キャロル）と環境音が鳴り、HUD に「♪ 曲名」が出ること
  - しばらく散策して曲が切り替わること、各ゾーンで編成が変わること
  - iPhone 実機での音声アンロック・音量・サイレントスイッチの確認
