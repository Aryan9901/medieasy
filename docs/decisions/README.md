# Architecture Decision Records

ADRs document significant technical choices — what was decided, why, and what alternatives were considered. They are written when a decision is made and treated as immutable history (we add new ADRs rather than editing old ones).

## Index

| ID | Title | Status |
|---|---|---|
| [ADR-001](ADR-001-sqlite-for-local-dev.md) | Use SQLite as the primary database | Accepted |
| [ADR-002](ADR-002-jitsi-for-video-calls.md) | Use Jitsi Meet for video consultations | Accepted |
| [ADR-003](ADR-003-jwt-auth.md) | JWT-based authentication (stateful sessions via DB) | Accepted |
| [ADR-004](ADR-004-huggingface-for-ai.md) | Use HuggingFace Inference API for symptom diagnosis | Accepted |

---

## Template

When creating a new ADR, copy this template:

```markdown
# ADR-NNN — Title

**Date:** YYYY-MM-DD  
**Status:** Proposed | Accepted | Deprecated | Superseded by ADR-NNN

## Context
What problem or question drove this decision?

## Decision
What did we decide?

## Consequences
What becomes easier? What becomes harder?

## Alternatives considered
What else was evaluated and why was it rejected?
```
