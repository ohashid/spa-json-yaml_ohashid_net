# JSON / YAML 整形・変換ツール (spa-json-yaml)

JSON と YAML の整形・構文チェック・相互変換を、ブラウザだけで行う SPA。
解析・変換はすべてブラウザ内で行い、入力した内容をサーバーへ送信・保存する処理はない。
ただし、広告 (Google AdSense) のため Google のスクリプトを読み込む。

## 機能

| 機能 | 内容 |
|---|---|
| 整形 | JSON (インデント 2・4・タブ・1 行に圧縮)、YAML (インデント 2・4)。キーの並べ替え。YAML のコメント・アンカー・タグは残す |
| 構文チェック | エラーの行・列・原因を日本語で表示し、入力欄のその位置へ移動できる。JSON の末尾のカンマ・コメント・単一引用符などは、原因を見分けて説明する |
| 相互変換 | JSON → YAML、YAML → JSON。アンカー・マージキーの展開、複数ドキュメント、コメントの扱いなどを注記で示す |
| インフラ向け | CloudFormation の短縮形 (`!Ref`・`!GetAtt`・`!Sub` など) を JSON の形式に変換。YAML 1.1 (Ansible など) と解釈が変わる値 (`yes`・`on`・`0755` など) を知らせ、JSON → YAML ではそうした文字列を引用符で囲む |
| ファイル | 開く (ドラッグ & ドロップも可、UTF-8、10 MB まで)・ダウンロード・コピー |

- 数値は元の書き方のまま出力する (大きな整数の桁落ちや、`1.0` → `1`、`0755` → `755` の書き換えをしない)。
- 入力した内容は、localStorage にも URL にも入れない。localStorage に保存するのは、出力の設定 (`jsonyaml.options`) だけ。
- 実行時の依存は react と [yaml](https://eemeli.org/yaml/) だけ。

## 開発

Node.js が必要。

```bash
npm install
npm run dev        # 開発サーバー (http://localhost:5173)
npm test           # ロジックのテスト (Vitest)
npm run build      # 型チェックとビルド (dist/ に出力)
npm run preview    # ビルド結果の確認 (http://localhost:4173)
```

## デプロイ

インフラ (S3 + CloudFront) は `1-s3-spa.yml` で作る (既定値はこのツール用)。作成手順とキャッシュ設定の考え方は [how-to-deploy.md](how-to-deploy.md) を参照。
(`1-s3-spa.yml` のコメントにある `README.md` は、`how-to-deploy.md` のことを指す。)

```bash
# スタックの作成 (初回だけ)
aws cloudformation deploy --profile ohashid2-admin --region ap-northeast-1 \
  --template-file 1-s3-spa.yml --stack-name spa-json-yaml-ohashid-net

# ビルドとアップロード
AWS_PROFILE=ohashid2-admin AWS_REGION=ap-northeast-1 STACK_NAME=spa-json-yaml-ohashid-net scripts/deploy.sh
```

| オプション | 内容 |
|---|---|
| `--skip-build` | ビルドとテストをせず、今の `dist/` をそのまま上げる |
| `--invalidate` | 最後に `/index.html` の invalidation を作る (通常は不要) |

### 本番環境

| 項目 | 値 |
|---|---|
| URL | https://spa-json-yaml.ohashid.net |
| AWS アカウント / プロファイル | 585768154407 / `ohashid2-admin` (MFA が必要) |
| リージョン / スタック名 | `ap-northeast-1` / `spa-json-yaml-ohashid-net` |
| パラメータ | AppName `spa-json-yaml`、DistributionCNAME `spa-json-yaml.ohashid.net`、ACM 証明書はほかのツールと同じ (`*.ohashid.net`、us-east-1) |
| S3 バケット | `bucket-spa-json-yaml-585768154407-ap-northeast-1` |
| CloudFront | `E2STCMNZ1P4IJJ` (`d3p0hjcrz1ahjx.cloudfront.net`) |
| DNS | `ohashid.net` のホストゾーンは別アカウント (307706663051、プロファイル `ohashid-admin`)。`spa-json-yaml.ohashid.net` の A / AAAA の ALIAS レコードを、スタックの Output `DistributionDomain` に向けて手動で作成した (2026-12-06、テンプレートの管理外) |

## 多言語 (日本語・英語・簡体字中国語・繁体字中国語)

ohashid.net の全ツールで同じ仕組みを使う。共通のファイルは `src/i18n/core.ts`・`LangSwitcher.tsx`・`html.ts`・`dicts.ts`。

| 項目 | 内容 |
|---|---|
| URL | 日本語 `/`、英語 `/en/`、簡体字 `/zh-hans/`、繁体字 `/zh-hant/` |
| 辞書 | `src/i18n/ja.ts` が基準。`en.ts`・`zh-Hans.ts`・`zh-Hant.ts` は同じキーをすべて持つ (足りないと型のエラー) |
| 使い方 | 画面でも処理 (lib) でも `import { t } from '../i18n/core'` して `t.key` や `t.key(引数)` と書く。言語はページを読み込むときに決まり、途中で変わらない |
| 切り替え | ヘッダーの右のリンク。選んだ言語は localStorage (`ohashid.lang`) に保存し、次に `/` を開いたときはその言語のページへ移る |
| 勧める帯 | 日本語のページを、日本語以外の設定のブラウザーで初めて開くと、その言語のページへのリンクを出す (自動では移らない) |
| ビルド | `src/i18n/html.ts` (Vite のプラグイン) が `dist/en/index.html` などを作り、title・description・`lang`・canonical・hreflang を入れる |
| CloudFront | `/en/` を `/en/index.html` に書き換える CloudFront Function (`1-s3-spa.yml` の `IndexRewriteFunction`)。`/en` は `/en/` へ転送 |
| テスト | テストはブラウザーの外で動くので日本語になる。`src/i18n/dicts.test.ts` で全言語のキーをそろえて確かめる |

## 広告 (Google AdSense)

ほかのツールと同じ。`index.html` の `<head>` に AdSense のコード (`ca-pub-4891652781987475`) を入れ、ヘッダーの下とフッターの上に広告ユニットを置く (`src/components/AdSlot.tsx`)。
広告ユニットはほかのツールのものを使い回す。ID はビルド時の環境変数で渡し、未設定なら広告枠を表示しない。

```bash
VITE_AD_SLOT_TOP=<広告ユニット ID> VITE_AD_SLOT_BOTTOM=<広告ユニット ID> AWS_PROFILE=ohashid2-admin STACK_NAME=spa-json-yaml-ohashid-net scripts/deploy.sh
```

## ルートサイト (ohashid.net)

`ohashid.net` のトップページ (ツール一覧)、プライバシーポリシー、`ads.txt` は、別のリポジトリ `ohashid-net-root` で運用している。
このツールの機能を変えたときは、そちらのトップページにある説明も更新する。

## ドキュメント

- [docs/design.md](docs/design.md) — 設計書 (JSON のパーサー、YAML の扱い、変換の規則、YAML 1.1 との違い)
