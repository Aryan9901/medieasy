# Contributing Guide

## Branch model

Trunk-based development. `main` and `dev` are protected **locally** (via the pre-push hook) — no direct commits:

```
main     ← production. Receives PRs from dev (releases) and hotfix/** only.
  └── dev  ← integration. Receives PRs from short-lived branches.
        └── feature/**, fix/**, hotfix/**, chore/**, docs/**, test/**, release/**
```

- `main` receives changes via PR from `dev` (releases) or `hotfix/**` (urgent fixes).
- `dev` receives changes via PR from a short-lived branch.
- **No direct commits on `main` or `dev`.** Enforced by the pre-push hook on every clone.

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

# 6. Self-review the diff, address anything you missed

# 7. Squash-merge into dev, delete the branch

# 8. Releases: PR dev → main
```

### Hotfix path (urgent production issue)

```bash
git checkout main && git pull
git checkout -b hotfix/critical-bug
# fix, test, push
# PR hotfix/critical-bug → main AND → dev (keep them in sync)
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

- **dev PRs:** self-review the diff before merging; a teammate review is welcome when available.
- **main PRs (releases):** review the full diff since the last release before merging.
- PRs touching `schema.sql` or auth/security get a careful second look regardless of target.

## Enforcement model — local hooks only

GitHub-side branch protection is intentionally **not** used. All rules are enforced by local git hooks, installed per clone:

```bash
./scripts/install-hooks.sh
```

What the hooks enforce:

| Hook | Rule |
|---|---|
| `pre-push` | Blocks direct pushes to `main` and `dev`; rejects branch names outside the seven prefixes |
| `commit-msg` | Rejects messages that don't follow Conventional Commits |

Because enforcement is local, discipline matters: never push with `--no-verify` to `main` or `dev`. The CI workflow (`.github/workflows/ci.yml`) still runs the same three checks on every PR — as informational signals only, they do not block merging.

When the team grows and you want server-side enforcement, re-add branch protection in Settings → Branches (2 approvals on `main`, 1 on `dev`) and mark the CI checks required.

## Bypass policy

`--no-verify` exists for emergencies only (broken hook, empty emergency hotfix). Any push that bypassed the hooks should be mentioned in the following standup/PR description. Never bypass to push directly to `main` or `dev`.
