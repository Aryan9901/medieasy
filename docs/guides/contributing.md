# Contributing Guide

## Branch model

Protected-branch trunk-based development:

```
main     ← production. Protected: 2 approvals, no direct push, no force push, no delete.
  └── dev  ← integration. Protected: 1 approval, no direct push, no force push, no delete.
        └── feature/**, fix/**, hotfix/**, chore/**, docs/**, test/**, release/**
```

- `main` receives changes **only via PR from `dev`** (releases) or `hotfix/**` (urgent production fixes).
- `dev` receives changes **only via PR from a short-lived branch**.
- **No direct commits on `main` or `dev`. Ever.** Both are protected on GitHub and locally by the pre-push hook.

## Branch naming convention

Mandatory prefixes, lowercase, hyphen-separated description:

| Prefix | Purpose | Example |
|---|---|---|
| `feature/` | New functionality | `feature/health-records-page` |
| `fix/` | Bug fix | `fix/doctor-dashboard-unwrapping` |
| `hotfix/` | Urgent production fix, branches from `main` | `hotfix/cors-prod-crash` |
| `chore/` | Tooling, deps, CI, config | `chore/update-dependencies` |
| `docs/` | Documentation only | `docs/api-reference-update` |
| `test/` | Test additions/changes | `test/auth-integration` |
| `release/` | Release prep | `release/v1.2.0` |

Rules: lowercase letters, numbers, hyphens, dots, underscores after the slash; must start with a letter or number; no spaces; no uppercase.

```bash
# Create a correctly named branch off dev
git checkout dev
git pull
git checkout -b feature/your-description
```

## Commit messages — Conventional Commits

Format: `<type>(<scope>): <short description>`

**Types:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `chore`, `revert`, `ci`, `build`
**Scopes:** `auth`, `appointments`, `doctors`, `diagnosis`, `video`, `ui`, `db`, `pwa`, `ci`

```
feat(appointments): add cancellation endpoint
fix(auth): handle expired JWT in middleware
docs(api): document getDiagnosis endpoint
```

Enforced locally by the `commit-msg` hook. Emergency bypass: `git commit --no-verify`.

## Workflow — start to merge

```bash
# 0. First-time setup after cloning
./scripts/install-hooks.sh

# 1. Sync dev
git checkout dev && git pull

# 2. Branch
git checkout -b feature/health-records-page

# 3. Develop — commit early and often
#    (commit-msg hook validates each message)
git add -p && git commit -m "feat(ui): add health records card"

# 4. Push — pre-push hook validates branch name
git push -u origin feature/health-records-page

# 5. Open a PR: feature/health-records-page → dev
#    Fill in what changed and why. Link any issue.

# 6. Review: address comments, get 1 approval

# 7. Squash-merge into dev, delete the branch

# 8. Releases: PR dev → main, requires 2 approvals
```

### Hotfix path (urgent production issue)

```bash
git checkout main && git pull
git checkout -b hotfix/critical-bug
# fix, test, push
# PR hotfix/critical-bug → main (2 approvals) AND → dev (keep them in sync)
```

## Pull request checklist

Before requesting review:

- [ ] Branch name follows the convention (the hook already enforced it)
- [ ] Commits follow Conventional Commits (hook enforced)
- [ ] `npm run dev` works without errors (backend + frontend)
- [ ] `npm run build` passes with zero TypeScript errors
- [ ] `npm run lint` passes
- [ ] New API endpoints documented in `docs/api/README.md`
- [ ] DB schema changes have an idempotent migration in `schema.sql`
- [ ] `.env.example` updated if new env vars were added
- [ ] No secrets, tokens, or `.env` files in the diff

## Review standards

- **dev PRs:** 1 approval, reviewer should have run the app locally.
- **main PRs (releases):** 2 approvals — one from someone who knows the changed area, one broader review.
- PRs touching `schema.sql` or auth/security always get a second look regardless of target.
- Stale reviews are dismissed when new commits are pushed (`dismiss_stale_reviews` is on).
- Last push requires re-approval before merge (`require_last_push_approval` is on for main).

## Setting up protection on a new clone / after a fresh repo

The GitHub-side rules (approvals, no direct push) are applied by:

```bash
GITHUB_TOKEN=ghp_xxx ./scripts/setup-branch-protection.sh
```

Run once per repository. The local hooks are installed by `./scripts/install-hooks.sh` (run once per clone).

## Bypass policy

`--no-verify` exists for emergencies only (broken hook, empty emergency hotfix). Any push that bypassed the hooks should be mentioned in the following standup/PR description. Never bypass to push directly to `main` or `dev`.
