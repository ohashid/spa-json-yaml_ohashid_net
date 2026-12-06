# aws-spa-template

SPA (React など) を、S3 + CloudFront (OAC) で配信するための CloudFormation テンプレート。

| ファイル | 内容 |
|---|---|
| `1-s3-spa.yml` | SPA 用 S3 バケット、CloudFront ディストリビューション、OAC、ログ用 S3 バケット |

## 構成

```
ブラウザ → CloudFront (HTTPS, 独自ドメイン) → OAC (SigV4 署名) → S3 バケット (非公開)
                 └─ アクセスログ → ログ用 S3 バケット (既定 1500 日で削除)
```

- S3 バケットは非公開で、このディストリビューションからのアクセスだけをバケットポリシーで許可する。
- 存在しないパス (S3 の 403 / 404) は `/index.html` を 200 で返す。SPA のクライアント側ルーティング用。
- レスポンスヘッダは、マネージドの `CORS-with-preflight-and-SecurityHeadersPolicy` を使う。
- SPA 用バケットはバージョニング有効、ログ用バケットはバージョニング無効 (ログは上書きされないため)。暗号化はどちらも SSE-S3、パブリックアクセスはブロック。

## パラメータ

| パラメータ | 既定値 | 説明 |
|---|---|---|
| `AppName` | `app1` | バケット名 (`bucket-<AppName>-<AccountId>-<Region>`、ログ用は `bucket-<AppName>-logs-<AccountId>-<Region>`)、OAC 名、Distribution の Name タグに使う。小文字・数字・ハイフンで 3〜20 文字 (バケット名にアカウント ID とリージョン名も含めるため)。 |
| `AcmCertificateArn` | (サンプルの ARN) | CloudFront 用の ACM 証明書。スタックのリージョンに関わらず、**us-east-1** で発行したものだけが使える (CloudFront の仕様)。空にすると `*.cloudfront.net` の証明書を使う。 |
| `DistributionCNAME` | `app1.example.com` | 独自ドメイン (Alias)。空にすると Alias なし。値を指定する場合は、その名前を含む証明書が必要。 |
| `LogBucketExpirationInDays` | `1500` | ログ用バケットのアクセスログを、作成から何日後に削除するか (S3 ライフサイクル)。1 以上の整数。 |

既定値の `AcmCertificateArn` と `DistributionCNAME` はサンプルなので、環境に合わせて必ず変更する。

## リージョン

- スタックは任意のリージョンに作成できる。以下の例は `ap-northeast-1` (東京) を使う。別のリージョンを使う場合は、`--region` の値を置き換える。
- リージョンに依存するのは S3 バケット (SPA 用とログ用) だけ。CloudFront はグローバルサービス。
- ACM 証明書だけは、スタックのリージョンに関わらず **us-east-1** で発行する (CloudFront の仕様)。以下の例で `us-east-1` と書いてあるのは、この証明書だけ。

## デプロイ

```bash
aws cloudformation deploy \
  --region ap-northeast-1 \
  --template-file 1-s3-spa.yml \
  --stack-name spa-app1 \
  --parameter-overrides \
    AppName=app1 \
    AcmCertificateArn=arn:aws:acm:us-east-1:<AccountId>:certificate/<id> \
    DistributionCNAME=app1.example.com
```

独自ドメインを使わない場合は、`AcmCertificateArn=` と `DistributionCNAME=` を空にする。

作成後、Output を確認する。

| Output | 内容 |
|---|---|
| `BucketName` | SPA のビルドファイルをアップロードするバケット |
| `DistributionDomain` | `xxxx.cloudfront.net`。DNS の ALIAS / CNAME の向き先 |
| `DistributionId` | invalidation 用 |
| `SiteUrl` | SPA の URL |

独自ドメインを使う場合は、`DistributionCNAME` の名前に、`DistributionDomain` を指す Route 53 の ALIAS (A / AAAA) レコードか CNAME を作成する。DNS レコードは、このテンプレートでは作成しない。

## SPA のデプロイとキャッシュ設定

CloudFront は、マネージドの CachingOptimized を使う。このポリシーはオリジンの `Cache-Control` を尊重し、指定がなければ 24 時間キャッシュする。
`index.html` が古いまま残らないよう、S3 へのアップロード時にファイルの種類ごとに `Cache-Control` を付ける。

