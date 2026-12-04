# ADR-001 — Use SQLite as the primary database

**Date:** 2024-10-03  
**Status:** Accepted

## Context

The platform needs persistent storage for users, consultations, doctors, and health records. The team is small and the initial deployment target is a single VPS. Developer onboarding friction matters — requiring a running PostgreSQL instance blocks contributors on slower machines or constrained environments.

## Decision

Use SQLite (via the `sqlite3` npm package) as the primary database for both development and initial production. All queries are parameterized through promisified helper wrappers in `backend/src/config/database.js`.

## Consequences

**Easier:**
- Zero-dependency local setup — no Postgres install, no Docker required.
- Database is a single file (`database.sqlite`), trivially backed up and version-controlled during development.
- Migrations are idempotent SQL files, simple to write and reason about.

**Harder:**
- Cannot horizontally scale write-heavy workloads across multiple backend instances.
- Some PostgreSQL-specific features (full-text search, JSONB indexing, advisory locks) are unavailable.
- Concurrent writes can cause contention under high load (SQLite uses a database-level write lock).

## Alternatives considered

**PostgreSQL** — The setup instructions still document PG steps from an earlier version of the project. It was deferred because it adds operational overhead that isn't warranted at current scale. The schema and query style is intentionally PG-compatible so migration is a configuration-level change, not a rewrite.

**Supabase** — Was used in an early prototype (the file `src/lib/supabase.ts` retains the name). Dropped to remove third-party dependency and gain full control over auth and data.
