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

# ── main: strictest — releases only ────────────────────────────────────────
echo "→ Protecting main (release branch, 2 approvals)..."
HTTP=$(curl -s -o /tmp/main-protection.json -w "%{http_code}" -X PUT \
  -H "$AUTH" \
  -H "Accept: application/vnd.github+json" \
  "$API/branches/main/protection" \
  -d '{
    "required_status_checks": {
      "strict": true,
      "contexts": []
    },
    "enforce_admins": true,
    "required_pull_request_reviews": {
      "required_approving_review_count": 2,
      "dismiss_stale_reviews": true,
      "require_last_push_approval": true
    },
    "restrictions": null,
    "allow_force_pushes": false,
    "allow_deletions": false
  }')
if [ "$HTTP" = "200" ]; then
  echo "  ✓ main protected (2 approvals, no force push, no delete, admins included)"
else
  echo "  ✗ Failed (HTTP $HTTP):"; cat /tmp/main-protection.json | head -10
fi

# ── dev: integration branch ───────────────────────────────────────────────
echo ""
echo "→ Protecting dev (integration branch, 1 approval)..."
HTTP=$(curl -s -o /tmp/dev-protection.json -w "%{http_code}" -X PUT \
  -H "$AUTH" \
  -H "Accept: application/vnd.github+json" \
  "$API/branches/dev/protection" \
  -d '{
    "required_status_checks": {
      "strict": true,
      "contexts": []
    },
    "enforce_admins": true,
    "required_pull_request_reviews": {
      "required_approving_review_count": 1,
      "dismiss_stale_reviews": true,
      "require_last_push_approval": false
    },
    "restrictions": null,
    "allow_force_pushes": false,
    "allow_deletions": false
  }')
if [ "$HTTP" = "200" ]; then
  echo "  ✓ dev protected (1 approval, no force push, no delete, admins included)"
else
  echo "  ✗ Failed (HTTP $HTTP):"; cat /tmp/dev-protection.json | head -10
fi

echo ""
echo "═════════════════════════════════════════════════════════════"
echo " Enforced on GitHub:"
echo "   main — 2 approvals per PR, no direct push, no force push,"
echo "          no deletion, admins NOT exempt"
echo "   dev  — 1 approval per PR, no direct push, no force push,"
echo "          no deletion, admins NOT exempt"
echo ""
echo " Branch naming (feature/*, fix/*, hotfix/*, chore/*, docs/*,"
echo " test/*, release/*) is enforced locally by the pre-push hook."
echo " Install it on every clone: ./scripts/install-hooks.sh"
echo "═════════════════════════════════════════════════════════════"