| 対象 | Cache-Control | 理由 |
|---|---|---|
| `index.html` | `no-cache` | 毎回オリジンに再検証 (ETag による条件付き GET)。新しいデプロイが即時に反映される。 |
| ハッシュ付きファイル (`assets/*`) | `public, max-age=31536000, immutable` | 内容が変わるとファイル名が変わるため、長期間キャッシュしてよい。 |
| ハッシュなしの静的ファイル (`favicon.ico`, `robots.txt` など) | `public, max-age=3600` | 変更頻度が低く、1 時間程度の遅延は許容できる。 |

### デプロイコマンド例 (Vite のビルド出力 `dist/` の場合)

```bash
BUCKET=<Output BucketName>
DIST_ID=<Output DistributionId>

# 1. ハッシュ付きアセットを先に上げる
aws s3 sync dist/assets "s3://${BUCKET}/assets" \
  --cache-control "public,max-age=31536000,immutable"

# 2. その他の静的ファイル (index.html とアセット以外)
aws s3 sync dist "s3://${BUCKET}" \
  --exclude "assets/*" --exclude "index.html" \
  --cache-control "public,max-age=3600"

# 3. index.html を最後に上げる
aws s3 cp dist/index.html "s3://${BUCKET}/index.html" \
  --cache-control "no-cache" --content-type "text/html; charset=utf-8"

# 4. 即時に反映したい場合のみ (通常は不要)
aws cloudfront create-invalidation --distribution-id "${DIST_ID}" --paths "/index.html"
```

- **`--delete` を付けない。** 旧バージョンの `index.html` を開いたままのブラウザは、旧ハッシュのファイルを要求する。
  すぐに消すと 404 になり、`CustomErrorResponses` により `index.html` (HTML) が JS として返って画面が壊れる。
  旧ファイルは数日残してから削除する。
- `index.html` は **必ず最後** に上げる。新しい `index.html` が参照するアセットが、先に揃っている状態にする。
- 存在しない JS / CSS も HTML (200) で返る。読み込みエラーの調査時に注意する。

## カスタマイズ

- **CORS をアプリ側で実装する場合**: `ResponseHeadersPolicyId` を削除するか、独自のポリシーに変える。マネージドの `CORS-with-preflight-and-SecurityHeadersPolicy` は、すべてのオリジンを許可する。
  CSP (Content-Security-Policy) が必要な場合は、カスタムのレスポンスヘッダポリシーを作る。
- **パスごとに別のオリジンを割り当てる場合** (例: `/api/*` を別の CloudFront オリジンへ): `DistributionConfig` の `CacheBehaviors` (テンプレート内のコメント) に、パスパターンとオリジンを追加する。
- **WAF**: `DistributionConfig` に `WebACLId` を追加する (CloudFront 用の WebACL は、ACM 証明書と同様に us-east-1 に作る必要がある)。
- **本番環境**: 2 つのバケットの `DeletionPolicy` を `Retain` にすることを検討する。

## スタックの削除手順

2 つのバケットは `DeletionPolicy: Delete` で、**中身が残っているとスタックの削除が `DELETE_FAILED` になる**。
SPA 用バケットはバージョニングが有効なので、`aws s3 rm --recursive` だけでは旧バージョンと削除マーカーが残る。バージョンも含めて空にする (以下の `empty_bucket` は、バージョニング無効のログ用バケットにもそのまま使える)。

> **注意**: 以下は元に戻せない。バケット名を必ず確認してから実行する。

```bash
# jq が必要
empty_bucket() {
  local bucket="$1"
  echo "emptying s3://${bucket} (all versions and delete markers)"
  while : ; do
    local out
    out=$(aws s3api list-object-versions --bucket "$bucket" --max-items 1000 --output json \
      --query '{Objects: [Versions, DeleteMarkers][][].{Key: Key, VersionId: VersionId}}')
    if [ "$(echo "$out" | jq '(.Objects // []) | length')" = "0" ]; then
      break
    fi
    aws s3api delete-objects --bucket "$bucket" --delete "$out" > /dev/null
  done
}

export AWS_DEFAULT_REGION=ap-northeast-1   # スタックを作成したリージョン
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
APP_NAME=app1

empty_bucket "bucket-${APP_NAME}-${ACCOUNT_ID}-${AWS_DEFAULT_REGION}"
empty_bucket "bucket-${APP_NAME}-logs-${ACCOUNT_ID}-${AWS_DEFAULT_REGION}"

aws cloudformation delete-stack --stack-name spa-app1
aws cloudformation wait stack-delete-complete --stack-name spa-app1
```

削除の間に CloudFront や S3 のログが書き込まれて `DELETE_FAILED` になった場合は、もう一度 `empty_bucket` を実行してから、`delete-stack` を再実行する。
