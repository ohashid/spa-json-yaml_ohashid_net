#!/usr/bin/env bash
# dist/ を、1-s3-spa.yml で作った S3 + CloudFront にデプロイする (手順は how-to-deploy.md)。
#
# 使い方:
#   STACK_NAME=spa-app1 AWS_REGION=ap-northeast-1 scripts/deploy.sh [--skip-build] [--invalidate]
#
#   --skip-build  npm run build を実行しない (dist/ をそのまま上げる)
#   --invalidate  最後に /index.html の invalidation を作る (通常は不要。index.html は no-cache で上げるため)
set -euo pipefail

STACK_NAME="${STACK_NAME:-spa-app1}"
REGION="${AWS_REGION:-${AWS_DEFAULT_REGION:-ap-northeast-1}}"
SKIP_BUILD=false
INVALIDATE=false
for arg in "$@"; do
  case "$arg" in
    --skip-build) SKIP_BUILD=true ;;
    --invalidate) INVALIDATE=true ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    *) echo "不明な引数: $arg" >&2; exit 2 ;;
  esac
done

cd "$(dirname "$0")/.."

output() {
  aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK_NAME" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}

BUCKET="$(output BucketName)"
DIST_ID="$(output DistributionId)"
SITE_URL="$(output SiteUrl)"
if [ -z "$BUCKET" ] || [ "$BUCKET" = "None" ]; then
  echo "スタック ${STACK_NAME} (${REGION}) の Output BucketName を取得できません。" >&2
  exit 1
fi
echo "stack=${STACK_NAME} region=${REGION} bucket=${BUCKET} distribution=${DIST_ID}"

if [ "$SKIP_BUILD" = false ]; then
  npm ci
  npm test
  npm run build
fi
[ -f dist/index.html ] || { echo "dist/index.html がありません。" >&2; exit 1; }

# 1. ハッシュ付きアセットを先に上げる (--delete は付けない: 旧 index.html を開いたままのブラウザのため)
aws s3 sync dist/assets "s3://${BUCKET}/assets" --region "$REGION" \
  --cache-control "public,max-age=31536000,immutable"

# 2. その他の静的ファイル (index.html とアセット以外)
aws s3 sync dist "s3://${BUCKET}" --region "$REGION" \
  --exclude "assets/*" --exclude "index.html" --exclude "*/index.html" \
  --cache-control "public,max-age=3600"

# 3. 言語別の index.html (/en/index.html など)。日本語の index.html と同じく no-cache
for f in dist/*/index.html; do
  [ -f "$f" ] || continue
  key="${f#dist/}"
  aws s3 cp "$f" "s3://${BUCKET}/${key}" --region "$REGION" \
    --cache-control "no-cache" --content-type "text/html; charset=utf-8"
done

# 4. index.html を最後に上げる
aws s3 cp dist/index.html "s3://${BUCKET}/index.html" --region "$REGION" \
  --cache-control "no-cache" --content-type "text/html; charset=utf-8"

# 5. 即時に反映したい場合のみ
if [ "$INVALIDATE" = true ]; then
  aws cloudfront create-invalidation --distribution-id "${DIST_ID}" --paths "/index.html"
fi

echo "デプロイしました: ${SITE_URL}"
