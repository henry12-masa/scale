# 彩り継ぐ(いろどりつぐ)

タミヤのスケールモデルを、公式の製品ページで確かめた発売日・状態・使う色とあわせて探せる名簿サイト。キットの「使用する主なタミヤカラー」と、その色を使うキットをたどれる。他社の番号が出るのは一部の色だけ(2026-12-02時点で283色中26色、すべて「名前が同じ」)。

公開: https://scale.napoblog.com(2026-12-02)。GitHub henry12-masa/scale の main への push で Cloudflare Workers Builds が自動デプロイ(ビルド `npm run build`、デプロイ `npx wrangler deploy`、プレビューのビルドは無効)

[EmDash](https://github.com/emdash-cms/emdash)(Astro製CMS)で作り、Cloudflare Workers + D1 + R2 で動かす。乗り継ぐ(tomica-curation)を複製して作った。

## ページ

| ページ | パス |
|---|---|
| トップ(検索・今年の新製品・よく使う色) | `/` |
| シリーズ一覧・シリーズ別の名簿 | `/series`, `/series/:id`(id は公式の genre_item) |
| 発売年 | `/year`, `/year/YYYY` |
| 色の番号(逆引き) | `/color`, `/color/XF-60` |
| キット | `/kit/:品番` |
| 特集 | `/posts`, `/posts/:slug` |
| 検索(キット名・英語名・品番・色の番号+特集) | `/search` |
| このサイトについて | `/pages/about` |

## 出典と、載せないもの(大事)

すべてタミヤ公式サイト(tamiya.com)。

- **ジャンル別の製品一覧** `japan/products/list.html?genre_item=1010〜1080`:品番・製品名・シリーズ・税込価格 → `data/catalog/list.json`
- **製品ページ** `japan/products/品番/index.html`:シリーズの番号(No.146)・英語名・発売日・「COLORS USED 使用する主なタミヤカラー」 → `data/catalog/official/products/`(公開リポジトリに載せない)
- **std.csv** `cms/japan/download/std/std.csv`:全製品の状態(定番製品・生産休止製品・特別販売製品など)
- **他社の塗料の対応**:姉妹サイト塗り継ぐ(`../paint-curation/public/data/paints.json`)を build-catalog が読む
- 発売日は製品ページの書き方のまま(「1989年12月発売」「2025年8月9日(土)ごろ発売」「1975年発売」)。**再販されたキットは再販の日付のことがある**(MMのNo.1など)。最初の発売年は推測で埋めない
- **載せない**:製品の写真・説明文(公式の文章)、公式に製品ページのないキット、店頭の在庫

## データの更新

```bash
node scripts/catalog/fetch-official.mjs   # 一覧とstd.csvを取り直し、まだ無い製品ページを取る(--refresh で全部、--pages 35146,35394 で指定だけ)
node scripts/build-catalog.mjs            # public/catalog-data/ を作り直す
node scripts/build-seed.mjs               # 特集・固定ページを変えたとき
```

公式サイトへは1秒に1回まで。製品ページは1ページ約2.5秒で、全部(約1,700)取り直すと1時間ほどかかる。

## 開発

```bash
npx astro dev --port 4420
```

初回はデータベースが空なので、`http://localhost:4420/_emdash/api/setup/dev-bypass?redirect=/` を開くと seed(特集・固定ページ・メニュー)が入る。

`node_modules` は `game-curation\node_modules` へのジャンクション。

## 公開の前にやること

- (済 2026-12-02)サイト名は「彩り継ぐ」に決定
- (済 2026-12-02)D1「scale-curation」・KV「scale-curation-session」・R2「scale-curation-media」を作成し `wrangler.jsonc` に記入。`EMDASH_ENCRYPTION_KEY`(emdash_enc_v1_ で始まる形式)を wrangler secret に登録(控えは .dev.vars、git に入れない)
- (済 2026-12-02)公開。管理者作成済み、trigram検索を posts・pages で有効化、Search Console に URLプレフィックスで登録(自動確認)、sitemap.xml・sitemap-catalog.xml 送信
- (済 2026-12-02)GitHub henry12-masa/scale と Workers Builds の自動デプロイ
- まだ: 火・金の curation-sites-update への追加
- Amazonタグはプラモ系と同じ thiery-puramo-22。AdSenseユニットは巻き継ぐ・乗り継ぐと同じものを仮に使っている

当サイトはファンによる非公式のサイトで、株式会社タミヤとは関係ありません。「タミヤ」「TAMIYA」は株式会社タミヤの商標です。
