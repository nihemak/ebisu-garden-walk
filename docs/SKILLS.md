# docs/SKILLS.md — スキル導入と運用

- 最終更新: 2026-12-18
- 目的: 実装担当 AI が使うスキルの入手元・固定コミット・導入方法・更新方法・注意点を残す
- 方針: **スキル本体はリポジトリにコミットしない**。`.opencode/skills/` に導入し、`.gitignore` で除外する。公開リポジトリにはこの文書と `scripts/install-skills.sh` だけを置く

---

## 1. 現在の導入状況（2026-12-18）

- 導入先: `.opencode/skills/`
- 登録: **21 スキル**（うち 3 件は一覧非表示）
- 一覧に表示されるプロジェクト導入分: **18 スキル**
- ライセンス控え: `.opencode/skills/.licenses/`（gitignore 済み）
- 合計サイズ: 約 15MB（ローカル環境のみ。リポジトリには含めない）

### 導入済み一覧

| 入手元 | 固定コミット | ライセンス | 導入したスキル | 備考 |
|---|---|---|---|---|
| [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) | `def2d5b2525bde4cfc1a4f4be33049f7a09c60c9` | MIT | `threejs-game-director`、`threejs-gameplay-systems`、`threejs-aaa-graphics-builder`、`threejs-aaa-vfx-builder`、`threejs-game-ui-designer`、`threejs-debug-profiler`、`threejs-qa-release` | 中核パック。入口は `threejs-game-director` |
| 同上（非表示） | 同上 | MIT | `threejs-3d-generator`、`threejs-image-generator`、`threejs-audio-generator` | 外部 API（Tripo / Gemini / ElevenLabs）依存のため `metadata.opencode/autoinvoke: false` で一覧から非表示。このプロジェクトでは使わない |
| [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | `70affc740b0922045f13f673e582c9605b3e7069` | Apache-2.0 | `audio-design`、`camera-systems`、`input-systems`、`level-design`、`performance-optimization`、`web-game-playtest` | 82 スキルから必要分だけ抜粋。FPS 向け `fps-shooter` などは入れない |
| [scottstts/Threejs-Awesome-Graphics-Agent-Skills](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills) | `9384ecd3073733427b21748eb07d10b288142392` | MIT | `threejs-procedural-architecture`、`threejs-lighting-and-gi`、`threejs-shadow-systems`、`threejs-exposure-color-grading` | 夜の街・建築・照明の専門スキル。28 スキル全体は入れない |
| [czlonkowski/blender-web-3d-skill](https://github.com/czlonkowski/blender-web-3d-skill) | `858762f1add7f1d9f5dcb1fb1d0b55f71906bf0d` | MIT | `blender-web-3d` | ヘッドレス Blender のモデリング・GLB 書き出し・Three.js 表示。ローカルの Blender 4.0.2 で要動作確認 |

### 任意で後から追加できるもの（未導入）

- 同じ scottstts コミットから: `threejs-bloom`、`threejs-temporal-stability`、`threejs-visual-validation`、`threejs-procedural-materials`、`threejs-procedural-geometry` など
- [maxliebscher/optimize-three](https://github.com/maxliebscher/optimize-three)（MIT、`58d87e7f330bd6be99c17ae641c2628914ceee8d`）: 実機 GPU での計測・画質調整・フレームペーシング
- 追加する場合は `scripts/install-skills.sh` のリストに足し、この文書の導入済み一覧を更新する

---

## 2. 導入方法（再インストール・更新）

### 前提

- `git`、`python3` が使えること
- GitHub に接続できること

### コマンド

```bash
bash scripts/install-skills.sh
```

- 各リポジトリを固定コミットで取得し、必要なスキルのフォルダだけを `.opencode/skills/<スキルID>/` にコピーする
- ライセンスファイルは `.opencode/skills/.licenses/` に保存する
- 3 つの API 依存スキルには、frontmatter の `metadata.opencode/autoinvoke: false` を自動で付ける
- 既存の `.opencode/skills/<スキルID>/` は上書きされる。ほかのスキルやファイルには触れない
- きれいに再導入したい場合は `.opencode/skills` を削除してから実行する:

```bash
rm -rf .opencode/skills
bash scripts/install-skills.sh
```

### 更新するとき

1. 新しいコミット SHA を確認する
2. `scripts/install-skills.sh` の `*_SHA` を書き換える（必要ならスキルのリストも更新）
3. `bash scripts/install-skills.sh` を実行する
4. 下の「確認」を実行する
5. この文書の「現在の導入状況」とコミットを更新し、変更をコミットする

### 確認コマンド

```bash
# 導入されたスキルの数（21 件）
find .opencode/skills -maxdepth 2 -name SKILL.md | wc -l

# 非表示にした 3 スキル
grep -rl "opencode/autoinvoke: false" .opencode/skills

# .gitignore で除外されていること
git check-ignore -v .opencode/skills/threejs-game-director/SKILL.md

# リポジトリに混入していないこと
git status --short
```

- OpenCode はプロジェクトの `.opencode/skills/` を自動で探索する
- 導入・更新後は新しいセッションを開くか、OpenCode の再読み込み（`/reload` など）を行う
- 一覧に `threejs-game-director` などの中核スキルが表示され、API 依存の 3 スキルは表示されないことを確認する

---

## 3. 使い方・運用ルール

- **入口は `threejs-game-director`**。必要な専門スキルをフェーズに応じて読み込む（全部を一度に読み込まない）
- スキルは任意の道具であり、**`SPEC.md` と `docs/` が最優先**。食い違う場合は SPEC に従い、理由を `docs/PROGRESS.md` に記録する
- スキル本体（`.opencode/skills/`）は公開リポジトリにコミットしない。共有・配布する場合も第三者のスキルを同梱しない
- API 依存の非表示スキル（`threejs-3d-generator` / `threejs-image-generator` / `threejs-audio-generator`）は、外部サービス利用が禁止の本プロジェクトでは使わない
- `blender-web-3d` は Blender 4.x/5.x 対応をうたっているが、この環境は **Blender 4.0.2 (aarch64)**。M1/M2 で実際に動かして確認し、合わない部分は参考資料として使い、`SPEC.md` の Blender 制約に従う
- ライセンスは MIT / Apache-2.0 のみ。ライセンス控えは `.opencode/skills/.licenses/` に置いてある

### フェーズとの対応目安

| フェーズ | 使うスキルの例 |
|---|---|
| 縦切り・操作 | `threejs-game-director`、`threejs-gameplay-systems`、`input-systems`、`camera-systems` |
| 見た目・建築・夜景 | `threejs-aaa-graphics-builder`、`threejs-aaa-vfx-builder`、`threejs-procedural-architecture`、`threejs-lighting-and-gi`、`threejs-shadow-systems`、`threejs-exposure-color-grading` |
| UI・デバッグ・QA | `threejs-game-ui-designer`、`threejs-debug-profiler`、`threejs-qa-release`、`web-game-playtest`、`performance-optimization` |
| 音 | `audio-design` |
| ルート・空間設計 | `level-design` |
| Blender 素材 | `blender-web-3d` |

---

## 4. 注意点

- スキルは第三者による文書・コードであり、内容の正確さを保証するものではない。**最終判断は SPEC と検証にもとづく**
- スキル内のスクリプトやテンプレートを実行する場合は、ライセンスと依存関係を確認する
- スキルの自動更新は行わない。必ず固定コミットを使い、更新時はこの文書と `scripts/install-skills.sh` をセットで更新する
