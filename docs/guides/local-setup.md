# Local Development Setup

Estimated time: **5–10 minutes** (excluding Node.js installation).

## Prerequisites

| Tool | Minimum version | Check |
|---|---|---|
| Node.js | 18.x | `node -v` |
| npm | 9.x | `npm -v` |
| Git | any | `git --version` |

No PostgreSQL needed — the backend uses SQLite out of the box.

---

## Step 1 — Clone & install

```bash
git clone <repo-url>
cd rural-health-care

# Frontend dependencies (from project root)
npm install

# Backend dependencies
cd backend && npm install && cd ..
```

---

## Step 2 — Configure environment

**Backend** (copy the example and fill in secrets):

```bash
cp backend/.env.example backend/.env
```

Minimum viable `backend/.env` for local development:

```env
PORT=5000
NODE_ENV=development

# JWT — change this to any long random string
JWT_SECRET=local-dev-secret-change-me
JWT_EXPIRES_IN=7d

# AI (get a free key from huggingface.co/settings/tokens)
HF_API_KEY=hf_your_key_here

# Frontend origin
FRONTEND_URL=http://localhost:5173
```

**Frontend** — the root `.env` only needs:

```env
VITE_API_URL=http://localhost:5000/api
```

It's already set correctly if you haven't modified it.

---

## Step 3 — Run database migrations

```bash
cd backend
npm run migrate
```

This creates `backend/database.sqlite` and applies all table definitions from `src/database/schema.sql`. Safe to run multiple times.

---

## Step 4 — Start the servers

Open two terminals:

```bash
# Terminal 1 — Backend (port 5000)
cd backend
npm run dev

# Terminal 2 — Frontend (port 5173)
cd <project root>
npm run dev
```

Or use the combined starter from the project root:

```bash
node start.js
```

---

## Verify everything works

1. **Backend health** — open http://localhost:5000/health. Expect `{"status":"healthy","database":"connected"}`.
2. **Frontend** — open http://localhost:5173. The landing page should load.
3. **Register** — click Sign Up and create an account. You should be redirected to the dashboard.

---

## Seed data (optional)

There is no automated seed script yet. To create a manager account for testing:

1. Register normally (role defaults to `customer`).
2. Update the role directly in SQLite:

```bash
# Using sqlite3 CLI
sqlite3 backend/database.sqlite
sqlite> UPDATE users SET role = 'manager' WHERE email = 'you@example.com';
sqlite> .quit
```

---

## Troubleshooting

### "Cannot connect to database"
- Ensure `backend/database.sqlite` exists (run `npm run migrate`).
- Check that `NODE_ENV` and paths in `.env` are correct.

### "Port 5000 / 5173 already in use"

```bash
# Kill the process occupying the port
npx kill-port 5000
npx kill-port 5173
```

### CORS errors in browser
- Confirm `FRONTEND_URL=http://localhost:5173` is in `backend/.env`.
- Restart the backend after changing `.env`.

### JWT errors / "not authenticated"
- Clear `localStorage` in browser DevTools (`Application → Local Storage → Clear All`).
- Confirm `JWT_SECRET` is set.

### HuggingFace diagnosis returns fallback
- The `flan-t5-small` model may be cold — first request can take 20–30 s.
- Confirm `HF_API_KEY` is set in `backend/.env`.

---

## VS Code setup

The workspace settings in `.vscode/settings.json` configure ESLint on save. Install the **ESLint** and **Tailwind CSS IntelliSense** extensions for the best experience.

Recommended extensions:
- `dbaeumer.vscode-eslint`
- `bradlc.vscode-tailwindcss`
- `esbenp.prettier-vscode`
