# Database Schema

The backend uses **SQLite** (file: `backend/database.sqlite`). The canonical schema lives in `backend/src/database/schema.sql` and is applied by running `npm run migrate` from the `backend/` directory.

---

## Tables

### `users`
Core identity table for all roles.

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | 32-char hex UUID (`randomblob(16)`) |
| `email` | TEXT UNIQUE | Required |
| `password_hash` | TEXT | bcrypt, 12 rounds |
| `name` | TEXT | Required |
| `phone` | TEXT | |
| `age` | INTEGER | |
| `gender` | TEXT | `male` \| `female` \| `other` |
| `language` | TEXT | ISO 639-1 code, default `en` |
| `location` | TEXT | |
| `role` | TEXT | `customer` \| `doctor` \| `manager`, default `customer` |
| `avatar_url` | TEXT | |
| `email_verified` | INTEGER | Boolean flag (`0`/`1`) |
| `is_active` | INTEGER | Soft-delete flag |
| `created_at` | DATETIME | Auto-set |
| `updated_at` | DATETIME | Updated by trigger |

---

### `doctors`
Extends `users` with medical profile data. One row per doctor, keyed by the same `id`.

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK FK → `users.id` | Cascade delete |
| `specialization` | TEXT | |
| `experience` | INTEGER | Years of experience |
| `languages` | TEXT | JSON array, e.g. `["Hindi","English"]` |
| `availability` | INTEGER | `1` = available, `0` = unavailable |
| `rating` | REAL | 0.0 – 5.0 |
| `consultation_fee` | INTEGER | INR |
| `license_number` | TEXT UNIQUE | |
| `verified` | INTEGER | Manager-verified flag |
| `bio` | TEXT | |
| `education` | TEXT | JSON array of strings |
| `certifications` | TEXT | JSON array of strings |
| `working_hours` | TEXT | JSON `{ start, end, days[] }` |

---

### `consultations`
Appointment / consultation records.

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | 32-char hex UUID |
| `customer_id` | TEXT FK → `users.id` | |
| `doctor_id` | TEXT FK → `users.id` | |
| `type` | TEXT | `video` \| `audio` \| `chat` |
| `status` | TEXT | `scheduled` \| `ongoing` \| `completed` \| `cancelled` |
| `scheduled_at` | DATETIME | ISO 8601 |
| `duration` | INTEGER | Minutes |
| `symptoms` | TEXT | JSON array of symptom strings |
| `diagnosis` | TEXT | Doctor's diagnosis text |
| `prescription` | TEXT | Prescription text |
| `notes` | TEXT | |
| `meeting_link` | TEXT | Jitsi URL |
| `rating` | INTEGER | 1–5, patient-submitted |
| `feedback` | TEXT | |
| `created_at` | DATETIME | |

---

### `health_records`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `customer_id` | TEXT FK → `users.id` | |
| `consultation_id` | TEXT FK → `consultations.id` | Nullable |
| `type` | TEXT | `consultation` \| `symptom_check` \| `prescription` \| `lab_report` |
| `title` | TEXT | |
| `description` | TEXT | |
| `data` | TEXT | JSON blob |
| `attachments` | TEXT | JSON array of file URLs |
| `created_at` | DATETIME | |

---

### `messages`
In-consultation chat messages.

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `consultation_id` | TEXT FK → `consultations.id` | |
| `sender_id` | TEXT FK → `users.id` | |
| `sender_type` | TEXT | `customer` \| `doctor` \| `ai` |
| `content` | TEXT | Required |
| `message_type` | TEXT | `text` \| `image` \| `file` |
| `created_at` | DATETIME | |

---

### `notifications`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `user_id` | TEXT FK → `users.id` | |
| `title` | TEXT | Required |
| `message` | TEXT | Required |
| `type` | TEXT | `info` \| `success` \| `warning` \| `error` |
| `read` | INTEGER | `0` = unread |
| `created_at` | DATETIME | |

---

### `user_sessions`
JWT session management (used for explicit invalidation on sign-out).

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `user_id` | TEXT FK → `users.id` | |
| `token_hash` | TEXT | SHA-256 of the JWT |
| `expires_at` | DATETIME | Matches JWT `exp` claim |
| `created_at` | DATETIME | |

---

## Indexes

| Index | Table | Column(s) | Purpose |
|---|---|---|---|
| `idx_users_email` | users | email | Sign-in lookup |
| `idx_users_role` | users | role | Role-based queries |
| `idx_doctors_specialization` | doctors | specialization | Search/filter |
| `idx_doctors_verified` | doctors | verified | Verified-only listing |
| `idx_consultations_customer` | consultations | customer_id | Patient history |
| `idx_consultations_doctor` | consultations | doctor_id | Doctor schedule |
| `idx_consultations_status` | consultations | status | Active appointment queries |
| `idx_health_records_customer` | health_records | customer_id | Patient record lookup |
| `idx_messages_consultation` | messages | consultation_id | Chat load |
| `idx_notifications_user` | notifications | user_id | Notification feed |
| `idx_sessions_user` | user_sessions | user_id | Session validation |

---

## Triggers

`update_users_updated_at` and `update_doctors_updated_at` automatically set `updated_at = CURRENT_TIMESTAMP` on any row update — no application-layer bookkeeping needed.

---

## Migrations

Migrations are idempotent (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`). To re-apply:

```bash
cd backend
npm run migrate
```

To reset the database entirely during development:

```bash
rm backend/database.sqlite
npm run migrate
```
