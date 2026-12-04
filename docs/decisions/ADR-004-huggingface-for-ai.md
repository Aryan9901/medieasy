# ADR-004 — Use HuggingFace Inference API for symptom diagnosis

**Date:** 2024-10-04  
**Status:** Accepted

## Context

Symptom analysis needs an AI model that can interpret free-text symptoms and return structured output (severity, possible conditions, recommendations). Multiple options exist and the codebase shows evidence of iteration through them.

## Decision

Use the HuggingFace Inference API with `google/flan-t5-small` as the default model, called from the backend (`backend/src/routes/diagnosis.js`). The backend handles API key management, prompt construction, response parsing, and fallback.

The frontend calls `/api/getDiagnosis` and never holds the AI API key.

## Consequences

**Easier:**
- API key stays server-side only — not exposed in the browser bundle.
- HuggingFace free tier is sufficient for development and low-volume production.
- Model can be swapped by changing `HF_MODEL` without touching the frontend.
- Fallback response ensures the UI never crashes even when the model fails.

**Harder:**
- `flan-t5-small` is a small model — medical accuracy is limited. The response always includes `shouldSeeDoctor` guidance to compensate.
- Cold-start latency on the HuggingFace free tier can be 20–30 s.
- Model does not retain context between calls — each symptom check is independent.

## Alternatives considered

**Google Gemini (frontend, `src/lib/ai.ts`)** — The original implementation; the code is preserved but commented out. It exposed the API key in the client bundle via `VITE_GOOGLE_AI_API_KEY`, which is insecure for a public deployment. The backend HF approach was adopted to fix this.

**Gemini via backend** — `backend/rural-health-care-gemini.json` exists and suggests Gemini credentials are available. Switching the backend route to Gemini Pro would improve output quality. Tracked as a future improvement.

**OpenAI GPT** — Paid, requires a billing account. Unnecessary before validating product-market fit.
