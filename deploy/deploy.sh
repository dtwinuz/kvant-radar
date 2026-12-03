#!/usr/bin/env bash
# Deploys a clean origin/main build of web/ to /opt/kvant-radar-site and waits for health.
set -euo pipefail

HOST="${1:-dtwin}"
REMOTE_DIR="${REMOTE_DIR:-/opt/kvant-radar-site}"
URL="${URL:-https://pqc.dtwin.uz}"

fail() { echo "deploy stopped: $*" >&2; exit 1; }
cd "$(dirname "$0")/.."

git fetch --quiet origin main
[ -z "$(git status --porcelain)" ] || fail "uncommitted changes"
SHA="$(git rev-parse HEAD)"
[ "$SHA" = "$(git rev-parse origin/main)" ] || fail "only origin/main can be deployed (HEAD $(git rev-parse --short HEAD))"

(cd web && npm ci --no-audit --no-fund && npm run build)
grep -rqE '\.uz"' web/dist/data/radar.json && fail "radar.json contains host names"

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
cp -r web/dist "$STAGE/site"
printf '%s\n' "$SHA" > "$STAGE/site/version.txt"
cp deploy/docker-compose.yml deploy/Caddyfile "$STAGE/"

tar -czf - -C "$STAGE" site docker-compose.yml Caddyfile \
  | ssh "$HOST" "set -e; mkdir -p '$REMOTE_DIR'; cd '$REMOTE_DIR'
rm -rf new; mkdir new
tar --no-same-owner -xzf - -C new
mv new/docker-compose.yml new/Caddyfile .
rm -rf site.prev; [ -d site ] && mv site site.prev
mv new/site site; rm -rf new
docker compose up -d --force-recreate --remove-orphans
echo '$SHA' > REVISION"

for _ in $(seq 1 20); do
  if curl -fsS "$URL/version.txt" 2>/dev/null | grep -q "$SHA"; then echo "deployed: $SHA -> $URL"; exit 0; fi
  sleep 3
done
fail "$URL/version.txt did not return $SHA (rollback: ssh $HOST 'cd $REMOTE_DIR && rm -rf site && mv site.prev site && docker compose restart')"
