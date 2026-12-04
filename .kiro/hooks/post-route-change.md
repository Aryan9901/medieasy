# Hook: Post Route Change

**Trigger:** After creating or significantly modifying a file in `backend/src/routes/`

**Instruction:**

Check whether `docs/api/README.md` documents the endpoints defined in the changed route file. If any endpoint is missing or its request/response shape has changed, update the API reference. Keep the format consistent with existing entries (method badge, URL, auth requirement, request body table, response example).
