# docs/R8_5_REFERENCE.md — 定番4曲をメインに・全10曲を複数パスで約2分40秒〜3分26秒に拡張・「定番4曲／すべての曲」タブ（2026-12-21）

> **注（R8.5 で更新）**: R8.4 の音楽モード（BGMプレイリスト）・オート散策＋プレイリスト・Pointer Lock 非取得はそのまま維持し、本項の「定番4曲をメイン」「曲の長さ拡張」「プレイリストタブ」を追加しました。R8.4 の仕様は [`docs/R8_4_REFERENCE.md`](./R8_4_REFERENCE.md) を参照してください。
>
> **注（R8.6 質感試作）**: 見た目の質感試作Aとして、坂道・大屋根の PBR 化と専用ガラスシェーダー、露出調整を行いました。音・曲・操作性は R8.5 のままです。詳細は [`docs/R8_6_REFERENCE.md`](./R8_6_REFERENCE.md) を参照してください。

## 1. 背景と決定

- R8.4 の公開後、ユーザーから次のフィードバックがあった。
  - 「BGM はこの 4 曲が割とポピュラーな気がする。耳に残りやすい。この 4 曲に絞るのはどうかな。もう少しそれぞれ長くして。」
    - もろびとこぞりて（Joy to the World）
    - ジングル・ベル（Jingle Bells）
    - きよしこの夜（Silent Night）
    - We Wish You a Merry Christmas
  - 「他の曲も残して選択できるようにしても良いけど。」
  - 曲の長さについて「それぞれの曲ってこんなに短い曲なんですか？」との質問があり、原曲のフルコーラスではなく 1 ブロックのループだったことを説明。次の確認を得た。
    - 定番 4 曲は **約 3〜3.5 分/曲**（複数パスで構成を変化させる）
    - **他の 6 曲もすべて約 2.5〜3 分**に伸ばす
- 方針:
  1. 通常の散策・オート散策の **場所ごとの BGM は定番 4 曲だけを割り当てて使い回す**。
  2. 他の 6 曲は削除せず、**音楽モードの「すべての曲（10曲）」タブから選んで聴ける**ように残す。
  3. **全 10 曲を複数パス化**し、パスごとに伴奏の密度・オクターブ・アルペジオを変えて約 2 分 40 秒〜3 分 26 秒の長さにする。
  4. 音楽モードに **「定番4曲」（既定）／「すべての曲（10曲）」タブ**を追加し、前へ／次へ・自動送り・「オート散策で聴く」の曲順コレクションをタブに合わせる。

---

## 2. 定番 4 曲と場所ごとの割り当て

### 2.1 定番 4 曲（`CORE_CAROL_IDS`・この順）

| 順 | 曲 | 英語名 | 曲 ID | パス数 | 長さの目安（秒） |
|---:|---|---|---|---:|---:|
| 1 | もろびとこぞりて | Joy to the World | `joy-to-the-world` | 8 | 196.9 秒（約3分17秒） |
| 2 | ジングル・ベル | Jingle Bells | `jingle-bells` | 8 | 174.5 秒（約2分55秒） |
| 3 | きよしこの夜 | Silent Night | `silent-night` | 6 | 190.6 秒（約3分11秒） |
| 4 | We Wish You a Merry Christmas | We Wish You a Merry Christmas | `we-wish-you-a-merry-christmas` | 6 | 205.7 秒（約3分26秒） |

- 4 曲合計で約 12 分 48 秒。定番 4 曲タブの自動送りはこの 4 曲を繰り返す。
- 残りの 6 曲（もみの木／神の御子は今宵しも／Carol of the Bells／The First Noel／Hark! The Herald Angels Sing／オー・ホーリー・ナイト）も削除せず、「すべての曲（10曲）」タブから選べる。

### 2.2 場所ごとの割り当て（`AREA_CAROL_IDS`・`ZONE_FALLBACK_CAROL`）

