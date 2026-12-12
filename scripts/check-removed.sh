#!/usr/bin/env bash
set -euo pipefail

# Run against the deployment filesystem. Vercel source archives do not include .git.
if [[ ! -d src || ! -f index.html ]]; then
  echo "ERROR: expected source tree (src/) and index.html were not found." >&2
  exit 2
fi

fail=0
check() {
  local pattern="$1"
  local label="$2"
  if grep -R -n -E \
    --include='*.ts' --include='*.tsx' --include='*.js' --include='*.jsx' --include='*.html' \
    --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist --exclude-dir=.vercel \
    "$pattern" src index.html; then
    echo "REMOVED FEATURE BACK: $label" >&2
    fail=1
  fi
}

check "serviceVideo|categoryVideo" "demo video helpers"
check "<video|<source " "video element"
check "home-deep-cleaning-demo|homepage-hero" "demo video asset paths"

mp4_file="$(find . -type f -name '*.mp4' \
  -not -path './node_modules/*' -not -path './.git/*' \
  -not -path './dist/*' -not -path './.vercel/*' -print -quit)"
if [[ -n "$mp4_file" ]]; then
  echo "MP4 FILE PRESENT IN DEPLOYMENT SOURCE: $mp4_file" >&2
  fail=1
fi

if [[ "$fail" -eq 0 ]]; then
  echo "OK: no removed features present"
fi
exit "$fail"
