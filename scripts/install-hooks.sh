#!/bin/bash
# Installs git hooks from the tracked hooks/ directory into .git/hooks/
# Run once after cloning: ./scripts/install-hooks.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"
HOOKS_SRC="$REPO_ROOT/hooks"
HOOKS_DEST="$REPO_ROOT/.git/hooks"

if [ ! -d "$HOOKS_DEST" ]; then
  echo "✗ Not a git repository. Run from the repo root."
  exit 1
fi

for hook in pre-push commit-msg; do
  if [ -f "$HOOKS_SRC/$hook" ]; then
    cp "$HOOKS_SRC/$hook" "$HOOKS_DEST/$hook"
    chmod +x "$HOOKS_DEST/$hook"
    echo "✓ Installed $hook"
  fi
done

echo ""
echo "Git hooks installed. They enforce:"
echo "  - pre-push:   branch naming (feature/*, fix/*, …) and blocks direct pushes to main/dev"
echo "  - commit-msg: Conventional Commits format (feat/fix/docs/…)"
echo ""
echo "Emergency bypass: git push --no-verify / git commit --no-verify"
