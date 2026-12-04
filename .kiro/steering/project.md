# Project: Rural HealthCare (MediEasy)

## What this project is

A telemedicine platform for rural India. React + TypeScript frontend (Vite), Node.js + Express backend, SQLite database. Patients book video consultations with doctors, check symptoms via AI, and access emergency services. Deployable as a PWA.

## Stack at a glance

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router v7, i18next
- **Backend**: Node.js 18, Express 4, SQLite (sqlite3), JWT auth, Socket.IO
- **AI**: HuggingFace Inference API (flan-t5-small) via backend proxy
- **Video**: Jitsi Meet (link-based), PeerJS (supplementary WebRTC)

## Directory layout

```
src/                  React frontend
  components/         Feature-grouped components
  contexts/           React context providers (AuthContext)
  lib/                API client, AI helpers, WebRTC, i18n
  types/              TypeScript interfaces for all domain types
backend/src/
  routes/             Express route handlers
  middleware/         Auth middleware
  config/             Database connection
  database/           Schema SQL and migration runner
  utils/              Auth helpers (JWT, bcrypt)
docs/                 All project documentation (DO NOT delete or move)
.kiro/                Kiro AI configuration
public/               PWA assets
```

## Roles

| Role | Key behavior |
|---|---|
| `customer` | Book appointments, symptom check, view own records |
| `doctor` | View assigned appointments, join video calls |
| `manager` | Full access, add/remove doctors |

## Critical conventions

- **Never** commit secrets or `.env` files. Use `.env.example` for templates.
- All API calls go through `src/lib/supabase.ts` (`apiClient`). Do not use raw `fetch` in components.
- Backend routes must always return JSON — no plain-text error responses.
- Parameterize every SQL query. Never interpolate user input into query strings.
- JSON columns in SQLite (`symptoms`, `languages`, `working_hours`) must be parsed at the route layer.
- New shared TypeScript types belong in `src/types/index.ts`.
- Document new API endpoints in `docs/api/README.md` and significant decisions in `docs/decisions/`.