| 場所（エリア名） | Zone | 曲 |
|---|---|---|
| 北入口・横断歩道 | A | もろびとこぞりて |
| JR線路沿いプロムナード | A | もろびとこぞりて |
| エントランスパビリオン | A | もろびとこぞりて |
| 時計広場 | B | We Wish You a Merry Christmas |
| サッポロ広場 | C | ジングル・ベル |
| 坂道のプロムナード | D | きよしこの夜 |
| センター広場 | E | We Wish You a Merry Christmas |
| プラタナス通り | F | きよしこの夜 |
| ザ・ガーデンホール前 | F | もろびとこぞりて |
| 東京都写真美術館・BRICK END前 | F | ジングル・ベル |
| シャトー広場 | F | We Wish You a Merry Christmas |
| タワー1階 公共ロビー | G | きよしこの夜 |

- ゾーンのフォールバック（未知のエリア名）: A もろびとこぞりて／B We Wish You a Merry Christmas／C ジングル・ベル／D きよしこの夜／E We Wish You a Merry Christmas／F きよしこの夜／G きよしこの夜。
- ゾーンごとのアレンジ（`festive` / `promenade` / `gallery` / `musicbox` / `lobby`）は R8.4 のまま維持する。同じ曲でも場所で表情が変わる。
- オート散策ルート（92 ウェイポイント）はゾーン A〜G を通り、**定番 4 曲すべての場所を通過する**（もろびとこぞりて: A・F、ジングル・ベル: C・F、きよしこの夜: D・F・G、We Wish You a Merry Christmas: B・E・F）。

---

## 3. 曲の長さと複数パス編曲

- 各曲に `passes`（パス数）を追加した。全 10 曲が 5〜8 パスを持つ。
- `scheduleBgmChannel()` はパス番号に応じて伴奏の密度を変える。
  - 1 パス目（`intro`）: パッド＋やわらかい一層のメロディ＋小節頭のベースだけの疎な導入
  - 中間パス（`normal` ／ 3 パスごとに `full`）: ベースの追加・オクターブ重ね・アルペジオ／きらめきを入れる
  - `full`: 旋律に 1 オクターブ下を重ね、アルペジオの合いの手を足して厚くする
  - 最終パス（`outro`）: 導入と同じく疎な伴奏に戻して締める
- パス数と長さの目安:

| 曲 | パス数 | 長さ |
|---|---:|---:|
| もろびとこぞりて | 8 | 約3分17秒 |
| ジングル・ベル | 8 | 約2分55秒 |
| もみの木 | 5 | 約2分51秒 |
| 神の御子は今宵しも | 7 | 約2分52秒 |
| Carol of the Bells | 7 | 約2分52秒 |
| きよしこの夜 | 6 | 約3分11秒 |
| The First Noel | 5 | 約3分 |
| Hark! The Herald Angels Sing | 7 | 約2分40秒 |
| We Wish You a Merry Christmas | 6 | 約3分26秒 |
| オー・ホーリー・ナイト | 7 | 約2分54秒 |

- 全 10 曲合計で約 29 分 57 秒、定番 4 曲合計で約 12 分 48 秒。
- 曲データは従来どおりパブリックドメインのメロディのみを使い、和音・伴奏・音色・パス構成は自前のオリジナル編曲。
- 長さの計算は `carolDurationSeconds(carol)` が `1 ループの秒数 × passes` を返し、表示は `formatDurationJa(seconds)` が「約3分17秒」「約35秒」「約2分」の形式にする。

---

## 4. 音楽モードのタブとプレイリストコレクション

- 音楽モード（`#music-screen`）にタブを追加した（`role="tablist"` / `role="tab"`）。
  - **定番4曲**（`#music-tab-core`・既定）: 定番 4 曲だけの一覧
  - **すべての曲（10曲）**（`#music-tab-all`）: 全 10 曲の一覧
