# Rural HealthCare — MediEasy

A full-stack telemedicine platform designed for rural India. Patients can check symptoms, consult licensed doctors via video call, and manage health records — all from a low-bandwidth-friendly PWA.

## Quick Links

| Document | Purpose |
|---|---|
| [Architecture Overview](docs/architecture/overview.md) | System design, tech stack, data flow |
| [API Reference](docs/api/README.md) | All REST endpoints with request/response shapes |
| [Database Schema](docs/database/schema.md) | Tables, indexes, relationships |
| [Developer Setup](docs/guides/local-setup.md) | Get the project running locally in < 10 minutes |
| [Deployment Guide](docs/guides/deployment.md) | Production deploy checklist |
| [Contributing](docs/guides/contributing.md) | Branching, PRs, code standards |
| [ADR Index](docs/decisions/README.md) | Architecture decision records |

## Project at a Glance

```
rural-health-care/
├── src/                   # React + TypeScript frontend (Vite)
├── backend/               # Node.js + Express API (SQLite)
├── public/                # PWA assets, service worker
├── docs/                  # All project documentation
└── .kiro/                 # Kiro AI configuration (steering, hooks)
```

## Stack

**Frontend** — React 18, TypeScript, Vite, Tailwind CSS, React Router v7, i18next, PeerJS (WebRTC), Framer Motion

**Backend** — Node.js, Express 4, SQLite (via sqlite3), JWT auth, bcrypt, Socket.IO, Helmet, express-rate-limit

**AI** — Google Generative AI (Gemini), Hugging Face Inference API (flan-t5)

**PWA** — Service worker, Web App Manifest, offline fallback page

## User Roles

| Role | Capabilities |
|---|---|
| **Customer / Patient** | Register, check symptoms, book video consultations, view health records |
| **Doctor** | View appointments, join video calls, update consultation notes |
| **Manager** | Full platform oversight, manage doctors, view all appointments |

## Running Locally

```bash
# 1 — Backend
cd backend && npm install && cp .env.example .env
# Edit .env with your credentials, then:
npm run migrate && npm run dev

# 2 — Frontend (new terminal, from project root)
npm install && npm run dev
```

Frontend: http://localhost:5173  
Backend: http://localhost:5000  
Health check: http://localhost:5000/health

See [Local Setup Guide](docs/guides/local-setup.md) for full instructions including troubleshooting.
