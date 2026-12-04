# Security Steering

This file tells Kiro how to handle security-sensitive work in this project.

## Always

- **Parameterize SQL queries.** Every database call in `backend/src/` must use the `?` placeholder pattern. Never build query strings by concatenation.
- **Keep secrets server-side.** API keys (`HF_API_KEY`, `JWT_SECRET`, `GOOGLE_AI_API_KEY`) must only appear in `backend/.env`. Frontend env vars (`VITE_*`) are bundled into the client — never put secrets there.
- **Validate on the server.** The backend must validate all inputs regardless of frontend validation. Use `express-validator` or manual checks.
- **Check authorization per request.** Role checks (`req.user.role === 'manager'`) must happen inside each route handler, not just at mount time.

## Be cautious about

- **Appointment access control.** Only the booking patient, the assigned doctor, or a manager may read or modify an appointment. This logic lives in `routes/appointments.js` — verify it's present before modifying that file.
- **SQLite JSON fields.** `symptoms`, `languages`, `working_hours`, etc. are stored as TEXT. Always `JSON.parse()` with a try/catch — do not assume they contain valid JSON.
- **JWT storage.** Tokens are in `localStorage`. This is an acceptable trade-off documented in ADR-003, but do not add code that logs token values or exposes them in API responses.
- **CORS.** The allowed origin (`FRONTEND_URL`) must be an explicit URL, never `*`, in a production build.

## Never

- Log raw request bodies (may contain passwords).
- Return `error.stack` to the client in production — only `error.message` when `NODE_ENV === 'development'`.
- Skip `authenticateToken` on routes that return user data.
- Use `eval()` or `Function()` with any user-supplied content.
