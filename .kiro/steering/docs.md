# Documentation Standards

Kiro should keep the `docs/` directory in sync when making changes.

## When to update docs

| Change made | Doc to update |
|---|---|
| New or modified API endpoint | `docs/api/README.md` |
| New or modified DB table/column | `docs/database/schema.md` |
| New significant architecture choice | New ADR in `docs/decisions/` |
| New env variable | `docs/guides/local-setup.md` + `backend/.env.example` |
| New frontend feature / page | `docs/architecture/overview.md` component map |
| Changed dev setup step | `docs/guides/local-setup.md` |

## ADR format

New ADRs go in `docs/decisions/ADR-NNN-short-title.md`. Number sequentially. Add an entry to `docs/decisions/README.md`. Use the template in that file.

An ADR is warranted when:
- We pick a third-party service or library with notable trade-offs.
- We make a data model choice that is hard to reverse.
- We explicitly reject a seemingly obvious approach.

## Style rules for docs

- Write for a new contributor who knows web development but hasn't seen this codebase.
- Use Markdown tables for structured data.
- Code blocks must include the language tag (` ```bash `, ` ```json `, etc.).
- Keep docs factual — no promotional language about the product.
