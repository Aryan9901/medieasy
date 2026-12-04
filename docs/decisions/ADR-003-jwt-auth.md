# ADR-003 — JWT-based authentication with DB-backed sessions

**Date:** 2024-10-04  
**Status:** Accepted

## Context

Authentication needs to be stateless enough for a REST API but also support explicit sign-out (token invalidation). Pure stateless JWTs cannot be revoked without re-issuing or blacklisting.

## Decision

Issue JWT tokens (7-day expiry) on sign-in and store a SHA-256 hash of the token in the `user_sessions` table alongside an `expires_at` timestamp.

On sign-out, delete the session row. The `authenticateToken` middleware can optionally check for a valid session row in addition to verifying the JWT signature — giving us both performance (crypto verification first) and revocability (DB check on sensitive routes).

Tokens are stored in `localStorage` on the client via the `ApiClient` class in `src/lib/supabase.ts`.

## Consequences

**Easier:**
- Explicit sign-out invalidates the session immediately.
- Expired sessions are prunable from the DB in a background job.
- No third-party auth dependency.

**Harder:**
- `localStorage` is accessible to JavaScript on the same origin — XSS is a risk. Mitigated by Helmet's CSP headers and no inline scripts.
- Session table needs periodic cleanup (expired rows).
- Token refresh is not yet implemented — users are logged out after 7 days.

## Alternatives considered

**Supabase Auth** — Used in the early prototype, dropped for full backend control (see ADR-001).

**Cookie-based sessions (HttpOnly)** — More XSS-resilient. Deferred because it requires CSRF protection and the current API is consumed by a SPA that manages headers directly. Worth revisiting for a future hardening pass.

**Refresh tokens** — Not implemented yet. The 7-day expiry is a pragmatic balance between security and UX for a healthcare app where users may access it infrequently.
