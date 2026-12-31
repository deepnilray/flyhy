#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
base=f66b73741579a61b2313241852abc505ebbc21c6
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
# Deliberately build a detached temporary copy. The normal game source and entry are untouched.
git -C "$root" archive "$base" aster-coast-source | tar -x -C "$work"
(cd "$work" && git apply "$root/aster-coast-terrain-preview-source/preview.patch")
(cd "$work/aster-coast-source" && npm ci && npm run build)
mkdir -p "$root/aster-coast-terrain-preview"
rsync -a --delete "$work/aster-coast-source/dist/" "$root/aster-coast-terrain-preview/"