- タブを切り替えると曲一覧を作り直し、`AudioEngine.setPlaylistCollection(ids)` で曲順コレクションを設定する。
  - 定番 4 曲タブの「前の曲」「次の曲」、曲終わりからの自動送りは定番 4 曲の中を循環する。
  - すべての曲タブでは 10 曲の中を循環する。
  - プレイリスト再生中に現在の曲が切り替え先のコレクションに含まれない場合は、切り替え先の先頭曲へ移る（例: オー・ホーリー・ナイト再生中に定番 4 曲タブへ切り替えると もろびとこぞりて へ）。
- 音楽モードを開いた直後は **定番 4 曲タブを既定表示** にする（タイトルから開いた場合）。前回の選択曲が定番 4 曲に含まれていればその曲、含まれていなければ「もろびとこぞりて」から始める。
- 一時停止メニューや HUD の「BGM一覧」からオーバーレイで開いた場合は、現在のプレイリストコレクションに合わせたタブ（4 曲なら定番 4 曲、10 曲ならすべての曲）を表示する。
- 曲一覧の各行は曲番号・和文曲名・英語名＋クレジット・長さ（`約3分17秒` など）を表示する。再生中の行は `aria-current="true"` でハイライトする。
- 「オート散策で聴く」は表示中のタブの曲順コレクションを引き継ぐ。
  - タイトルから: `startGame(true, { playlistTrackId, playlistIds })`
  - 一時停止から: `audio.setPlaylistCollection(ids)` → `audio.setPlaybackMode('playlist', trackId)` → `resumeGame()`
  - 散策中（オーバーレイ）: `audio.setPlaylistCollection(ids)` → `audio.setPlaybackMode('playlist', trackId)` → `setAutoMode(true)`
- `AudioEngine` の追加・変更:
  - `bgmSlots` の各チャンネルに `pass` を追加し、パス数を `carol.passes ?? 1` とした。
  - `playlistIds`（既定は `[...CORE_CAROL_IDS]`）を保持し、`setPlaylistCollection(ids)` で重複・未知 ID を除いて設定する。`restart()` で `[...CORE_CAROL_IDS]` に戻す。
  - `nextTrack()` / `prevTrack()` / プレイリスト自動送りは `playlistIds` 内で隣の曲を選ぶ。
  - `get playlistTrackIds()`（コピー）と `getAudioLevels()` の `bgmPlaylistLength` を現在のコレクション長にする（`bgmPlaylistIndex` もコレクション内の位置）。
  - 場所連動モード（`area`）では定番 4 曲の割り当て曲を最後のパスまで再生してループする。
  - プレイリスト再生（`playlist`）では最後のパスが終わるとコレクション内の次の曲へ 4.5 秒クロスフェードで進む（1 曲リピート時は同曲をパス 0 から繰り返す）。

---

## 5. 変更した主なファイル

- `src/audio/carols.ts` — `passes` フィールドと全 10 曲のパス数、`CORE_CAROL_IDS`、定番 4 曲の `AREA_CAROL_IDS` / `ZONE_FALLBACK_CAROL`、`carolDurationSeconds` のパス数対応、`formatDurationJa` 追加
- `src/audio/audio.ts` — BGM チャンネルの `pass` とパス別アレンジ、`playlistIds` / `setPlaylistCollection` / `playlistTrackIds`、`nextTrack` / `prevTrack` / 自動送りのコレクション対応、`bgmPlaylistIndex` / `bgmPlaylistLength` のコレクション対応
- `index.html` — 音楽モードのタブ（`#music-tab-core` / `#music-tab-all`）と説明文、クレジットの音表記
- `src/style.css` — タブのスタイル（`.music-tabs` / `.music-tab` / `.music-tab.active`）
- `src/main.ts` — 音楽タブの状態（`musicTab`）・`playlistIdsForTab`・`buildMusicList` のタブ対応・`setMusicTab`・`formatDurationJa` 表示・`startGame` の `playlistIds` オプション・`getAudioLevels` / `startMusicListening` / `btnMusicAuto` のコレクション引き継ぎ
- `tests/carols.test.ts` — 定番 4 曲の順序・残り 6 曲・場所割り当てが定番 4 曲のみ・パス数込みの長さと分秒表記のテスト（8 件のまま）
- `tests/autotour.test.ts` — ルートがゾーン A〜G と定番 4 曲すべての場所を通るテストへ更新
- `scripts/smoke.mjs` — 既定タブ・4 曲表示・分秒表記・すべての曲タブ・定番外の曲選択・開き直しの既定タブ・「すべての曲」コレクションを引き継ぐオート散策＋プレイリストの検証を追加（76 項目）
- `scripts/mobile-smoke.mjs` — 既定の定番 4 曲表示・タブ切替・曲選択の検証を追加（33 項目）

