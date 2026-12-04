# Hook: Post Schema Change

**Trigger:** After modifying `backend/src/database/schema.sql`

**Instruction:**

Update `docs/database/schema.md` to reflect the change. If a table was added, add its full column table. If a column was added or changed, update the relevant table entry. If an index was added, add it to the Indexes section. Keep the doc consistent with what `schema.sql` actually defines — do not document things that are not in the file.
