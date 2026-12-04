# ADR-002 — Use Jitsi Meet for video consultations

**Date:** 2024-10-03  
**Status:** Accepted

## Context

Video consultation is the primary clinical interaction in the platform. We need a reliable, low-bandwidth-tolerant video solution that works in rural India without requiring patients to install anything.

## Decision

Generate a unique Jitsi Meet room link per appointment (`https://meet.jit.si/<5-char-ID>`). Both patient and doctor receive the link in the appointment details and open it in their browser.

The 5-character meeting ID uses a character set that excludes visually ambiguous characters (`0`, `O`, `1`, `I`) to reduce errors when sharing verbally.

## Consequences

**Easier:**
- No video infrastructure to maintain.
- Works in any modern browser — no app install for patients.
- Jitsi's public instance is free and handles WebRTC negotiation.
- Patients with low-bandwidth connections can drop to audio-only within Jitsi.

**Harder:**
- Meeting rooms on `meet.jit.si` are publicly joinable if someone guesses the room name. The 5-char alphanumeric space (32^5 ≈ 33 million) is acceptable for the current user volume but not suitable for high-privacy deployments.
- We cannot control Jitsi's uptime or feature set.
- No server-side recording capability without a self-hosted Jitsi deployment.

## Alternatives considered

**PeerJS (already in the project)** — `src/lib/webrtc.ts` and `src/components/doctors/VideoCall.tsx` exist. PeerJS requires the backend to act as a signaling server, adding real-time infrastructure complexity. Retained as a fallback and for supplementary peer features.

**Daily.co / Twilio Video** — Paid services with per-minute pricing. Appropriate if we need recording, compliance, or guaranteed SLA, but not warranted at current scale.

**WebRTC from scratch** — High implementation complexity, requires TURN/STUN infrastructure for NAT traversal.
