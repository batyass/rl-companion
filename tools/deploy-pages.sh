#!/usr/bin/env bash
# Build the static app and publish it to GitHub Pages via the gh-pages branch.
#
# The shop snapshot lives in app/public/shop.json, so the normal Vite build
# copies it (and every other file in app/public/) into the site.
#
# Uses the "deploy from a branch" Pages method, so it only needs normal
# git-push permissions (no `workflow` token scope).
#
# Usage: ./tools/deploy-pages.sh
set -euo pipefail
cd "$(dirname "$0")/.."

REMOTE_URL="$(git config --get remote.origin.url || true)"
GIT_NAME="$(git config user.name || true)"
GIT_EMAIL="$(git config user.email || true)"

if [ ! -s app/public/shop.json ]; then
  echo "app/public/shop.json is missing or empty — run tools/fetch-shop/fetch-itemshop.py first" >&2
  exit 1
fi

echo "==> Building"
(cd app && npm run build -- --base=/rl-companion/)

echo "==> Publishing gh-pages"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cp -a app/dist/. "$TMP"/
touch "$TMP/.nojekyll"
(
  cd "$TMP"
  git init -q
  git checkout -q -b gh-pages
  git add -A
  git -c user.name="${GIT_NAME:-RL Companion deploy}" \
      -c user.email="${GIT_EMAIL:-deploy@localhost}" \
      commit -q -m "deploy: $(date -u '+%Y-%m-%d %H:%M') UTC"
  git remote add origin "${REMOTE_URL:-https://github.com/batyass/rl-companion.git}"
  git push -f origin gh-pages:gh-pages
)

echo "==> Done: https://batyass.github.io/rl-companion/"
