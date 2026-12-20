# 公開・デプロイ手順（GitHub Pages）

- 公開 URL: <https://nihemak.github.io/ebisu-garden-walk/>
- リポジトリ: <https://github.com/nihemak/ebisu-garden-walk>
- 方式: GitHub Actions でビルドした `dist/` を公式の GitHub Pages（Actions デプロイ）で配信する。`dist/` はコミット・push しない（`.gitignore` 済み）。

## 仕組み

- `.github/workflows/deploy.yml` が `main` への push と手動実行（`workflow_dispatch`）で動く。
- ビルドジョブ: Node 22（`.node-version`）で `npm ci` → `npm run typecheck` → `npm test` → `npm run build` を実行し、`dist/` を Pages 用アーティファクトとしてアップロードする。
- 配信ジョブ: `github-pages` 環境へ `actions/deploy-pages` で公開する。
- Playwright を使う `smoke` / `traverse` / `budget` は重いのでデプロイ用ワークフローには含めず、手元の `npm run verify` で行う。
- `vite.config.ts` は `base: './'` のため、サブパス（`/ebisu-garden-walk/`）配信でもアセットと GLB が相対パスで解決される。実行時の外部リクエストはない。

## 初回セットアップ（完了済みの記録）

1. GitHub に公開リポジトリ `nihemak/ebisu-garden-walk` を作成した（無料の GitHub Pages は公開リポジトリが対象）。
2. ローカルのリモートを SSH で登録し、`main` とタグ `m0`〜`r8` を push する。

   ```bash
   git remote add origin git@github.com:nihemak/ebisu-garden-walk.git
   git push -u origin main
   git push origin --tags
   ```

3. リポジトリの Settings → Pages → Build and deployment → Source を **GitHub Actions** にする。初回は `actions/configure-pages` の `enablement: true` で自動有効化を試したが、`GITHUB_TOKEN` では Pages サイトを作成できず `Resource not accessible by integration` で失敗したため、この手動設定が必要（自動化する場合は Pages 作成権限のある PAT が必要）。
4. Actions タブの「Deploy to GitHub Pages」が成功すると <https://nihemak.github.io/ebisu-garden-walk/> で閲覧できる。

## 更新のしかた

```bash
npm run verify   # 手元で型チェック・単体テスト・ビルド・スモーク・踏破・予算を確認
git add -A
git commit -m "変更内容"
git push origin main
```

push 後に Actions が自動で再ビルド・再デプロイする。タグを増やす場合は `git tag -a r9 -m "..."` のあと `git push origin --tags`。

### 公開確認（2026-12-20）

- Settings → Pages で Source を「GitHub Actions」に設定後、Actions が成功し <https://nihemak.github.io/ebisu-garden-walk/> が HTTP 200 で公開された。
- ワークフローの各アクションは最新メジャー（`actions/checkout@v7`・`actions/setup-node@v7`・`actions/configure-pages@v6`・`actions/upload-pages-artifact@v5`・`actions/deploy-pages@v5`）に更新し、Node 20 非推奨の警告も解消した。
- 公開 URL を実ブラウザ（ヘッドレス Chromium）で開き、タイトル画面・散策開始・HUD・前進を確認。リクエスト 10 件（HTML・JS・CSS・GLB 7 種）はすべて同一オリジンで、外部リクエスト 0・失敗 0・コンソールエラー 0 だった。

## 動作確認チェックリスト

- 公開 URL でタイトル画面 → 「散策をはじめる」 → 歩行・マウス視点（HTTPS のため Pointer Lock が使える）
- 音（クリック起動後）、写真モード（`P` → `1`〜`9` `0` `-`）、一時停止・設定・終了/再開
- ブラウザの開発者ツールでコンソールエラー 0、アセットの 404 なし、外部リクエスト 0
- ローカルでサブパス配信を再現する場合は、`dist/` を `/tmp` などの `ebisu-garden-walk/` 配下にコピーし、その親を静的サーバーで配信して `/ebisu-garden-walk/` を開く

## トラブルシューティング

- **Pages が未有効**: <https://github.com/nihemak/ebisu-garden-walk/settings/pages> で Source を「GitHub Actions」に設定してから Actions を再実行（`workflow_dispatch` か再実行ボタン）。`configure-pages` の `enablement` が `Resource not accessible by integration` で失敗する場合も、手動設定で解消する。
- **404 になる**: Source が「Deploy from a branch」のままになっていないか確認。ブランチ配信（`gh-pages` など）は使っていない。
- **ワークフローが失敗する**: Actions のログで `npm ci`・`typecheck`・`test`・`build` のどこで落ちたか確認する。ローカルは Node 22.22.3 で `npm run verify` が通っている。
- **無料枠**: GitHub Pages は公開リポジトリで無料（目安: 容量 1GB、帯域 100GB/月、ビルド 10 回/時間）。本作は配信約 1.6MB・10 ファイルで十分収まる。
