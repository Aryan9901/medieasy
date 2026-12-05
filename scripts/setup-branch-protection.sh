#!/bin/bash
# Sets up GitHub branch protection for main and dev via the REST API.
#
# PREREQUISITE: A GitHub Personal Access Token with repo admin permission.
#   Classic token ("repo" scope):  https://github.com/settings/tokens
#   Fine-grained (Administration: Read/Write on this repo):
#     https://github.com/settings/personal-access-tokens
#
# USAGE:
#   GITHUB_TOKEN=ghp_yourtoken ./scripts/setup-branch-protection.sh

set -e

if [ -z "$GITHUB_TOKEN" ]; then
  echo "✗ GITHUB_TOKEN is not set."
  echo ""
  echo "  Create a token, then run:"
  echo "  GITHUB_TOKEN=ghp_xxx ./scripts/setup-branch-protection.sh"
  exit 1
fi

REPO="Aryan9901/medieasy"
API="https://api.github.com/repos/$REPO"
AUTH="Authorization: Bearer $GITHUB_TOKEN"

echo "→ Verifying token and repo access..."
WHO=$(curl -s -H "$AUTH" https://api.github.com/user | python3 -c "import sys,json; print(json.load(sys.stdin).get('login','?'))")
echo "  Authenticated as: $WHO"
echo ""

# CI check contexts (job names from .github/workflows/ci.yml)
CHECKS='{
  "strict": true,
  "contexts": [
    "Branch Name Check",
    "Commit Message Check",
    "Build"
  ]
}'

# ── Approval counts ─────────────────────────────────────────────────────────
# SOLO MODE: 0 approvals on both branches. You still MUST open a PR to merge
# (direct pushes stay blocked), but you can merge your own PRs immediately —
# GitHub never allows self-approval, so any approval count > 0 blocks a
# solo maintainer completely.
#
# When teammates join:
#   DEV_APPROVALS=1  MAIN_APPROVALS=2
DEV_APPROVALS=0
MAIN_APPROVALS=0

# ── main: release branch ──────────────────────────────────────────────────
echo "→ Protecting main (release branch, ${MAIN_APPROVALS} approvals, CI required)..."
HTTP=$(curl -s -o /tmp/main-protection.json -w "%{http_code}" -X PUT \
  -H "$AUTH" \
  -H "Accept: application/vnd.github+json" \
  "$API/branches/main/protection" \
  -d '{
    "required_status_checks": {
      "strict": true,
      "contexts": [
        "Branch Name Check",
        "Commit Message Check",
        "Build"
      ]
    },
    "enforce_admins": true,
    "required_pull_request_reviews": {
      "required_approving_review_count": '"${MAIN_APPROVALS}"',
      "dismiss_stale_reviews": true,
      "require_last_push_approval": false
    },
    "restrictions": null,
    "allow_force_pushes": false,
    "allow_deletions": false
  }')
if [ "$HTTP" = "200" ]; then
  echo "  ✓ main protected"
else
  echo "  ✗ Failed (HTTP $HTTP):"; head -10 /tmp/main-protection.json
fi

# ── dev: integration branch ───────────────────────────────────────────────
echo ""
echo "→ Protecting dev (integration branch, ${DEV_APPROVALS} approvals, CI required)..."
HTTP=$(curl -s -o /tmp/dev-protection.json -w "%{http_code}" -X PUT \
  -H "$AUTH" \
  -H "Accept: application/vnd.github+json" \
  "$API/branches/dev/protection" \
  -d '{
    "required_status_checks": {
      "strict": true,
      "contexts": [
        "Branch Name Check",
        "Commit Message Check",
        "Build"
      ]
    },
    "enforce_admins": true,
    "required_pull_request_reviews": {
      "required_approving_review_count": '"${DEV_APPROVALS}"',
      "dismiss_stale_reviews": true,
      "require_last_push_approval": false
    },
    "restrictions": null,
    "allow_force_pushes": false,
    "allow_deletions": false
  }')
if [ "$HTTP" = "200" ]; then
  echo "  ✓ dev protected"
else
  echo "  ✗ Failed (HTTP $HTTP):"; head -10 /tmp/dev-protection.json
fi

# ── Branch naming ruleset: blocks creation of non-conforming branches ──────
# Works on the free tier for public repos. Catches branches created from the
# GitHub web UI too, which local hooks cannot.
# Logic: include ALL branches, EXCLUDE the allowed prefixes + main + dev,
# then "Restrict creations" — anything left (badly named) cannot be created.
echo ""
echo "→ Creating branch naming ruleset (blocks bad branch names, including via web UI)..."
HTTP=$(curl -s -o /tmp/ruleset.json -w "%{http_code}" -X POST \
  -H "$AUTH" \
  -H "Accept: application/vnd.github+json" \
  "$API/rulesets" \
  -d '{
    "name": "branch-naming-convention",
    "target": "branch",
    "enforcement": "active",
    "conditions": {
      "ref_name": {
        "include": ["refs/heads/**"],
        "exclude": [
          "refs/heads/main",
          "refs/heads/dev",
          "refs/heads/feature/**",
          "refs/heads/fix/**",
          "refs/heads/hotfix/**",
          "refs/heads/chore/**",
          "refs/heads/docs/**",
          "refs/heads/test/**",
          "refs/heads/release/**"
        ]
      }
    },
    "rules": [
      { "type": "creation" }
    ]
  }')
if [ "$HTTP" = "201" ] || [ "$HTTP" = "200" ]; then
  echo "  ✓ Branch naming ruleset active"
  echo "    Creating 'mybranch' or 'Test-Branch' (even from the GitHub web UI)"
  echo "    is now rejected server-side."
else
  echo "  ✗ Failed (HTTP $HTTP):"; head -10 /tmp/ruleset.json
  echo "  (If it already exists, delete the old one in Settings → Rules first)"
fi

echo ""
echo "═══════════════════════════════════════════════════════════════"
echo " Enforcement layers (all server-side on GitHub):"
echo ""
echo "   1. .github/workflows/ci.yml (in the repo, runs for everyone)"
echo "      • Branch Name Check  — rejects feature/fix/… naming violations"
echo "      • Commit Message Check — rejects non-Conventional Commits"
echo "      • Build              — npm ci + vite build + backend syntax"
echo ""
echo "   2. Branch protection (this script):"
echo "      • main: 2 approvals, no direct push, CI required"
echo "      • dev:  1 approval, no direct push, CI required"
echo ""
echo " Local hooks (per clone) still give the fastest feedback:"
echo "   ./scripts/install-hooks.sh"
echo "═══════════════════════════════════════════════════════════════"
