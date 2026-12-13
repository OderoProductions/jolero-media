#!/bin/zsh
# Go live: copy the test site onto joleromedia.com.
#
#   Test site (work here first):  jolero-media   -> https://oderoproductions.github.io/jolero-media/
#   Live site (never edit here):  jolero-holding -> https://joleromedia.com/
#
# Only what is committed AND pushed in jolero-media goes live, so half-finished
# local work never leaks. The live repo keeps its own CNAME and README.
#
#   scripts/go-live.sh --dry-run   show what would change, push nothing
#   scripts/go-live.sh             publish
#
# Undo: the previous live version is one commit back in jolero-holding
# (git revert HEAD && git push). The old holding page is kept on the
# jolero-holding branch "holding-page".
set -euo pipefail

SRC="${0:A:h:h}"
LIVE="${SRC:h}/jolero-holding"
DRY=0
[[ "${1:-}" == "--dry-run" ]] && DRY=1

cd "$SRC"
git fetch -q origin
if [[ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]]; then
  echo "Test repo HEAD is not the pushed origin/main. Push (or pull) first."; exit 1
fi
REV=$(git rev-parse --short HEAD)

cd "$LIVE"
git fetch -q origin
git checkout -q main
git pull -q --ff-only
if [[ -n "$(git status --porcelain)" ]]; then
  echo "Live repo has uncommitted changes. Sort those out first."; exit 1
fi

TMP=$(mktemp -d)
(cd "$SRC" && git archive HEAD) | tar -x -C "$TMP"
# Dev-only files that have no business on the public domain.
rm -rf "$TMP/supabase" "$TMP/scripts" "$TMP/README.md" "$TMP/.gitignore"
rsync -a --delete --exclude .git --exclude CNAME --exclude README.md "$TMP/" "$LIVE/"
rm -rf "$TMP"

git add -A
if git diff --cached --quiet; then
  echo "Live already matches the test site ($REV). Nothing to do."; exit 0
fi
echo "Changes going live (test site $REV):"
git diff --cached --stat | tail -1

if (( DRY )); then
  git reset -q --hard HEAD
  git clean -fdq
  echo "Dry run: nothing pushed, live repo restored."
  exit 0
fi

git commit -q -m "Go live: test site at $REV"
git push -q origin main
echo "Pushed. joleromedia.com updates in about a minute."
