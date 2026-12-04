# Contributing Guide

## Branching strategy

We use a lightweight trunk-based approach:

```
main              ← production-ready, protected
  └── dev         ← integration branch
        └── feat/your-feature
        └── fix/bug-description
        └── chore/task-name
```

- Branch from `dev`, never directly from `main`.
- Keep branches short-lived (days, not weeks).
- `main` is deployed via the deploy script after every merge from `dev`.

---

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <short description>

[optional body]
[optional footer]
```

**Types:** `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`

**Scopes:** `auth`, `appointments`, `doctors`, `diagnosis`, `ui`, `db`, `pwa`, `ci`

Examples:
```
feat(appointments): generate unique Jitsi meeting link on booking
fix(auth): handle expired JWT gracefully in AuthContext
docs(api): add getDiagnosis endpoint to API reference
```

---

## Pull request checklist

Before opening a PR:

- [ ] Code runs locally without errors (`npm run dev`)
- [ ] No new TypeScript errors (`npm run build`)
- [ ] ESLint passes (`npm run lint`)
- [ ] New API endpoints are documented in `docs/api/README.md`
- [ ] DB schema changes have a corresponding migration in `schema.sql`
- [ ] `.env.example` updated if new env vars are added
- [ ] PR description explains *what* changed and *why*

---

## Code standards

### TypeScript (frontend)

- All new files in `src/` must be `.tsx` or `.ts`.
- Define interfaces in `src/types/index.ts` for shared domain types.
- No `any` without a comment explaining why it's acceptable.
- Components follow the naming pattern `ComponentName.tsx` in the appropriate `components/` subdirectory.

### JavaScript (backend)

- Node.js 18+ features are fine.
- Use `async/await` — no raw Promise chains.
- All routes must have a `try/catch` with a structured JSON error response.
- Never log secrets or tokens. Use `console.error` for errors, `console.log` for info.

### Database

- Never mutate `schema.sql` to fix a bug — add a new migration step.
- Always parameterize queries: `db.get("SELECT * FROM users WHERE id = ?", [id])`.
- JSON columns (`symptoms`, `languages`, etc.) must be parsed/serialized at the route layer, never trusted raw from the database.

---

## Adding a new API route

1. Create `backend/src/routes/<feature>.js`.
2. Register it in `backend/src/server.js`: `app.use('/api/<feature>', require('./routes/<feature>'))`.
3. Add all endpoints to `docs/api/README.md`.
4. If the route needs a new table or column, update `schema.sql` and run `npm run migrate`.

---

## Adding a new frontend page/feature

1. Create components under `src/components/<feature>/`.
2. Add the route in `src/App.tsx` if it's a full page.
3. Add a navigation entry in `src/components/layout/Sidebar.tsx` if applicable.
4. Add any new types to `src/types/index.ts`.
5. API calls should go through the client in `src/lib/supabase.ts` — add a new API object if needed (e.g. `healthRecordsAPI`).

---

## Review process

- At least one review required before merging to `dev`.
- PRs with database migrations get a second review.
- Self-merges to `main` are not allowed.

---

## Questions?

Open a GitHub Discussion or ping in the team channel.
