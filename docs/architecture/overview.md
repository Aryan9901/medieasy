# Architecture Overview

## System Diagram

```
┌──────────────────────────────────────────────────────────┐
│                    Client (Browser / PWA)                 │
│   React 18 + TypeScript + Vite + Tailwind CSS            │
│   ┌───────────┐  ┌──────────────┐  ┌──────────────────┐  │
│   │ Auth Flow  │  │ Symptom AI   │  │  Video Call      │  │
│   │ JWT/Local  │  │ HF Inference │  │  Jitsi + PeerJS  │  │
│   └───────────┘  └──────────────┘  └──────────────────┘  │
└──────────────────────────┬───────────────────────────────┘
                           │ HTTPS REST + WebSocket
┌──────────────────────────▼───────────────────────────────┐
│                  Backend (Node.js / Express)               │
│   ┌──────────┐  ┌─────────┐  ┌───────────┐  ┌────────┐  │
│   │   Auth   │  │  Doctors │  │Appointments│  │   AI   │  │
│   │  Routes  │  │  Routes  │  │  Routes   │  │ Routes │  │
│   └────┬─────┘  └────┬─────┘  └─────┬─────┘  └───┬────┘  │
│        └─────────────┴──────────────┴─────────────┘       │
│                       SQLite Database                      │
└───────────────────────────────────────────────────────────┘
                           │
              ┌────────────┴────────────┐
              │  External Services       │
              │  • Jitsi (video calls)  │
              │  • HF Inference API     │
              │  • Google Gemini AI     │
              └─────────────────────────┘
```

## Component Map

### Frontend (`src/`)

| Path | Responsibility |
|---|---|
| `src/App.tsx` | Root router, role-based layout switching |
| `src/contexts/AuthContext.tsx` | Global auth state, token lifecycle |
| `src/lib/supabase.ts` | API client wrapper (REST calls, token injection) |
| `src/lib/ai.ts` | Symptom analysis — calls backend `/api/getDiagnosis` |
| `src/lib/webrtc.ts` | WebRTC / PeerJS helpers for video calls |
| `src/lib/i18n.ts` | i18next setup for multilingual support |
| `src/components/dashboards/` | Per-role dashboard views (Customer, Doctor, Manager) |
| `src/components/symptoms/` | Symptom checker UI + AI analysis display |
| `src/components/doctors/` | Doctor listing + video call component |
| `src/components/emergency/` | Emergency contacts and services |
| `src/components/layout/` | Header, Sidebar |
| `src/components/ui/` | Shared design system components (Button, Card, Modal, Input) |
| `src/types/index.ts` | Shared TypeScript interfaces for all domain entities |

### Backend (`backend/src/`)

| Path | Responsibility |
|---|---|
| `server.js` | Express app bootstrap, middleware, route mounting |
| `config/database.js` | SQLite connection + promisified query helpers |
| `database/schema.sql` | Canonical table definitions |
| `database/migrate.js` | Migration runner (idempotent, run on deploy) |
| `middleware/auth.js` | JWT verification middleware (`authenticateToken`) |
| `routes/auth.js` | Register, login, logout, profile endpoints |
| `routes/appointments.js` | Consultation CRUD with Jitsi link generation |
| `routes/doctors.js` | Doctor listing with availability/specialization filters |
| `routes/diagnosis.js` | AI diagnosis via Hugging Face Inference API |
| `utils/auth.js` | JWT sign/verify, bcrypt helpers |

## Authentication Flow

```
Client                          Backend
  │                                │
  │── POST /api/auth/signin ───────►│
  │                                │  Verify bcrypt hash
  │                                │  Sign JWT (7d expiry)
  │◄─── { token, user } ───────────│
  │                                │
  │  Store token in localStorage   │
  │                                │
  │── GET /api/* (Bearer token) ──►│
  │                                │  authenticateToken middleware
  │                                │  Decode + attach req.user
  │◄─── Protected resource ────────│
```

## Video Consultation Flow

1. Patient books appointment → backend inserts consultation row + generates Jitsi meeting ID.
2. `meeting_link` (e.g. `https://meet.jit.si/ABCD1`) is returned to both patient and doctor.
3. Both parties open the link at scheduled time — Jitsi handles WebRTC negotiation.
4. PeerJS (`src/lib/webrtc.ts`) handles any direct peer connections for supplementary features.

## AI Symptom Analysis Flow

```
Patient submits symptoms
        │
        ▼
Frontend (src/lib/ai.ts)
  POST /api/getDiagnosis
        │
        ▼
Backend (routes/diagnosis.js)
  POST HuggingFace Inference API
  Model: google/flan-t5-small
        │
        ▼
  Parse generated text → extract JSON
        │
        ▼
  Return { severity, possibleConditions,
           recommendations, urgency, shouldSeeDoctor }
```

## PWA Architecture

- `public/sw.js` — Service worker for offline caching.
- `public/manifest.json` — App manifest for installability.
- `public/offline.html` — Fallback rendered when network is unavailable.
- Install prompt is surfaced in `App.tsx` via the `beforeinstallprompt` event.

## Key Design Decisions

See [ADR Index](../decisions/README.md) for rationale behind technology choices.