---

## 6. 検証と確認

- `npm run verify`: **成功（exit 0）・約 6 分 05 秒**。証跡は `artifacts/verify-r8_5.log`
- 単体テスト: `tests/layout.test.ts`（12 件）＋ `tests/interaction.test.ts`（5 件）＋ `tests/carols.test.ts`（8 件）＋ `tests/autotour.test.ts`（5 件）＝ **30 / 30 成功**
- `npm run build`: 成功（dist **1.55MB・10 ファイル**、≤100MB）
- `npm run smoke`: **76 / 76 成功**（音楽モードの既定が「定番4曲」タブ・4 曲表示・`bgmPlaylistLength=4`、分秒表記「約3分17秒・全8パス」、「すべての曲（10曲）」タブで 10 曲・`bgmPlaylistLength=10`、オー・ホーリー・ナイト選択、次へ／前へ、一時停止／再生、1 曲リピート、開き直しで既定タブへ戻る、「すべての曲」コレクションを引き継ぐオート散策＋プレイリスト、HUD ミニプレイヤー、手動解除後もプレイリスト継続、通常オート散策の Pointer Lock なし、既定 ON・v3 設定保存・夜の明るさ・エラー 0）
- `npm run smoke:mobile`: **33 / 33 成功**（タッチでの音楽モード開閉、既定の「定番4曲」表示、「すべての曲（10曲）」タブ切替、オー・ホーリー・ナイト選択、タイトル復帰と音停止、既定 ON、BGM（定番 4 曲コレクション）、曲名表示、ミニマップ・スティック・見回し・地図・写真・ミュート・横向き配置・エラー 0）
- `npm run traverse`: **8 / 8 成功・81 / 81 ウェイポイント・124 秒**、必須ゾーン A〜G・訪問エリア 13 種・エラー 0
- `npm run budget`: 高 最大 **456 コール／726,541 三角形**、中 **456／726,541**、低 最大 **229 コール／347,699 三角形**（いずれも north_gate）、テクスチャ概算 30.41MB、点光源 22、エラー 0
- 追加確認（ヘッドレス）:
  - 音楽モードのスクリーンショット（デスクトップ 1280×860 とモバイル 390×844、`/tmp/opencode/music-r85-desktop.png`・`/tmp/opencode/music-r85-mobile.png`、リポジトリ外）で、「定番4曲」タブ・4 曲の一覧・分秒表記・再生中表示・モバイルの縦並びレイアウトを確認した。
  - 曲の長さは第 3 節の表のとおり（もろびとこぞりて 196.9 秒・ジングル・ベル 174.5 秒・きよしこの夜 190.6 秒・We Wish You a Merry Christmas 205.7 秒。他の 6 曲も 160.0〜180.0 秒）。
- 実機（PC・iPhone）での確認:
  - パスごとのアレンジ変化（導入→通常→フル→アウトロ）の聞こえ方と約 2 分 40 秒〜3 分 26 秒の長さの体感
  - 曲の終わりから次の曲への自動送り（4.5 秒クロスフェード）と 1 曲リピート
  - 「定番4曲」／「すべての曲（10曲）」タブの切り替えと、オート散策＋プレイリストへの引き継ぎ
